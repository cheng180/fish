"""TypeScript 后端 worker 内部协议客户端（标准库 urllib 实现）。

协议见 ``docs/design/model-service-protocol.md``：
- 统一前缀 ``/api/v1/internal/worker``；
- 鉴权头 ``X-Worker-Token``；
- 幂等：同一 attempt 重复提交 result 由后端处理。

只依赖标准库，方便在受限的内网/无 pip 环境里做最小联调。
"""

from __future__ import annotations

import json
import logging
import time
import urllib.error
import urllib.parse
import urllib.request
from typing import Any

LOGGER = logging.getLogger(__name__)


class WorkerApiError(RuntimeError):
    """后端返回的业务错误（4xx 或重试耗尽后的 5xx/网络错误）。"""

    def __init__(
        self,
        message: str,
        *,
        status: int | None = None,
        code: str | None = None,
        path: str | None = None,
    ) -> None:
        super().__init__(message)
        self.status = status
        self.code = code
        self.path = path

    def __str__(self) -> str:
        pieces = [super().__str__()]
        if self.status is not None:
            pieces.append(f"status={self.status}")
        if self.code:
            pieces.append(f"code={self.code}")
        if self.path:
            pieces.append(f"path={self.path}")
        return " ".join(pieces)


class _RetryableError(RuntimeError):
    """网络抖动/5xx，可安全重试。"""


def _extract_api_error(body: str) -> tuple[str | None, str | None]:
    """兼容后端 ``{code,message}`` 与 Nest 默认 ``{statusCode,message}`` 两种错误体。"""
    try:
        payload = json.loads(body)
    except (TypeError, ValueError):
        return None, None
    if not isinstance(payload, dict):
        return None, None
    code = payload.get("code")
    message = payload.get("message")
    if isinstance(message, list):  # zod 校验错误可能是数组
        message = "; ".join(str(item) for item in message)
    return (str(code) if code is not None else None, str(message) if message else None)


class WorkerClient:
    """worker 协议最小客户端：claim / probe / progress / result / artifact。"""

    def __init__(
        self,
        base_url: str,
        token: str,
        *,
        timeout: float = 60.0,
        retries: int = 2,
        retry_backoff: float = 1.0,
    ) -> None:
        if not base_url:
            raise ValueError("base_url 不能为空")
        self.base_url = base_url.rstrip("/")
        self._token = token
        self.timeout = timeout
        self.retries = max(0, retries)
        self.retry_backoff = max(0.0, retry_backoff)

    # ---------------------------------------------------------------- 底层请求

    def _url(self, path: str) -> str:
        return f"{self.base_url}/{path.lstrip('/')}"

    def _request_once(
        self,
        method: str,
        path: str,
        payload: dict[str, Any] | None = None,
        *,
        timeout: float | None = None,
        expect_json: bool = True,
    ) -> Any:
        url = self._url(path)
        data = None
        headers = {"Accept": "application/json", "X-Worker-Token": self._token}
        if payload is not None:
            data = json.dumps(payload, ensure_ascii=False).encode("utf-8")
            headers["Content-Type"] = "application/json"
        request = urllib.request.Request(url, data=data, headers=headers, method=method)
        try:
            with urllib.request.urlopen(request, timeout=timeout or self.timeout) as response:
                body = response.read()
                if not expect_json:
                    return body
                return json.loads(body.decode("utf-8")) if body else {}
        except urllib.error.HTTPError as exc:
            body = exc.read().decode("utf-8", "replace")
            code, message = _extract_api_error(body)
            error = WorkerApiError(
                message or f"后端返回 HTTP {exc.code}",
                status=exc.code,
                code=code,
                path=path,
            )
            # 4xx 是确定性的协议错误，不重试；5xx / 429 可重试。
            if exc.code >= 500 or exc.code == 429:
                raise _RetryableError(str(error)) from exc
            raise error from exc
        except (urllib.error.URLError, TimeoutError, ConnectionError) as exc:
            raise _RetryableError(f"网络错误：{exc}") from exc
        except json.JSONDecodeError as exc:  # 后端异常时可能返回非 JSON
            raise _RetryableError(f"响应不是合法 JSON：{exc}") from exc

    def _request(
        self,
        method: str,
        path: str,
        payload: dict[str, Any] | None = None,
        *,
        timeout: float | None = None,
        expect_json: bool = True,
    ) -> Any:
        attempt = 0
        while True:
            try:
                return self._request_once(
                    method,
                    path,
                    payload,
                    timeout=timeout,
                    expect_json=expect_json,
                )
            except _RetryableError as exc:
                if attempt >= self.retries:
                    raise WorkerApiError(
                        f"{exc}（已重试 {attempt} 次）",
                        code="NETWORK_ERROR",
                        path=path,
                    ) from exc
                delay = self.retry_backoff * (2**attempt)
                LOGGER.warning("worker API 请求失败，%.1fs 后重试（%s %s）：%s", delay, method, path, exc)
                time.sleep(delay)
                attempt += 1

    # ---------------------------------------------------------------- 协议接口

    def claim(self, worker_id: str, limit: int = 1) -> list[dict[str, Any]]:
        """领取任务；返回 jobs 列表（可能为空）。"""
        result = self._request(
            "POST",
            "/internal/worker/jobs/claim",
            {"workerId": worker_id, "limit": int(limit)},
        )
        jobs = result.get("jobs") if isinstance(result, dict) else None
        if not isinstance(jobs, list):
            raise WorkerApiError("claim 响应缺少 jobs 数组", path="/internal/worker/jobs/claim")
        return jobs

    def probe(self, attempt_id: str, metadata: dict[str, Any]) -> dict[str, Any]:
        """回填视频探测元信息（时长/分辨率/帧率等）。"""
        return self._request(
            "POST",
            "/internal/worker/videos/probe",
            {"attemptId": attempt_id, "metadata": metadata},
        )

    def progress(
        self,
        job_id: str,
        attempt_id: str,
        *,
        stage: str,
        percent: float,
        processed_frames: int | None = None,
        total_frames: int | None = None,
        heartbeat_only: bool = False,
        timeout: float | None = None,
    ) -> dict[str, Any]:
        """上报进度并刷新租约；``heartbeat_only=True`` 时只续租。"""
        payload: dict[str, Any] = {
            "attemptId": attempt_id,
            "stage": stage,
            "percent": max(0.0, min(100.0, float(percent))),
        }
        if processed_frames is not None:
            payload["processedFrames"] = int(processed_frames)
        if total_frames is not None:
            payload["totalFrames"] = int(total_frames)
        if heartbeat_only:
            payload["heartbeatOnly"] = True
        return self._request(
            "POST",
            f"/internal/worker/jobs/{urllib.parse.quote(job_id, safe='')}/progress",
            payload,
            timeout=timeout,
        )

    def result(
        self,
        job_id: str,
        attempt_id: str,
        *,
        status: str,
        report: dict[str, Any] | None = None,
        error_code: str | None = None,
        error_message: str | None = None,
        timeout: float | None = None,
    ) -> dict[str, Any]:
        """提交终态结果；SUCCEEDED 必须带符合 ReportSchema 的 report。"""
        payload: dict[str, Any] = {"attemptId": attempt_id, "status": status}
        if report is not None:
            payload["report"] = report
        if error_code:
            payload["errorCode"] = error_code[:64]
        if error_message:
            payload["errorMessage"] = error_message[:2000]
        return self._request(
            "POST",
            f"/internal/worker/jobs/{urllib.parse.quote(job_id, safe='')}/result",
            payload,
            timeout=timeout or self.timeout,
        )

    def artifact(self, job_id: str, name: str, *, timeout: float | None = None) -> bytes:
        """读取当前 attempt 的产物（自检/联调用，二进制）。"""
        return self._request(
            "GET",
            f"/internal/worker/jobs/{urllib.parse.quote(job_id, safe='')}/artifacts/"
            f"{urllib.parse.quote(name, safe='')}",
            timeout=timeout,
            expect_json=False,
        )
