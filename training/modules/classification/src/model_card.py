"""模型卡（model card）：给 ``model-service`` 部署 cls 所需要的全部元信息。

ONNX 本身只说明「网络长什么样」，部署方还需要：类别顺序、输入尺寸、每类阈值、
训练权重与评估报告的哈希。没有这些，推理侧只能猜阈值——EXP-006 已经证明阈值随种子浮动
（dead 0.40–0.55），猜错会直接改变误报量。

本文件只做组装与落盘，不做推理；ONNX 由 ``fish_train.engine.export`` 导出。
"""

from __future__ import annotations

import hashlib
import json
import platform
from pathlib import Path
from typing import Any, Mapping

SCHEMA_VERSION = "cls-model-card-1.0"


def sha256_file(path: str | Path) -> str:
    digest = hashlib.sha256()
    with Path(path).open("rb") as handle:
        for chunk in iter(lambda: handle.read(4 * 1024 * 1024), b""):
            digest.update(chunk)
    return digest.hexdigest()


def runtime_env() -> dict[str, Any]:
    """记录导出环境；缺包不报错，写成 null。"""
    env: dict[str, Any] = {"python": platform.python_version(), "platform": platform.platform()}
    for name in ("torch", "ultralytics"):
        try:
            module = __import__(name)
            env[name] = getattr(module, "__version__", None)
        except Exception:  # noqa: BLE001 - 模型卡不能因为缺包就写不出来
            env[name] = None
    return env


def build_card(
    *,
    model_id: str,
    classes: list[str],
    imgsz: int,
    onnx: Mapping[str, Any],
    weights_path: str | Path,
    thresholds: Mapping[str, Any],
    metrics_path: str | Path | None = None,
    task: str = "detect",
) -> dict[str, Any]:
    """组装模型卡；哈希一律现算，不信任调用方传进来的值。"""
    weights = Path(weights_path)
    card: dict[str, Any] = {
        "schemaVersion": SCHEMA_VERSION,
        "modelId": model_id,
        "task": task,
        "classes": list(classes),
        "imgsz": int(imgsz),
        "thresholds": {
            "dead": float(thresholds["dead"]),
            "live": float(thresholds["live"]),
            "low": float(thresholds["low"]),
            "source": str(thresholds.get("source", "")),
        },
        "onnx": {
            "path": str(onnx.get("path")),
            "bytes": int(onnx.get("bytes") or 0),
            "sha256": str(onnx.get("sha256")),
            "opset": int(onnx.get("opset") or 0),
            "dynamic": bool(onnx.get("dynamic")),
        },
        "weights": {
            "path": str(weights),
            "sha256": sha256_file(weights) if weights.is_file() else None,
        },
        "env": runtime_env(),
        "healthStates": ["LIVE", "SUSPECTED_DEAD", "UNCERTAIN"],
        "note": "health 由 perClass 阈值决定；UNCERTAIN 需 needsReview=true，不并入确定死亡数",
    }
    if metrics_path is not None:
        path = Path(metrics_path)
        card["metrics"] = {
            "path": str(path),
            "sha256": sha256_file(path) if path.is_file() else None,
        }
    return card


def write_card(card: Mapping[str, Any], path: str | Path) -> Path:
    target = Path(path)
    target.parent.mkdir(parents=True, exist_ok=True)
    target.write_text(json.dumps(card, ensure_ascii=False, indent=2), encoding="utf-8")
    return target
