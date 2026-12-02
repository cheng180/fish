"""读 YOLO 数据集：data.yaml、划分图像、真值标签、图像质量。

评估需要逐图真值（算类别级指标、阈值曲线、分层），而 Ultralytics 的 ``val()``
只给汇总指标，所以这里补一套最小读取层。约定与 Ultralytics 一致：

- ``data.yaml`` 的 ``path`` 是数据集根，``train/val/test`` 是相对路径（目录或目录列表）；
- 图像在 ``images/<split>/``、标签在 ``labels/<split>/``，同名不同后缀；
- 标签每行 ``class cx cy w h``，坐标按图像宽高归一化。

只依赖 PyYAML、Pillow、numpy，不 import torch / ultralytics，便于单测。
"""

from __future__ import annotations

from pathlib import Path
from typing import Any, Iterable, Mapping, Sequence

import yaml

from .stratify import image_quality

IMAGE_SUFFIXES = frozenset({".jpg", ".jpeg", ".png", ".bmp", ".webp"})


def read_data_yaml(path: str | Path) -> dict[str, Any]:
    """读 ``data.yaml`` 并解析数据集根目录。"""
    source = Path(path)
    if not source.is_file():
        raise FileNotFoundError(f"data.yaml 不存在：{source}")
    raw = yaml.safe_load(source.read_text(encoding="utf-8")) or {}
    if not isinstance(raw, Mapping):
        raise ValueError(f"{source}：data.yaml 需要 key: value 结构")
    root = Path(raw.get("path") or source.parent)
    if not root.is_absolute():
        root = (source.parent / root).resolve()
    names = raw.get("names")
    if isinstance(names, list):
        names = {index: name for index, name in enumerate(names)}
    return {"path": root, "names": dict(names or {}), "raw": dict(raw)}


def class_names(data: Mapping[str, Any]) -> list[str]:
    """按 id 顺序返回类别名，缺 id 直接报错，不猜。"""
    names = data.get("names") or {}
    if not names:
        raise ValueError("data.yaml 缺少 names 字段")
    keys = sorted(int(key) for key in names)
    if keys != list(range(len(keys))):
        raise ValueError(f"data.yaml 的 names 类别 id 不连续：{keys}")
    return [str(names[key]) for key in keys]


def split_entry(data: Mapping[str, Any], split: str) -> str | Sequence[str]:
    raw = data.get("raw") or {}
    if split not in raw:
        raise KeyError(f"data.yaml 没有划分 {split!r}，可用 {sorted(raw)}")
    return raw[split]


def _resolve(root: Path, entry: Any) -> list[Path]:
    if isinstance(entry, (list, tuple)):
        paths: list[Path] = []
        for item in entry:
            paths.extend(_resolve(root, item))
        return paths
    path = Path(str(entry))
    return [path if path.is_absolute() else root / path]


def split_image_files(data: Mapping[str, Any], split: str) -> list[Path]:
    """列出一个划分的图像文件（目录会展开，后缀白名单过滤）。"""
    root = Path(data["path"])
    files: list[Path] = []
    for candidate in _resolve(root, split_entry(data, split)):
        if candidate.is_dir():
            files.extend(
                sorted(
                    path
                    for path in candidate.rglob("*")
                    if path.is_file() and path.suffix.lower() in IMAGE_SUFFIXES
                )
            )
        elif candidate.is_file() and candidate.suffix.lower() in {".txt", ".yaml", ".yml"}:
            # Ultralytics 允许用 txt 列图片清单。
            for line in candidate.read_text(encoding="utf-8").splitlines():
                item = line.strip()
                if not item:
                    continue
                path = Path(item)
                files.append(path if path.is_absolute() else root / path)
        elif candidate.is_file() and candidate.suffix.lower() in IMAGE_SUFFIXES:
            files.append(candidate)
    if not files:
        raise FileNotFoundError(f"划分 {split!r} 下没有找到图像，检查 data.yaml 的 {split} 字段")
    return files


def label_path_for(image: Path) -> Path:
    """``images/val/x.jpg`` → ``labels/val/x.txt``，找不到 labels 目录时报错。"""
    parts = list(image.parts)
    for index in range(len(parts) - 1, -1, -1):
        if parts[index] == "images":
            parts[index] = "labels"
            return Path(*parts).with_suffix(".txt")
    raise ValueError(f"图像路径里没有 images 目录，无法定位标签：{image}")


def read_label_file(path: Path, num_classes: int) -> list[tuple[int, list[float]]]:
    """读一个 YOLO txt，返回 ``[(cls, [cx, cy, w, h]), ...]``（归一化）。"""
    if not path.is_file():
        return []
    rows: list[tuple[int, list[float]]] = []
    for lineno, line in enumerate(path.read_text(encoding="utf-8").splitlines(), 1):
        text = line.strip()
        if not text:
            continue
        parts = text.split()
        if len(parts) != 5:
            raise ValueError(f"{path}:{lineno} 需要 5 列（class cx cy w h），实际 {len(parts)} 列")
        cls = int(parts[0])
        if not 0 <= cls < num_classes:
            raise ValueError(f"{path}:{lineno} 类别 id {cls} 超出 [0, {num_classes - 1}]")
        values = [float(value) for value in parts[1:]]
        if not all(0.0 <= value <= 1.0 for value in values):
            raise ValueError(f"{path}:{lineno} 坐标未归一化：{values}")
        rows.append((cls, values))
    return rows


def normalized_to_pixel(
    values: Sequence[float], width: int, height: int
) -> list[float]:
    cx, cy, w, h = (float(value) for value in values)
    return [
        (cx - w / 2) * width,
        (cy - h / 2) * height,
        (cx + w / 2) * width,
        (cy + h / 2) * height,
    ]


def load_split_records(
    data_yaml: str | Path,
    split: str,
    *,
    num_classes: int | None = None,
    with_quality: bool = True,
) -> list[dict[str, Any]]:
    """读取一个划分的全部真值；``pred`` 留空，供采集阶段填充。"""
    data = read_data_yaml(data_yaml)
    names = class_names(data)
    if num_classes is not None and num_classes != len(names):
        raise ValueError(f"num_classes={num_classes} 与 data.yaml 的 {len(names)} 类不一致")
    from PIL import Image

    records: list[dict[str, Any]] = []
    for image in split_image_files(data, split):
        with Image.open(image) as handle:
            width, height = handle.size
        gts = [
            {"cls": cls, "box": normalized_to_pixel(values, width, height)}
            for cls, values in read_label_file(label_path_for(image), len(names))
        ]
        record: dict[str, Any] = {
            "image": str(image),
            "width": width,
            "height": height,
            "gt": gts,
            "pred": [],
        }
        if with_quality:
            record["quality"] = image_quality(image)
        records.append(record)
    return records


def dataset_summary(records: Iterable[Mapping[str, Any]], classes: Sequence[str]) -> dict[str, Any]:
    """按类别统计真值框数，报告里用来交代样本量。"""
    counts = {name: 0 for name in classes}
    empty = 0
    images = 0
    for record in records:
        images += 1
        boxes = record.get("gt") or []
        if not boxes:
            empty += 1
        for box in boxes:
            index = int(box["cls"])
            name = classes[index] if index < len(classes) else str(index)
            counts[name] = counts.get(name, 0) + 1
    return {"images": images, "boxesByClass": counts, "emptyLabels": empty}
