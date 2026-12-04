"""FFmpeg 封装：视频探测、按时间抽帧、原始帧编码为 MP4。

不依赖系统 ffmpeg / ffprobe：
- 优先环境变量 ``FFMPEG_PATH``；
- 其次 ``imageio-ffmpeg`` 自带的静态 ffmpeg 二进制（pip 安装，无系统依赖）；
- 最后才找 PATH 上的 ``ffmpeg``。

``imageio-ffmpeg`` 只带 ffmpeg 不带 ffprobe，所以探测复用 ``ffmpeg -i`` 的 stderr，
与协议文档"用 FFprobe 探测"等价（字段口径一致），并在 README 里说明。
"""

from __future__ import annotations

import logging
import os
import re
import shutil
import subprocess
import tempfile
from dataclasses import dataclass
from pathlib import Path
from typing import Iterator

import numpy as np

LOGGER = logging.getLogger(__name__)

_DURATION_RE = re.compile(r"Duration:\s*(\d+):(\d{2}):(\d{2}(?:\.\d+)?)")
_VIDEO_STREAM_RE = re.compile(r"Stream #\d+:\d+.*?: Video:\s*([^\s,(]+)")
_SIZE_RE = re.compile(r"(\d{2,5})x(\d{2,5})")
_FPS_RE = re.compile(r"(\d+(?:\.\d+)?)\s*fps")
_PPM_HEADER_RE = re.compile(rb"P6\s+(?:#[^\n]*\n\s*)*(\d+)\s+(\d+)\s+(\d+)\s")


class FfmpegNotFoundError(RuntimeError):
    """找不到可用的 ffmpeg 可执行文件。"""


class VideoFileMissingError(RuntimeError):
    """任务声明的视频文件在本地挂载点不存在。"""


class VideoProbeError(RuntimeError):
    """视频无法探测（损坏/无视频流/时长未知）。"""


class FrameDecodeError(RuntimeError):
    """抽帧解码失败。"""


class OverlayEncodeError(RuntimeError):
    """叠加视频编码失败。"""


@dataclass(frozen=True)
class VideoInfo:
    path: Path
    duration_ms: int
    width: int
    height: int
    frame_rate: float
    frame_count: int | None
    codec: str
    has_audio: bool

    def probe_metadata(self) -> dict[str, object]:
        """转成后端 ``WorkerProbeRequest.metadata``（VideoMetadataSchema）字段。"""
        metadata: dict[str, object] = {
            "durationMs": int(self.duration_ms),
            "width": int(self.width),
            "height": int(self.height),
            "frameRate": round(float(self.frame_rate), 4),
            "codec": self.codec,
        }
        if self.frame_count is not None:
            metadata["frameCount"] = int(self.frame_count)
        return metadata


@dataclass(frozen=True)
class SampledFrame:
    """一帧采样结果：帧号 / 时间戳 / RGB 像素。"""

    index: int  # 第几个采样帧（0 起）
    timestamp_ms: int  # 相对视频起点的目标时间戳
    frame_index: int  # 按原视频帧率折算的原始帧号（估算）
    rgb: np.ndarray  # (height, width, 3) uint8 RGB


def _fmt_fps(fps: float) -> str:
    """fps 过滤器参数：2 -> '2'，2.5 -> '2.5'。"""
    return f"{float(fps):g}"


def find_ffmpeg(explicit: str | None = None) -> str:
    """定位 ffmpeg 可执行文件；优先显式配置，再 imageio-ffmpeg，再 PATH。"""
    candidates: list[str] = []
    if explicit:
        candidates.append(str(explicit))
    env_path = os.environ.get("FFMPEG_PATH")
    if env_path:
        candidates.append(env_path)
    try:
        import imageio_ffmpeg

        candidates.append(imageio_ffmpeg.get_ffmpeg_exe())
    except Exception:  # pragma: no cover - 未安装 imageio-ffmpeg 时走 PATH
        LOGGER.debug("imageio-ffmpeg 不可用，继续查找系统 ffmpeg", exc_info=True)
    which = shutil.which("ffmpeg")
    if which:
        candidates.append(which)

    for candidate in candidates:
        if not candidate:
            continue
        path = Path(candidate)
        if path.is_file():
            return str(path)
    raise FfmpegNotFoundError(
        "未找到 ffmpeg：请 pip install imageio-ffmpeg（自带二进制），"
        "或设置 FFMPEG_PATH 指向系统 ffmpeg.exe",
    )


def _run_probe(ffmpeg: str, video_path: Path) -> str:
    # ffmpeg -i 没有输出文件时返回码为 1，这是预期行为；信息全在 stderr。
    result = subprocess.run(
        [ffmpeg, "-hide_banner", "-nostdin", "-i", str(video_path)],
        capture_output=True,
        text=True,
        encoding="utf-8",
        errors="replace",
        timeout=120,
    )
    return result.stderr or ""


def _measure_decoded_size(
    ffmpeg: str,
    video_path: Path,
    sample_fps: float,
) -> tuple[int, int] | None:
    """解码一帧 PPM，拿到"旋转/显示尺寸处理之后"的真实输出分辨率。

    手机视频常带旋转 display matrix，ffmpeg 默认会自动旋转，此时容器里记录的
    width/height 与解码帧的宽高可能互换。用真实首帧尺寸可以避免按错误行长读流。
    """
    command = [
        ffmpeg,
        "-hide_banner",
        "-loglevel",
        "error",
        "-nostdin",
        "-i",
        str(video_path),
        "-an",
        "-sn",
        "-dn",
        "-vf",
        f"fps={_fmt_fps(sample_fps)}",
        "-frames:v",
        "1",
        "-f",
        "image2pipe",
        "-vcodec",
        "ppm",
        "pipe:1",
    ]
    try:
        result = subprocess.run(command, capture_output=True, timeout=120)
    except (OSError, subprocess.SubprocessError) as exc:  # pragma: no cover - 罕见
        LOGGER.warning("探测解码尺寸失败，回退容器宽高：%s", exc)
        return None
    if not result.stdout:
        return None
    match = _PPM_HEADER_RE.match(result.stdout)
    if not match:
        return None
    width, height = int(match.group(1)), int(match.group(2))
    if width <= 0 or height <= 0:
        return None
    return width, height


def probe_video(video_path: str | Path, ffmpeg: str | None = None) -> VideoInfo:
    """探测视频时长/分辨率/帧率/编码。

    优先用 ``ffmpeg -i`` stderr 解析；分辨率再用首帧解码结果校正（处理旋转）。
    """
    path = Path(video_path)
    if not path.is_file():
        raise VideoFileMissingError(f"视频文件不存在：{path}")
    ffmpeg_exe = find_ffmpeg(ffmpeg)

    stderr = _run_probe(ffmpeg_exe, path)
    duration_match = _DURATION_RE.search(stderr)
    if not duration_match:
        raise VideoProbeError(f"无法从 ffmpeg 输出解析视频时长（文件可能损坏）：{path.name}")
    hours, minutes, seconds = duration_match.groups()
    duration_ms = int(round((int(hours) * 3600 + int(minutes) * 60 + float(seconds)) * 1000))

    video_line = ""
    for line in stderr.splitlines():
        if "Video:" in line and "Stream #" in line:
            video_line = line
            break
    if not video_line:
        raise VideoProbeError(f"文件里没有视频流：{path.name}")

    codec_match = _VIDEO_STREAM_RE.search(video_line)
    codec = codec_match.group(1) if codec_match else "unknown"
    size_match = _SIZE_RE.search(video_line)
    if not size_match:
        raise VideoProbeError(f"无法解析视频分辨率：{video_line.strip()}")
    width, height = int(size_match.group(1)), int(size_match.group(2))

    fps_match = _FPS_RE.search(video_line)
    frame_rate = float(fps_match.group(1)) if fps_match else 0.0
    if frame_rate <= 0:
        LOGGER.warning("无法解析视频帧率，按 25 fps 估算：%s", path.name)
        frame_rate = 25.0

    # 旋转视频：容器宽高可能与解码输出宽高互换，用首帧真实尺寸。
    measured = _measure_decoded_size(ffmpeg_exe, path, sample_fps=1.0)
    if measured and measured != (width, height):
        LOGGER.info(
            "视频解码尺寸 %dx%d 与容器记录 %dx%d 不同（可能带旋转元数据），以解码尺寸为准",
            measured[0],
            measured[1],
            width,
            height,
        )
        width, height = measured

    frame_count = int(round(duration_ms / 1000.0 * frame_rate)) if duration_ms > 0 else None
    return VideoInfo(
        path=path,
        duration_ms=duration_ms,
        width=width,
        height=height,
        frame_rate=frame_rate,
        frame_count=frame_count,
        codec=codec,
        has_audio="Audio:" in stderr,
    )


class _StderrTail:
    """把子进程 stderr 落到临时文件，避免管道写满阻塞，同时保留排错尾部。"""

    def __init__(self, prefix: str) -> None:
        fd, name = tempfile.mkstemp(prefix=f"model-service-{prefix}-", suffix=".log")
        os.close(fd)
        self.path = Path(name)
        self.file = open(self.path, "w+b")
        self._tail = ""

    def read_tail(self, limit: int = 2000) -> str:
        try:
            self.file.flush()
            data = self.path.read_bytes()
        except OSError:
            return self._tail
        text = data.decode("utf-8", errors="replace").strip()
        self._tail = text[-limit:]
        return self._tail

    def close(self) -> None:
        try:
            self.file.close()
        except OSError:
            pass
        try:
            self.path.unlink(missing_ok=True)
        except OSError:
            pass


class FrameReader:
    """按 ``fps`` 时间抽帧，流式产出 RGB 帧（不把整段视频读进内存）。

    用 ffmpeg 的 ``fps`` 过滤器按时间戳抽帧（对 VFR 视频也适用），
    timestampMs 是目标采样时间戳；frameIndex 按原视频帧率折算，便于人工回查。
    """

    def __init__(
        self,
        video_info: VideoInfo,
        *,
        sample_fps: float,
        ffmpeg: str | None = None,
        max_frames: int = 0,
    ) -> None:
        self.video_info = video_info
        self.sample_fps = float(sample_fps)
        self.max_frames = max(0, int(max_frames))
        self.ffmpeg = find_ffmpeg(ffmpeg)
        self._frame_bytes = video_info.width * video_info.height * 3
        self._process: subprocess.Popen[bytes] | None = None
        self._stderr: _StderrTail | None = None
        self._index = 0
        self._closed = False

    # ---------- 生命周期 ----------

    def start(self) -> "FrameReader":
        if self._process is not None:
            return self
        self._stderr = _StderrTail("decode")
        command = [
            self.ffmpeg,
            "-hide_banner",
            "-loglevel",
            "error",
            "-nostdin",
            "-i",
            str(self.video_info.path),
            "-an",
            "-sn",
            "-dn",
            "-vf",
            f"fps={_fmt_fps(self.sample_fps)}",
            "-f",
            "rawvideo",
            "-pix_fmt",
            "rgb24",
            "pipe:1",
        ]
        self._process = subprocess.Popen(
            command,
            stdout=subprocess.PIPE,
            stderr=self._stderr.file,
            stdin=subprocess.DEVNULL,
            bufsize=max(self._frame_bytes, 1),
        )
        return self

    def close(self) -> None:
        if self._closed:
            return
        self._closed = True
        process = self._process
        if process is not None:
            try:
                if process.stdout is not None:
                    process.stdout.close()
            except OSError:
                pass
            if process.poll() is None:
                process.terminate()
                try:
                    process.wait(timeout=10)
                except subprocess.TimeoutExpired:  # pragma: no cover - 极少
                    process.kill()
                    process.wait(timeout=10)
        if self._stderr is not None:
            tail = self._stderr.read_tail()
            if tail:
                LOGGER.debug("ffmpeg 抽帧 stderr 尾部：%s", tail)
            self._stderr.close()
            self._stderr = None
        self._process = None

    def __enter__(self) -> "FrameReader":
        return self.start()

    def __exit__(self, exc_type, exc, tb) -> None:  # noqa: ANN001 - 上下文协议
        self.close()

    # ---------- 迭代 ----------

    def _read_exact(self, size: int) -> bytes:
        assert self._process is not None and self._process.stdout is not None
        chunks: list[bytes] = []
        remaining = size
        while remaining > 0:
            chunk = self._process.stdout.read(remaining)
            if not chunk:
                break
            chunks.append(chunk)
            remaining -= len(chunk)
        return b"".join(chunks)

    def __iter__(self) -> Iterator[SampledFrame]:
        return self

    def __next__(self) -> SampledFrame:
        if self._closed:
            raise StopIteration
        if self.max_frames and self._index >= self.max_frames:
            self.close()
            raise StopIteration
        if self._process is None:
            self.start()
        assert self._process is not None
        buffer = self._read_exact(self._frame_bytes)
        if not buffer:
            self.close()
            raise StopIteration
        if len(buffer) < self._frame_bytes:
            self.close()
            raise FrameDecodeError(
                f"解码流在帧中间结束（{len(buffer)}/{self._frame_bytes} 字节），视频可能损坏",
            )
        frame = np.frombuffer(buffer, dtype=np.uint8).reshape(
            self.video_info.height,
            self.video_info.width,
            3,
        )
        index = self._index
        self._index += 1
        timestamp_ms = int(round(index * 1000.0 / self.sample_fps))
        frame_index = int(round(timestamp_ms / 1000.0 * self.video_info.frame_rate))
        return SampledFrame(
            index=index,
            timestamp_ms=timestamp_ms,
            frame_index=frame_index,
            rgb=frame,
        )


class OverlayWriter:
    """把带标注的 RGB 帧流式编码成 H.264 MP4（无 ffmpeg 中间帧文件）。"""

    def __init__(
        self,
        output_path: str | Path,
        *,
        width: int,
        height: int,
        fps: float,
        ffmpeg: str | None = None,
        codec: str = "libx264",
    ) -> None:
        self.output_path = Path(output_path)
        self.width = int(width)
        self.height = int(height)
        self.fps = float(fps)
        self.codec = codec
        self.ffmpeg = find_ffmpeg(ffmpeg)
        self._process: subprocess.Popen[bytes] | None = None
        self._stderr: _StderrTail | None = None
        self._closed = False
        self._frames_written = 0

    def start(self) -> "OverlayWriter":
        if self._process is not None:
            return self
        self.output_path.parent.mkdir(parents=True, exist_ok=True)
        self._stderr = _StderrTail("encode")
        command = [
            self.ffmpeg,
            "-y",
            "-hide_banner",
            "-loglevel",
            "error",
            "-nostdin",
            "-f",
            "rawvideo",
            "-pix_fmt",
            "rgb24",
            "-s",
            f"{self.width}x{self.height}",
            "-r",
            _fmt_fps(self.fps),
            "-i",
            "pipe:0",
            "-an",
            # 奇数宽高在 yuv420p 下会失败，pad 到偶数（偶数尺寸时是 no-op）。
            "-vf",
            "pad=ceil(iw/2)*2:ceil(ih/2)*2",
            "-c:v",
            self.codec,
        ]
        if self.codec == "libx264":
            command += ["-preset", "veryfast", "-crf", "23"]
        else:
            command += ["-q:v", "4"]
        command += ["-pix_fmt", "yuv420p", "-movflags", "+faststart", str(self.output_path)]
        self._process = subprocess.Popen(
            command,
            stdin=subprocess.PIPE,
            stdout=subprocess.DEVNULL,
            stderr=self._stderr.file,
            bufsize=0,
        )
        return self

    def write(self, frame_rgb: np.ndarray) -> None:
        if self._closed:
            raise OverlayEncodeError("叠加视频编码器已关闭，不能再写入帧")
        if self._process is None:
            self.start()
        assert self._process is not None and self._process.stdin is not None
        array = np.ascontiguousarray(frame_rgb)
        if array.dtype != np.uint8 or array.shape != (self.height, self.width, 3):
            raise OverlayEncodeError(
                f"叠加帧格式不符合预期：dtype={array.dtype} shape={array.shape}",
            )
        try:
            self._process.stdin.write(array.tobytes())
        except (BrokenPipeError, OSError) as exc:
            tail = self._stderr.read_tail() if self._stderr else ""
            raise OverlayEncodeError(f"写入叠加帧失败：{exc}；ffmpeg：{tail}") from exc
        self._frames_written += 1

    def close(self) -> None:
        if self._closed:
            return
        self._closed = True
        process = self._process
        if process is not None:
            try:
                if process.stdin is not None:
                    process.stdin.close()
            except OSError:
                pass
            try:
                return_code = process.wait(timeout=300)
            except subprocess.TimeoutExpired:  # pragma: no cover - 极少
                process.kill()
                return_code = process.wait(timeout=30)
            tail = self._stderr.read_tail() if self._stderr else ""
            if self._stderr is not None:
                self._stderr.close()
                self._stderr = None
            self._process = None
            if return_code != 0:
                self.output_path.unlink(missing_ok=True)
                raise OverlayEncodeError(f"ffmpeg 编码失败（exit={return_code}）：{tail}")
        if self._frames_written == 0:
            self.output_path.unlink(missing_ok=True)
            raise OverlayEncodeError("没有写入任何帧，未生成叠加视频")
        if not self.output_path.is_file() or self.output_path.stat().st_size == 0:
            raise OverlayEncodeError(f"叠加视频未生成或为空：{self.output_path}")

    def abort(self) -> None:
        """异常路径：杀掉编码进程并删除半成品。"""
        process = self._process
        self._process = None
        self._closed = True
        if process is not None:
            try:
                if process.stdin is not None:
                    process.stdin.close()
            except OSError:
                pass
            if process.poll() is None:
                process.kill()
            try:
                process.wait(timeout=30)
            except subprocess.TimeoutExpired:  # pragma: no cover
                pass
        if self._stderr is not None:
            self._stderr.close()
            self._stderr = None
        try:
            self.output_path.unlink(missing_ok=True)
        except OSError:
            pass

    def __enter__(self) -> "OverlayWriter":
        return self.start()

    def __exit__(self, exc_type, exc, tb) -> None:  # noqa: ANN001 - 上下文协议
        if exc_type is None:
            self.close()
        else:
            self.abort()

    @property
    def frames_written(self) -> int:
        return self._frames_written
