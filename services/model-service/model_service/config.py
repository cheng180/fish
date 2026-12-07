"""模型服务运行时配置。

优先级（高 → 低）：

1. 命令行显式参数（``Settings.load(overrides=...)``）；
2. 进程环境变量；
3. 本地 ``.env``（默认读 ``apps/api/.env``，与后端共用 WORKER_TOKEN / STORAGE_DIR）；
4. 内置默认值。

这里只做"读配置 + 校验"，不创建任何目录、不加载模型，方便纯逻辑测试。
"""

from __future__ import annotations

import os
import socket
from dataclasses import dataclass, replace
from pathlib import Path

#: 本地 .env 查找顺序；进程环境变量仍然优先于任何 .env。
ENV_FILE_OVERRIDE = "MODEL_SERVICE_ENV_FILE"

DEFAULT_SAMPLE_FPS = 2.0
DEFAULT_CONF_THRESHOLD = 0.25
DEFAULT_IOU_THRESHOLD = 0.45
DEFAULT_API_BASE_URL = "http://127.0.0.1:3001/api/v1"
DEFAULT_MODEL_SUBPATH = "training/modules/segmentation/weights/seg-002-fish10/best.onnx"
DEFAULT_MODEL_NAME = "seg-002-fish10 (YOLO26n-seg ONNX)"
DEFAULT_MODEL_VERSION = "seg-002-fish10:v0.1"


class ConfigError(RuntimeError):
    """配置缺失或不合法。"""


def find_repo_root(start: Path | None = None) -> Path:
    """向上查找包含 ``apps/api`` 与 ``training`` 的仓库根目录。"""
    current = (start or Path(__file__).resolve()).resolve()
    for candidate in (current, *current.parents):
        if (candidate / "apps" / "api").is_dir() and (candidate / "training").is_dir():
            return candidate
    # 兜底：model_service/config.py → services/model-service → services → 仓库根
    parents = Path(__file__).resolve().parents
    if len(parents) >= 3:
        return parents[3]
    return Path.cwd()


def parse_dotenv(path: Path) -> dict[str, str]:
    """极简 .env 解析：KEY=VALUE、# 注释、可选引号；不展开变量。"""
    values: dict[str, str] = {}
    try:
        text = path.read_text(encoding="utf-8", errors="replace")
    except OSError:
        return values
    for raw_line in text.splitlines():
        line = raw_line.strip()
        if not line or line.startswith("#") or "=" not in line:
            continue
        key, _, value = line.partition("=")
        key = key.strip()
        if key.startswith("export "):
            key = key[len("export ") :].strip()
        value = value.strip()
        if len(value) >= 2 and value[0] == value[-1] and value[0] in {"'", '"'}:
            value = value[1:-1]
        if key:
            values[key] = value
    return values


def load_dotenv(repo_root: Path) -> dict[str, str]:
    """按优先级合并候选 .env；先出现的不覆盖。返回纯数据，不污染 os.environ。"""
    candidates = [
        Path(os.environ.get(ENV_FILE_OVERRIDE, "")) if os.environ.get(ENV_FILE_OVERRIDE) else None,
        repo_root / "apps" / "api" / ".env",
        repo_root / ".env",
    ]
    merged: dict[str, str] = {}
    for candidate in candidates:
        if candidate is None or not candidate.is_file():
            continue
        for key, value in parse_dotenv(candidate).items():
            merged.setdefault(key, value)
    return merged


def _get(env: dict[str, str], dotenv: dict[str, str], names: tuple[str, ...], default: str) -> str:
    for name in names:
        if name in env and env[name] != "":
            return env[name]
    for name in names:
        if name in dotenv and dotenv[name] != "":
            return dotenv[name]
    return default


def _as_float(value: str, key: str) -> float:
    try:
        return float(value)
    except (TypeError, ValueError) as exc:
        raise ConfigError(f"环境变量 {key} 不是合法数字：{value!r}") from exc


def _as_int(value: str, key: str) -> int:
    try:
        return int(float(value))
    except (TypeError, ValueError) as exc:
        raise ConfigError(f"环境变量 {key} 不是合法整数：{value!r}") from exc


def _as_bool(value: str, key: str) -> bool:
    normalized = value.strip().lower()
    if normalized in {"1", "true", "yes", "on", "y"}:
        return True
    if normalized in {"0", "false", "no", "off", "n"}:
        return False
    raise ConfigError(f"环境变量 {key} 不是合法布尔值：{value!r}")


def _resolve_path(raw: str, base: Path) -> Path:
    path = Path(raw).expanduser()
    if not path.is_absolute():
        path = base / path
    return path.resolve()


def _default_model_path(repo_root: Path) -> Path:
    direct = repo_root / DEFAULT_MODEL_SUBPATH
    if direct.is_file():
        return direct
    # 只回退到新的 seg 权重目录，禁止回退到旧 det 权重。
    weights_root = repo_root / "training" / "modules" / "segmentation" / "weights"
    if weights_root.is_dir():
        onnx_files = sorted(weights_root.rglob("*.onnx"))
        if onnx_files:
            return onnx_files[0].resolve()
    return direct


def _detect_font(repo_root: Path) -> Path | None:
    candidates = [
        repo_root / "services" / "model-service" / "assets" / "fonts" / "msyh.ttc",
        Path("C:/Windows/Fonts/msyh.ttc"),
        Path("C:/Windows/Fonts/msyhbd.ttc"),
        Path("C:/Windows/Fonts/simhei.ttf"),
        Path("C:/Windows/Fonts/simsun.ttc"),
        Path("C:/Windows/Fonts/Deng.ttf"),
        Path("/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf"),
        Path("/System/Library/Fonts/PingFang.ttc"),
    ]
    for candidate in candidates:
        try:
            if candidate.is_file():
                return candidate
        except OSError:  # pragma: no cover - 权限异常时忽略该候选
            continue
    return None


@dataclass(frozen=True)
class Settings:
    """运行时配置快照（不可变，worker 一次启动读一次）。"""

    repo_root: Path
    api_base_url: str
    worker_token: str
    storage_dir: Path
    model_path: Path
    model_name: str
    model_version: str
    sample_fps: float
    conf_threshold: float
    iou_threshold: float
    overlay_enabled: bool
    overlay_codec: str
    font_path: Path | None
    ffmpeg_path: str | None
    max_frames: int
    progress_interval_seconds: float
    poll_interval_seconds: float
    api_timeout_seconds: float
    worker_id: str
    onnx_threads: int
    log_level: str

    @classmethod
    def load(cls, overrides: dict[str, object] | None = None) -> "Settings":
        repo_root = find_repo_root()
        env = dict(os.environ)
        dotenv = load_dotenv(repo_root)

        api_base_url = _get(
            env,
            dotenv,
            ("MODEL_SERVICE_API_BASE_URL", "API_BASE_URL"),
            DEFAULT_API_BASE_URL,
        ).rstrip("/")
        worker_token = _get(env, dotenv, ("WORKER_TOKEN",), "").strip()

        storage_raw = _get(
            env,
            dotenv,
            ("MODEL_SERVICE_STORAGE_DIR", "STORAGE_DIR"),
            "storage",
        )
        storage_base = repo_root / "apps" / "api" if (repo_root / "apps" / "api").is_dir() else repo_root
        storage_dir = _resolve_path(storage_raw, storage_base)

        model_raw = _get(env, dotenv, ("MODEL_SERVICE_MODEL_PATH", "MODEL_PATH"), str(_default_model_path(repo_root)))
        model_path = _resolve_path(model_raw, repo_root)

        model_name = _get(env, dotenv, ("MODEL_SERVICE_MODEL_NAME", "MODEL_NAME"), DEFAULT_MODEL_NAME)
        model_version = _get(
            env,
            dotenv,
            ("MODEL_SERVICE_MODEL_VERSION", "MODEL_VERSION"),
            DEFAULT_MODEL_VERSION,
        )

        sample_fps = _as_float(
            _get(env, dotenv, ("MODEL_SERVICE_SAMPLE_FPS", "SAMPLE_FPS"), str(DEFAULT_SAMPLE_FPS)),
            "SAMPLE_FPS",
        )
        conf_threshold = _as_float(
            _get(
                env,
                dotenv,
                ("MODEL_SERVICE_CONF_THRESHOLD", "CONF_THRESHOLD"),
                str(DEFAULT_CONF_THRESHOLD),
            ),
            "CONF_THRESHOLD",
        )
        iou_threshold = _as_float(
            _get(env, dotenv, ("MODEL_SERVICE_IOU_THRESHOLD", "IOU_THRESHOLD"), str(DEFAULT_IOU_THRESHOLD)),
            "IOU_THRESHOLD",
        )
        overlay_enabled = _as_bool(
            _get(env, dotenv, ("MODEL_SERVICE_OVERLAY", "OVERLAY"), "true"),
            "OVERLAY",
        )
        overlay_codec = _get(env, dotenv, ("MODEL_SERVICE_OVERLAY_CODEC", "OVERLAY_CODEC"), "libx264")
        ffmpeg_raw = _get(env, dotenv, ("MODEL_SERVICE_FFMPEG_PATH", "FFMPEG_PATH"), "")
        ffmpeg_path = str(_resolve_path(ffmpeg_raw, repo_root)) if ffmpeg_raw else None

        font_raw = _get(env, dotenv, ("MODEL_SERVICE_FONT_PATH", "OVERLAY_FONT_PATH"), "")
        font_path = _resolve_path(font_raw, repo_root) if font_raw else _detect_font(repo_root)

        max_frames = _as_int(
            _get(env, dotenv, ("MODEL_SERVICE_MAX_FRAMES", "MAX_FRAMES"), "0"),
            "MAX_FRAMES",
        )
        progress_interval = _as_float(
            _get(env, dotenv, ("PROGRESS_INTERVAL_SECONDS",), "5"),
            "PROGRESS_INTERVAL_SECONDS",
        )
        poll_interval = _as_float(
            _get(env, dotenv, ("WORKER_POLL_INTERVAL_SECONDS",), "10"),
            "WORKER_POLL_INTERVAL_SECONDS",
        )
        api_timeout = _as_float(
            _get(env, dotenv, ("WORKER_API_TIMEOUT_SECONDS",), "60"),
            "WORKER_API_TIMEOUT_SECONDS",
        )
        worker_id = _get(
            env,
            dotenv,
            ("MODEL_SERVICE_WORKER_ID", "WORKER_ID"),
            f"{socket.gethostname()}-model-service",
        )
        onnx_threads = _as_int(
            _get(env, dotenv, ("MODEL_SERVICE_ONNX_THREADS", "ONNX_INTRA_OP_THREADS"), "0"),
            "ONNX_INTRA_OP_THREADS",
        )
        log_level = _get(env, dotenv, ("LOG_LEVEL",), "INFO").upper()

        settings = cls(
            repo_root=repo_root,
            api_base_url=api_base_url,
            worker_token=worker_token,
            storage_dir=storage_dir,
            model_path=model_path,
            model_name=model_name,
            model_version=model_version,
            sample_fps=sample_fps,
            conf_threshold=conf_threshold,
            iou_threshold=iou_threshold,
            overlay_enabled=overlay_enabled,
            overlay_codec=overlay_codec,
            font_path=font_path,
            ffmpeg_path=ffmpeg_path,
            max_frames=max_frames,
            progress_interval_seconds=progress_interval,
            poll_interval_seconds=poll_interval,
            api_timeout_seconds=api_timeout,
            worker_id=worker_id,
            onnx_threads=onnx_threads,
            log_level=log_level,
        )
        settings.validate()
        if overrides:
            settings = replace(settings, **{k: v for k, v in overrides.items() if v is not None})
            settings.validate()
        return settings

    def validate(self) -> None:
        if not (0 < self.sample_fps <= 120):
            raise ConfigError(f"SAMPLE_FPS 必须在 (0, 120] 区间，当前 {self.sample_fps}")
        if not (0 <= self.conf_threshold <= 1):
            raise ConfigError(f"CONF_THRESHOLD 必须在 [0, 1] 区间，当前 {self.conf_threshold}")
        if not (0 <= self.iou_threshold <= 1):
            raise ConfigError(f"IOU_THRESHOLD 必须在 [0, 1] 区间，当前 {self.iou_threshold}")
        if self.max_frames < 0:
            raise ConfigError(f"MAX_FRAMES 必须 >= 0，当前 {self.max_frames}")
        if self.progress_interval_seconds <= 0:
            raise ConfigError("PROGRESS_INTERVAL_SECONDS 必须 > 0")
        if self.api_timeout_seconds <= 0:
            raise ConfigError("WORKER_API_TIMEOUT_SECONDS 必须 > 0")

    def require_worker(self) -> None:
        """循环 worker 模式的最低要求：有 token、有存储目录根。"""
        if not self.worker_token:
            raise ConfigError(
                "缺少 WORKER_TOKEN：请在 apps/api/.env 或环境变量中配置（不要提交到仓库）",
            )
        if not self.api_base_url.startswith(("http://", "https://")):
            raise ConfigError(f"API_BASE_URL 必须是 http(s) 地址，当前 {self.api_base_url!r}")

    def storage_path(self, storage_key: str) -> Path:
        """把后端的相对 storageKey 解析为本地绝对路径，禁止越出 STORAGE_DIR。"""
        raw = str(storage_key)
        # 后端只发相对 key；绝对路径（Windows 盘符 / UNC / POSIX）一律拒绝。
        if Path(raw).is_absolute() or raw.startswith(("\\\\", "//")):
            raise ConfigError(f"非法 storageKey（必须是相对路径）：{storage_key!r}")
        key = raw.replace("\\", "/").lstrip("/")
        if not key:
            raise ConfigError("storageKey 为空")
        parts = [part for part in key.split("/") if part not in {"", "."}]
        if any(part == ".." for part in parts):
            raise ConfigError(f"非法 storageKey（包含 ..）：{storage_key!r}")
        root = self.storage_dir.resolve()
        target = root.joinpath(*parts).resolve()
        if target != root and root not in target.parents:
            raise ConfigError(f"非法 storageKey（越出存储根目录）：{storage_key!r}")
        return target

    @property
    def results_dir(self) -> Path:
        return self.storage_dir / "results"
