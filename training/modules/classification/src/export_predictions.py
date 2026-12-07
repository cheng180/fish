"""固定样例逐帧预测导出：给 ``model-service`` 的交接证据。

设计文档 §7.5 要求「本模块交付固定样例逐帧预测 JSON/CSV 作为交接证据」，因为
视频高亮、时间戳、数量口径的验收在渲染侧，但**预测内容必须由 cls 产出并带健康状态**。

两种输入：

- **离线（推荐，不需要 GPU）**：``--records cls-records.jsonl``，复用 ``evaluate`` 落盘的逐图
  预测记录，只做阈值→健康状态的映射；
- **在线**：``--weights best.pt --source <图像目录>``，用 Ultralytics 现跑一遍预测。

阈值**必须从该权重对应的 ``cls-metrics.json`` 读取**（``operatingPoint.perClassOperatingPoint``），
与设计 §6.2 一致；命令行可以用 ``--dead-threshold/--live-threshold`` 显式覆盖并记录在输出里。

健康状态映射（逐框）：

======================  ======================  ==============
条件                     health                   needsReview
======================  ======================  ==============
dead 且 score ≥ T_dead    SUSPECTED_DEAD           false
live 且 score ≥ T_live    LIVE                     false
score ∈ [T_low, T)        UNCERTAIN                true
score < T_low             丢弃                     —
======================  ======================  ==============

输出契约（与设计 §6.2 一致）::

    {
      "schemaVersion": "cls-frame-1.0",
      "jobId": "...", "attemptId": "...",
      "thresholds": {"dead": 0.5, "live": 0.4, "low": 0.1, "source": "..."},
      "frames": [
        {"frameIndex": 0, "image": "...", "timestampMs": null,
         "detections": [{"class": "dead_fish", "score": 0.93, "box": [..],
                         "trackId": null, "health": "SUSPECTED_DEAD",
                         "healthConfidence": 0.93, "needsReview": false}]}
      ]
    }
"""

from __future__ import annotations

import csv
import json
from pathlib import Path
from typing import Any, Mapping, Sequence

SCHEMA_VERSION = "cls-frame-1.0"
DEFAULT_LOW_THRESHOLD = 0.10
DEAD = "dead_fish"
LIVE = "live_fish"


def predict_directory(
    weights: str | Path,
    source: str | Path,
    *,
    imgsz: int = 416,
    device: str = "0",
    conf: float = 0.10,
    iou: float = 0.6,
) -> list[dict[str, Any]]:
    """对固定样例图像目录跑一遍预测（在线模式，需要 ultralytics）。

    只用于「拿到固定样例的逐帧预测」，不做统计；统计仍在 ``evaluate`` 里。
    """
    from ultralytics import YOLO  # noqa: PLC0415

    images = sorted(
        str(path)
        for path in Path(source).iterdir()
        if path.suffix.lower() in {".jpg", ".jpeg", ".png", ".bmp", ".webp"}
    )
    if not images:
        raise FileNotFoundError(f"{source} 下没有图像")
    model = YOLO(str(weights))
    results = model.predict(
        source=images, imgsz=int(imgsz), conf=float(conf), iou=float(iou),
        device=str(device), verbose=False, stream=False,
    )
    records: list[dict[str, Any]] = []
    for image, result in zip(images, results):
        boxes = getattr(result, "boxes", None)
        preds: list[dict[str, Any]] = []
        if boxes is not None and len(boxes):
            xyxy = boxes.xyxy.cpu().numpy()
            cls = boxes.cls.cpu().numpy()
            scores = boxes.conf.cpu().numpy()
            preds = [
                {"cls": int(cls[i]), "conf": float(scores[i]),
                 "box": [float(v) for v in xyxy[i]]}
                for i in range(len(xyxy))
            ]
        records.append({"image": image, "pred": preds})
    return records


def load_thresholds(
    metrics_path: str | Path | None,
    *,
    dead: float | None = None,
    live: float | None = None,
    low: float = DEFAULT_LOW_THRESHOLD,
) -> dict[str, Any]:
    """从 ``cls-metrics.json`` 读分类别阈值；显式参数优先，并记录来源。"""
    source = "explicit"
    dead_value, live_value = dead, live
    if metrics_path is not None:
        payload = json.loads(Path(metrics_path).read_text(encoding="utf-8"))
        per_class = (payload.get("sweep") or {}).get("perClassOperatingPoint") or {}
        if dead_value is None:
            dead_value = (per_class.get(DEAD) or {}).get("threshold")
        if live_value is None:
            live_value = (per_class.get(LIVE) or {}).get("threshold")
        if dead_value is None or live_value is None:
            fallback = (payload.get("operatingPoint") or {}).get("threshold")
            dead_value = dead_value if dead_value is not None else fallback
            live_value = live_value if live_value is not None else fallback
        source = str(metrics_path)

    if dead_value is None or live_value is None:
        raise ValueError(
            "缺少阈值：请提供 --metrics（cls-metrics.json），或显式给 --dead-threshold/--live-threshold"
        )
    dead_value, live_value, low = float(dead_value), float(live_value), float(low)
    for name, value in (("dead", dead_value), ("live", live_value), ("low", low)):
        if not 0.0 < value < 1.0:
            raise ValueError(f"{name} 阈值必须在 (0, 1) 内，收到 {value}")
    if not low < min(dead_value, live_value):
        raise ValueError("low 阈值必须小于 dead/live 阈值，否则 UNCERTAIN 区间为空")
    return {"dead": dead_value, "live": live_value, "low": low, "source": source}


def map_health(score: float, class_name: str, thresholds: Mapping[str, Any]) -> tuple[str, bool] | None:
    """单框 → (health, needsReview)；低于采集下限返回 None（丢弃）。"""
    if score < float(thresholds["low"]):
        return None
    if class_name == DEAD:
        return ("SUSPECTED_DEAD", False) if score >= thresholds["dead"] else ("UNCERTAIN", True)
    if class_name == LIVE:
        return ("LIVE", False) if score >= thresholds["live"] else ("UNCERTAIN", True)
    raise ValueError(f"未知类别 {class_name!r}，只支持 {DEAD}/{LIVE}")


def build_frames(
    records: Sequence[Mapping[str, Any]],
    classes: Sequence[str],
    thresholds: Mapping[str, Any],
    *,
    job_id: str,
    attempt_id: str,
) -> dict[str, Any]:
    """把逐图预测记录转成交接契约；``records`` 结构同 ``collect.collect_predictions``。"""
    class_names = tuple(classes)
    frames: list[dict[str, Any]] = []
    for index, record in enumerate(records):
        detections: list[dict[str, Any]] = []
        for pred in record.get("pred") or []:
            class_index = int(pred["cls"])
            name = class_names[class_index] if class_index < len(class_names) else str(class_index)
            score = float(pred.get("conf", 0.0))
            mapped = map_health(score, name, thresholds)
            if mapped is None:
                continue
            health, needs_review = mapped
            detections.append(
                {
                    "class": name,
                    "score": score,
                    "box": [float(value) for value in pred["box"]],
                    "trackId": pred.get("trackId"),
                    "health": health,
                    "healthConfidence": score,
                    "needsReview": needs_review,
                }
            )
        detections.sort(key=lambda item: -item["score"])
        frames.append(
            {
                "frameIndex": index,
                "image": record.get("image"),
                "timestampMs": record.get("timestampMs"),
                "detections": detections,
            }
        )
    return {
        "schemaVersion": SCHEMA_VERSION,
        "jobId": job_id,
        "attemptId": attempt_id,
        "thresholds": dict(thresholds),
        "frames": frames,
    }


def summarize(report: Mapping[str, Any]) -> dict[str, int]:
    """逐帧计数：方便和渲染侧核对「当前帧死鱼数 / UNCERTAIN 数」。"""
    counts = {"frames": len(report.get("frames") or []), "SUSPECTED_DEAD": 0, "LIVE": 0, "UNCERTAIN": 0}
    for frame in report.get("frames") or []:
        for detection in frame.get("detections") or []:
            counts[detection["health"]] = counts.get(detection["health"], 0) + 1
    return counts


def write_outputs(
    report: Mapping[str, Any],
    out_dir: str | Path,
    *,
    fmt: str = "both",
    stem: str = "cls-frames",
) -> dict[str, str]:
    """写 JSON / CSV；CSV 一框一行，便于渲染侧对照。"""
    target = Path(out_dir)
    target.mkdir(parents=True, exist_ok=True)
    paths: dict[str, str] = {}
    if fmt in ("json", "both"):
        json_path = target / f"{stem}.json"
        json_path.write_text(json.dumps(report, ensure_ascii=False, indent=2), encoding="utf-8")
        paths["json"] = str(json_path)
    if fmt in ("csv", "both"):
        csv_path = target / f"{stem}.csv"
        with csv_path.open("w", encoding="utf-8", newline="") as handle:
            writer = csv.writer(handle)
            writer.writerow(
                ["frameIndex", "image", "class", "score", "x1", "y1", "x2", "y2",
                 "health", "healthConfidence", "needsReview", "trackId"]
            )
            for frame in report.get("frames") or []:
                for det in frame.get("detections") or []:
                    x1, y1, x2, y2 = det["box"]
                    writer.writerow(
                        [frame["frameIndex"], frame["image"], det["class"], f"{det['score']:.6f}",
                         f"{x1:.2f}", f"{y1:.2f}", f"{x2:.2f}", f"{y2:.2f}",
                         det["health"], f"{det['healthConfidence']:.6f}",
                         "true" if det["needsReview"] else "false", det.get("trackId") or ""]
                    )
        paths["csv"] = str(csv_path)
    return paths
