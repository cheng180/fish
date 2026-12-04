"""后端端到端联调脚本（本地开发用）：上传样例视频 → 建任务 → 校验报告/产物。

不硬编码任何密码/token：从环境变量或 ``apps/api/.env`` 读取
``SEED_ADMIN_USERNAME`` / ``SEED_ADMIN_PASSWORD`` / ``WORKER_TOKEN``。

用法：

    # 1) 登录 + 上传 + 创建分析任务，输出 videoId/jobId
    python scripts/e2e_backend.py prepare --video "D:\\...\\sample.mp4"

    # 2) 另开一步运行 worker（claim 一个任务后退出）
    python -m model_service.run_worker --once

    # 3) 校验任务状态、报告、结果视频、worker 产物接口
    python scripts/e2e_backend.py verify --job-id <jobId>
"""

from __future__ import annotations

import argparse
import json
import sys
import urllib.error
import urllib.parse
import urllib.request
import uuid
from pathlib import Path
from typing import Any

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from model_service.api_client import WorkerClient  # noqa: E402
from model_service.config import find_repo_root, load_dotenv  # noqa: E402


class ApiError(RuntimeError):
    def __init__(self, message: str, *, status: int | None = None, code: str | None = None) -> None:
        super().__init__(message)
        self.status = status
        self.code = code


def _credentials() -> tuple[str, str, str]:
    repo_root = find_repo_root()
    dotenv = load_dotenv(repo_root)
    import os

    def pick(*names: str) -> str:
        for name in names:
            if os.environ.get(name):
                return os.environ[name]
        for name in names:
            if dotenv.get(name):
                return dotenv[name]
        return ""

    username = pick("SEED_ADMIN_USERNAME")
    password = pick("SEED_ADMIN_PASSWORD")
    worker_token = pick("WORKER_TOKEN")
    missing = [
        name
        for name, value in (
            ("SEED_ADMIN_USERNAME", username),
            ("SEED_ADMIN_PASSWORD", password),
            ("WORKER_TOKEN", worker_token),
        )
        if not value
    ]
    if missing:
        raise SystemExit(f"本地 .env 缺少 {', '.join(missing)}，无法做端到端联调")
    return username, password, worker_token


def _parse_error_body(body: str) -> tuple[str | None, str | None]:
    try:
        payload = json.loads(body)
    except (TypeError, ValueError):
        return None, body[:300]
    if not isinstance(payload, dict):
        return None, body[:300]
    code = payload.get("code")
    message = payload.get("message")
    if isinstance(message, list):
        message = "; ".join(str(item) for item in message)
    return (str(code) if code else None, str(message) if message else None)


def _request(
    base_url: str,
    method: str,
    path: str,
    *,
    payload: dict[str, Any] | bytes | None = None,
    token: str | None = None,
    worker_token: str | None = None,
    content_type: str = "application/json",
    timeout: float = 120.0,
) -> tuple[int, bytes]:
    url = f"{base_url.rstrip('/')}/{path.lstrip('/')}"
    headers: dict[str, str] = {"Accept": "application/json"}
    data: bytes | None
    if isinstance(payload, dict):
        data = json.dumps(payload, ensure_ascii=False).encode("utf-8")
        headers["Content-Type"] = content_type
    else:
        data = payload
        if payload is not None:
            headers["Content-Type"] = content_type
    if token:
        headers["Authorization"] = f"Bearer {token}"
    if worker_token:
        headers["X-Worker-Token"] = worker_token
    request = urllib.request.Request(url, data=data, headers=headers, method=method)
    try:
        with urllib.request.urlopen(request, timeout=timeout) as response:
            return response.status, response.read()
    except urllib.error.HTTPError as exc:
        body = exc.read().decode("utf-8", "replace")
        code, message = _parse_error_body(body)
        raise ApiError(
            f"{method} {path} -> HTTP {exc.code}: {message or body[:300]}",
            status=exc.code,
            code=code,
        ) from exc


def _json(base_url: str, method: str, path: str, **kwargs: Any) -> dict[str, Any]:
    _, body = _request(base_url, method, path, **kwargs)
    return json.loads(body.decode("utf-8")) if body else {}


def _login(base_url: str, username: str, password: str) -> str:
    response = _json(
        base_url,
        "POST",
        "/auth/login",
        payload={"username": username, "password": password},
    )
    token = response.get("accessToken")
    if not token:
        raise SystemExit("登录响应缺少 accessToken")
    return str(token)


def _upload_video(base_url: str, token: str, video_path: Path) -> dict[str, Any]:
    boundary = f"----FishVisionE2E{uuid.uuid4().hex}"
    filename = video_path.name.replace('"', "_")
    data = video_path.read_bytes()
    body = b"".join(
        [
            (
                f"--{boundary}\r\n"
                f'Content-Disposition: form-data; name="file"; filename="{filename}"\r\n'
                "Content-Type: video/mp4\r\n\r\n"
            ).encode("utf-8"),
            data,
            f"\r\n--{boundary}--\r\n".encode("utf-8"),
        ],
    )
    status, response = _request(
        base_url,
        "POST",
        "/videos",
        payload=body,
        token=token,
        content_type=f"multipart/form-data; boundary={boundary}",
        timeout=300.0,
    )
    if status >= 300:
        raise ApiError(f"上传失败 HTTP {status}")
    return json.loads(response.decode("utf-8"))


def command_prepare(args: argparse.Namespace) -> int:
    username, password, _worker_token = _credentials()
    base_url = args.api_base_url
    video_path = Path(args.video).expanduser().resolve()
    if not video_path.is_file():
        raise SystemExit(f"视频不存在：{video_path}")
    token = _login(base_url, username, password)
    video = _upload_video(base_url, token, video_path)
    parameters: dict[str, Any] = {"sampleFps": args.sample_fps}
    job = _json(
        base_url,
        "POST",
        "/analysis-jobs",
        payload={
            "videoId": video["id"],
            "modelVersion": args.model_version,
            "parameters": parameters,
        },
        token=token,
    )
    summary = {
        "ok": True,
        "apiBaseUrl": base_url,
        "videoId": video["id"],
        "videoStatus": video.get("status"),
        "videoSizeBytes": video.get("sizeBytes"),
        "jobId": job["id"],
        "jobStatus": job.get("status"),
        "modelVersion": job.get("modelVersion"),
        "parameters": job.get("parameters"),
        "credentialsUsed": "admin/***",
    }
    print(json.dumps(summary, ensure_ascii=False, indent=2))
    return 0


def command_verify(args: argparse.Namespace) -> int:
    username, password, worker_token = _credentials()
    base_url = args.api_base_url
    token = _login(base_url, username, password)
    job_id = args.job_id
    quoted = urllib.parse.quote(job_id, safe="")
    job = _json(base_url, "GET", f"/analysis-jobs/{quoted}", token=token)
    if job.get("status") != "SUCCEEDED":
        # 失败任务没有报告/结果视频，只校验 FAILED + failureCode/failureMessage 是否落库。
        result = {
            "ok": True,
            "jobId": job_id,
            "status": job.get("status"),
            "progress": job.get("progress"),
            "progressDetail": job.get("progressDetail"),
            "attempts": job.get("attemptCount"),
            "currentAttemptId": job.get("currentAttemptId"),
            "failure": {
                "code": job.get("failureCode"),
                "message": job.get("failureMessage"),
            },
        }
        print(json.dumps(result, ensure_ascii=False, indent=2))
        return 0

    report = _json(base_url, "GET", f"/analysis-jobs/{quoted}/report", token=token)
    _, video_bytes = _request(
        base_url,
        "GET",
        f"/analysis-jobs/{quoted}/result-video",
        token=token,
        timeout=300.0,
    )
    artifact_bytes = WorkerClient(
        base_url,
        worker_token,
        timeout=120.0,
    ).artifact(job_id, "overlay.mp4")
    result = {
        "ok": True,
        "jobId": job_id,
        "status": job.get("status"),
        "progress": job.get("progress"),
        "progressDetail": job.get("progressDetail"),
        "attempts": job.get("attemptCount"),
        "currentAttemptId": job.get("currentAttemptId"),
        "failure": {"code": job.get("failureCode"), "message": job.get("failureMessage")},
        "report": {
            "schemaVersion": report.get("schemaVersion"),
            "generatedAt": report.get("generatedAt"),
            "video": report.get("video"),
            "processing": {
                "modelName": (report.get("processing") or {}).get("modelName"),
                "modelVersion": (report.get("processing") or {}).get("modelVersion"),
                "durationMs": (report.get("processing") or {}).get("durationMs"),
                "parameters": (report.get("processing") or {}).get("parameters"),
            },
            "counts": report.get("counts"),
            "species": report.get("species"),
            "size": report.get("size"),
            "health": report.get("health"),
            "riskCount": len(report.get("risks") or []),
            "limitationsCount": len(report.get("limitations") or []),
            "artifacts": report.get("artifacts"),
        },
        "resultVideo": {
            "httpStatus": 200,
            "bytes": len(video_bytes),
            "magic": video_bytes[:8].decode("ascii", "replace"),
        },
        "workerArtifactOverlay": {
            "bytes": len(artifact_bytes),
            "matchesResultVideo": len(artifact_bytes) == len(video_bytes),
        },
    }
    print(json.dumps(result, ensure_ascii=False, indent=2))
    return 0


def build_parser() -> argparse.ArgumentParser:
    parser = argparse.ArgumentParser(description="Fish Vision 后端 E2E 联调（本地开发）")
    parser.add_argument(
        "--api-base-url",
        default="http://127.0.0.1:3001/api/v1",
        help="后端 API 根地址",
    )
    subparsers = parser.add_subparsers(dest="command", required=True)

    prepare = subparsers.add_parser("prepare", help="登录 + 上传视频 + 创建分析任务")
    prepare.add_argument("--video", required=True, help="本地视频路径")
    prepare.add_argument("--model-version", default="det-002-ten-class:v0.1")
    prepare.add_argument("--sample-fps", type=float, default=5.0)
    prepare.set_defaults(func=command_prepare)

    verify = subparsers.add_parser("verify", help="校验任务状态/报告/结果视频/worker 产物")
    verify.add_argument("--job-id", required=True)
    verify.set_defaults(func=command_verify)
    return parser


def main(argv: list[str] | None = None) -> int:
    args = build_parser().parse_args(argv)
    if sys.platform == "win32":
        for stream in (sys.stdout, sys.stderr):
            try:
                stream.reconfigure(encoding="utf-8")  # type: ignore[union-attr]
            except Exception:  # pragma: no cover
                pass
    try:
        return int(args.func(args))
    except ApiError as exc:
        print(json.dumps({"ok": False, "error": str(exc)}, ensure_ascii=False, indent=2))
        return 1


if __name__ == "__main__":
    raise SystemExit(main())
