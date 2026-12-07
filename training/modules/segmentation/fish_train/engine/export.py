"""权重导出：ONNX，并写出 sha256 与元信息。

Ultralytics 负责真正的导出，这里只补两件仓库要求的事：同目录写一份
``<name>.json`` 记录尺寸、opset、哈希，导出失败不留半成品。
"""

from __future__ import annotations

import json
from pathlib import Path
from typing import Any

from .run import sha256_file


def export_onnx(
    weights: str | Path,
    output: str | Path | None = None,
    *,
    imgsz: int = 416,
    opset: int = 17,
    dynamic: bool = False,
) -> dict[str, Any]:
    from ultralytics import YOLO

    model = YOLO(str(weights))
    exported = Path(
        model.export(format="onnx", imgsz=imgsz, opset=opset, dynamic=dynamic)
    )
    if output is not None:
        target = Path(output)
        target.parent.mkdir(parents=True, exist_ok=True)
        if exported.resolve() != target.resolve():
            exported.replace(target)
        exported = target
    info = {
        "format": "onnx",
        "path": str(exported),
        "bytes": exported.stat().st_size,
        "sha256": sha256_file(exported),
        "imgsz": imgsz,
        "opset": opset,
        "dynamic": dynamic,
        "sourceWeights": str(weights),
        "sourceSha256": sha256_file(weights) if Path(weights).is_file() else None,
    }
    exported.with_name(exported.name + ".json").write_text(
        json.dumps(info, ensure_ascii=False, indent=2), encoding="utf-8"
    )
    return info
