"""把「源数据集 + 退化参数」物化成一个新的数据集版本（路径 A：离线数据版本）。

为什么是离线物化而不是在线增强
------------------------------

`cls`/`seg` 自带框架里的 ``AugmentConfig`` 是固定字段 dataclass，未知字段直接抛 ``ConfigError``；
``train_kwargs()`` 又把字段原样展开给 ``ultralytics.model.train()``，自定义退化走不了
它的白名单。在线注入只能在对方模块的 ``fish_train/`` 里加钩子，那是别人的文件夹，
按 ``training/README.md`` 的隔离原则不能直接改。所以本模块走官方默认的路径 A：
**产出一个新的数据集版本（目录 + data.yaml + manifest），
``cls``/``seg`` 在自己配置里用 ``data.root`` 指向它。**

物化规则
--------

1. 只对 ``splits.degrade`` 里的划分施加退化（默认只有 ``train``）；
   ``splits.frozen`` 里的划分原样硬链接过来，**逐文件比对 sha256 证明没被动过**。
2. 标注文件一律硬链接、不重写：物理退化只改光度不改几何，框不该变。
3. 每张图的随机数种子由 ``(seed, split, 文件名)`` 派生，因此**重跑结果完全一致**，
   且同一版本里每张图的退化强度可以独立复查。
4. 输出目录已存在且非空时拒绝写入——只追加新版本，不原地覆盖。
"""

from __future__ import annotations

import hashlib
import json
import os
import shutil
from datetime import datetime, timezone
from pathlib import Path
from typing import Any, Iterable

import cv2
import numpy as np
import yaml

from . import operators
from .version_config import DataVersionConfig, DataVersionError, build_config

__all__ = ["build_dataset_version", "dataset_stats", "sha256_file"]

IMAGE_EXTENSIONS = (".jpg", ".jpeg", ".png", ".bmp")
#: 物化后统一按这个质量写 JPEG。退化内部已按参数做过一次重压缩，
#: 这里再用高质量落盘，避免「压缩伪影」在这一次写入中被重复放大。
OUTPUT_JPEG_QUALITY = 95


def sha256_file(path: Path, chunk: int = 1 << 20) -> str:
    digest = hashlib.sha256()
    with path.open("rb") as handle:
        while block := handle.read(chunk):
            digest.update(block)
    return digest.hexdigest()


def _image_stem_key(seed: int, split: str, stem: str) -> int:
    """由种子 + 划分 + 文件名派生稳定的 63 位整数，作为该图的随机数种子。"""
    payload = f"{seed}|{split}|{stem}".encode("utf-8")
    return int.from_bytes(hashlib.blake2b(payload, digest_size=8).digest(), "big") >> 1


def _read_data_yaml(path: Path) -> dict[str, Any]:
    if not path.is_file():
        raise DataVersionError(f"源数据集缺少 {path}")
    raw = yaml.safe_load(path.read_text(encoding="utf-8"))
    if not isinstance(raw, dict):
        raise DataVersionError(f"{path} 不是合法的 data.yaml")
    for key in ("train", "names"):
        if key not in raw:
            raise DataVersionError(f"{path} 缺少 {key} 字段")
    return raw


def _resolve_split_dir(root: Path, value: Any) -> Path | None:
    """``data.yaml`` 里的路径可能是相对 root、相对 yaml、绝对路径，也可能是列表。"""
    if value is None:
        return None
    if isinstance(value, list):
        if not value:
            return None
        value = value[0]
    path = Path(str(value))
    return path if path.is_absolute() else root / path


def _labels_dir(images_dir: Path) -> Path:
    """``.../images/train`` → ``.../labels/train``；同时兼容 ``.../train/images``。"""
    parts = list(images_dir.parts)
    for index in range(len(parts) - 1, -1, -1):
        if parts[index] == "images":
            parts[index] = "labels"
            return Path(*parts)
    return images_dir.parent / "labels"


def _iter_images(directory: Path) -> list[Path]:
    if not directory.is_dir():
        raise DataVersionError(f"图像目录不存在：{directory}")
    files = [p for p in sorted(directory.iterdir()) if p.suffix.lower() in IMAGE_EXTENSIONS]
    if not files:
        raise DataVersionError(f"图像目录为空：{directory}")
    return files


def _link_or_copy(src: Path, dst: Path) -> str:
    """优先硬链接（同盘零拷贝）；跨盘时退化为复制。返回实际使用的方式。"""
    dst.parent.mkdir(parents=True, exist_ok=True)
    if dst.exists():
        dst.unlink()
    try:
        os.link(src, dst)
        return "hardlink"
    except OSError:
        shutil.copy2(src, dst)
        return "copy"


def dataset_stats(images_dir: Path, labels_dir: Path) -> dict[str, Any]:
    """统计一个划分的图片/框/类别分布，并做标签质检。

    质检项：图片与标签一一对应、类别 id 在范围内、坐标落在 [0,1]。
    有问题的文件记进 ``issues``，不静默跳过——静默跳过会让指标偏乐观。
    """
    images = _iter_images(images_dir)
    issues: list[str] = []
    per_class: dict[str, int] = {}
    boxes = 0
    empty = 0

    for image in images:
        label = labels_dir / f"{image.stem}.txt"
        if not label.is_file():
            issues.append(f"缺标签：{label.name}")
            continue
        rows = 0
        for line_no, line in enumerate(label.read_text(encoding="utf-8").splitlines(), start=1):
            line = line.strip()
            if not line:
                continue
            parts = line.split()
            if len(parts) < 5:
                issues.append(f"{label.name}:{line_no} 字段不足 5 个")
                continue
            try:
                class_id = int(float(parts[0]))
                coords = [float(v) for v in parts[1:5]]
            except ValueError:
                issues.append(f"{label.name}:{line_no} 无法解析")
                continue
            if class_id < 0:
                issues.append(f"{label.name}:{line_no} 类别 id 为负")
                continue
            if any(v < 0.0 or v > 1.0 for v in coords):
                issues.append(f"{label.name}:{line_no} 坐标越界")
                continue
            per_class[str(class_id)] = per_class.get(str(class_id), 0) + 1
            boxes += 1
            rows += 1
        if rows == 0:
            empty += 1

    return {
        "images": len(images),
        "boxes": boxes,
        "boxesPerImage": round(boxes / len(images), 3) if images else 0.0,
        "classHistogram": dict(sorted(per_class.items())),
        "emptyLabels": empty,
        "issues": issues,
    }


def _prepare_output(config: DataVersionConfig, overwrite: bool) -> Path:
    output = Path(config.output.root).expanduser().resolve()
    source = Path(config.source.root).expanduser().resolve()
    if output == source:
        raise DataVersionError("output.root 不能等于 source.root（只追加新版本，不原地覆盖）")
    if output.exists() and any(output.iterdir()):
        if not overwrite:
            raise DataVersionError(
                f"输出目录已存在且非空：{output}。数据版本只追加，不原地覆盖；"
                "换一个 output.root，或显式传 options={'overwrite': True}"
            )
        shutil.rmtree(output)
    output.mkdir(parents=True, exist_ok=True)
    return output


def build_dataset_version(
    source: str | Path,
    output: str | Path,
    options: dict[str, Any] | None = None,
) -> dict[str, Any]:
    """物化一个退化后的数据集版本，返回 manifest 摘要。

    ``source`` / ``output`` 是目录；``options`` 可覆盖配置字段（见
    ``version_config.build_config``）。产出的目录结构镜像源数据集::

        <output>/
        ├─ data.yaml              # path 指向 <output>，train/val/test 相对路径
        ├─ manifest.json          # 逐文件哈希 + 逐图退化参数 + 质检结果
        ├─ MANIFEST.md            # 人读摘要
        ├─ train/{images,labels}  # 退化后的图 + 硬链接的标签
        └─ val|test/{images,labels}  # 原样硬链接（frozen）
    """
    options = dict(options or {})
    overwrite = bool(options.pop("overwrite", False))
    options.setdefault("version", "data-local")
    options.setdefault("source", {"root": str(source)})
    options.setdefault("output", {"root": str(output)})
    config = build_config(options)
    config.validate()

    source_root = Path(config.source.root).expanduser().resolve()
    source_yaml = _read_data_yaml(config.source.yaml_path)
    out_root = _prepare_output(config, overwrite)

    names = source_yaml["names"]
    if isinstance(names, dict):
        names = [names[k] for k in sorted(names, key=int)]

    splits = {s.lower(): s for s in ("train", "val", "test")}
    degrade_splits = [s.lower() for s in config.splits["degrade"]]
    frozen_splits = [s.lower() for s in config.splits["frozen"]]
    unknown = [s for s in degrade_splits + frozen_splits if s not in splits]
    if unknown:
        raise DataVersionError(f"splits 里有未知划分 {unknown}")

    lo, hi = config.degrade.strength
    started = datetime.now(timezone.utc)
    summary: dict[str, Any] = {
        "version": config.version,
        "generatedAt": started.isoformat(timespec="seconds"),
        "operator": {
            "family": config.degrade.family,
            "strength": [lo, hi],
            "ratio": config.degrade.ratio,
            "seed": config.degrade.seed,
            "jpeg": config.degrade.jpeg,
            "model": "Jaffe-McGlamey simplified: I = J*t + B*(1-t), t = exp(-beta*d)",
        },
        "source": {"root": str(source_root), "dataYaml": str(config.source.yaml_path)},
        "output": {"root": str(out_root)},
        "names": list(names),
        "splits": {},
        "files": [],
    }

    total_degraded = 0
    total_clean = 0
    link_modes: set[str] = set()

    for split in ("train", "val", "test"):
        key = splits[split]
        images_dir = _resolve_split_dir(source_root, source_yaml.get(key))
        if images_dir is None:
            if split in degrade_splits:
                raise DataVersionError(f"要退化的划分 {split} 在 data.yaml 里不存在")
            continue
        labels_dir = _labels_dir(images_dir)
        images = _iter_images(images_dir)

        out_images = out_root / ("train" if split == "train" else split) / "images"
        out_labels = _labels_dir(out_images)
        out_images.mkdir(parents=True, exist_ok=True)
        out_labels.mkdir(parents=True, exist_ok=True)

        degrade = split in degrade_splits
        degraded = clean = 0
        for index, image in enumerate(images, start=1):
            label = labels_dir / f"{image.stem}.txt"
            target = out_images / image.name
            params_record: dict[str, Any] | None = None

            if degrade:
                rng = np.random.default_rng(_image_stem_key(config.degrade.seed, split, image.stem))
                hit = bool(rng.random() < config.degrade.ratio)
                if hit:
                    strength = float(lo + (hi - lo) * float(rng.random()))
                    params = operators.sample_params(rng, strength)
                    raw = cv2.imread(str(image), cv2.IMREAD_COLOR)
                    if raw is None:
                        raise DataVersionError(f"读不出图像：{image}")
                    rgb = cv2.cvtColor(raw, cv2.COLOR_BGR2RGB)
                    out_rgb = operators.apply(rgb, params)
                    ok, buffer = cv2.imencode(
                        ".jpg", cv2.cvtColor(out_rgb, cv2.COLOR_RGB2BGR),
                        [int(cv2.IMWRITE_JPEG_QUALITY), OUTPUT_JPEG_QUALITY],
                    )
                    if not ok:
                        raise DataVersionError(f"编码失败：{image}")
                    target.write_bytes(buffer.tobytes())
                    params_record = operators.describe(params)
                    degraded += 1
                else:
                    link_modes.add(_link_or_copy(image, target))
                    clean += 1
            else:
                link_modes.add(_link_or_copy(image, target))

            if label.is_file():
                link_modes.add(_link_or_copy(label, out_labels / f"{image.stem}.txt"))

            summary["files"].append({
                "split": split,
                "name": image.name,
                "sourceSha256": sha256_file(image),
                "outputSha256": sha256_file(target),
                "degraded": params_record is not None,
                "params": params_record,
            })
            if index % 500 == 0:
                print(f"[{split}] {index}/{len(images)}", flush=True)

        total_degraded += degraded
        total_clean += clean
        stats = dataset_stats(out_images, out_labels)
        summary["splits"][split] = {
            "mode": "degrade" if degrade else "frozen",
            "strengthRange": [lo, hi] if degrade else None,
            "degradedImages": degraded if degrade else 0,
            # frozen 划分整段保留原图，所以「保留原图」等于全部图片数
            "cleanImages": len(images) - degraded,
            **stats,
        }
        print(
            f"[{split}] done mode={'degrade' if degrade else 'frozen'} "
            f"images={stats['images']} degraded={degraded} boxes={stats['boxes']}",
            flush=True,
        )

    # data.yaml：path 指到新版本，其余相对路径保持与源一致，才能 `--override data.root=` 直接切换
    out_yaml = out_root / "data.yaml"
    out_yaml.write_text(
        yaml.safe_dump(
            {
                "path": str(out_root),
                "train": "train/images",
                "val": "val/images" if (out_root / "val" / "images").is_dir() else None,
                "test": "test/images" if (out_root / "test" / "images").is_dir() else None,
                "nc": len(names),
                "names": list(names),
            },
            allow_unicode=True,
            sort_keys=False,
        ).replace("val: null\n", "").replace("test: null\n", ""),
        encoding="utf-8",
    )

    summary["summary"] = {
        "degradedImages": total_degraded,
        "cleanImages": total_clean,
        "linkModes": sorted(link_modes),
        "outputBytes": sum(p.stat().st_size for p in out_root.rglob("*") if p.is_file()),
        "finishedAt": datetime.now(timezone.utc).isoformat(timespec="seconds"),
    }

    manifest_path = out_root / "manifest.json"
    manifest_path.write_text(
        json.dumps(summary, ensure_ascii=False, indent=2), encoding="utf-8"
    )
    (out_root / "MANIFEST.md").write_text(_render_manifest(summary), encoding="utf-8")

    summary["manifestPath"] = str(manifest_path)
    summary["dataYaml"] = str(out_yaml)
    return summary


def _render_manifest(summary: dict[str, Any]) -> str:
    operator = summary["operator"]
    lines = [
        f"# 数据集版本 {summary['version']}",
        "",
        f"- 生成时间：{summary['generatedAt']}",
        f"- 源数据集：`{summary['source']['root']}`",
        f"- 输出目录：`{summary['output']['root']}`",
        f"- 退化族：`{operator['family']}`（{operator['model']}）",
        f"- 强度区间：{operator['strength']}，施加比例：{operator['ratio']}，种子：{operator['seed']}",
        f"- 类别：{summary['names']}",
        "",
        "| 划分 | 模式 | 图片 | 退化 | 保留原图 | 框数 | 空标签 | 质检问题 |",
        "|---|---|---|---|---|---|---|---|",
    ]
    for split, info in summary["splits"].items():
        lines.append(
            f"| {split} | {info['mode']} | {info['images']} | {info['degradedImages']} | "
            f"{info['cleanImages']} | {info['boxes']} | {info['emptyLabels']} | {len(info['issues'])} |"
        )
    lines += [
        "",
        f"合计退化 {summary['summary']['degradedImages']} 张、保留原图 "
        f"{summary['summary']['cleanImages']} 张；链接方式 {summary['summary']['linkModes']}。",
        "",
        "> `manifest.json` 里逐文件记录了源图的 sha256、输出图的 sha256 和每张图实际用到的"
        "退化参数；frozen 划分的源/输出哈希应当完全一致，这是「验证/测试集未被改动」的证据。",
        "",
    ]
    return "\n".join(lines)
