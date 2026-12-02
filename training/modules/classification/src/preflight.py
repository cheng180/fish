"""训练前自检：环境、数据划分、泄漏、配置四类检查，一次返回可判断的 JSON。

为什么要有它：Colab 上最贵的是「跑完 10 个 epoch 才发现数据划分是错的」。
本文件把能从本地验证的前置条件全部前置，输出 ``ok`` / ``errors`` / ``warnings``，
CLI 退出码在 ``errors`` 非空时为 1，方便在 notebook 里用断言卡住下一步。

只读、不训练、不写数据集；``torch`` / ``ultralytics`` 是惰性导入，
没有它们的机器也能跑数据侧检查。
"""

from __future__ import annotations

import platform
from pathlib import Path
from typing import Any, Mapping

import yaml

from .dataset import class_names, label_path_for, split_image_files
from .split_builder import (
    DEFAULT_GROUP_PATTERN,
    SPLITS,
    check_leakage,
    group_key,
)

#: RAS-MortDB 全库规模（v1.0.0 实测，v1.1.0 图像相同），用于发现划分漏数据。
EXPECTED_IMAGES = {"train": 2286, "val": 555, "test": 559}
EXPECTED_GROUPS = 52
EXPECTED_IMAGE_SIZE = (416, 416)
EXPECTED_CLASSES = ["live_fish", "dead_fish"]


def env_info() -> dict[str, Any]:
    """Python / torch / ultralytics 版本与 GPU 信息。"""
    info: dict[str, Any] = {"python": platform.python_version(), "platform": platform.platform()}
    try:
        import torch  # noqa: PLC0415

        info["torch"] = torch.__version__
        info["cudaAvailable"] = bool(torch.cuda.is_available())
        if info["cudaAvailable"]:
            properties = torch.cuda.get_device_properties(0)
            info["gpu"] = properties.name
            info["vramGb"] = round(properties.total_memory / 1e9, 1)
    except Exception as error:  # noqa: BLE001 - 自检不能因为装错包就崩
        info["torch"] = None
        info["torchError"] = f"{type(error).__name__}: {error}"
    try:
        import ultralytics  # noqa: PLC0415

        info["ultralytics"] = ultralytics.__version__
    except Exception as error:  # noqa: BLE001
        info["ultralytics"] = None
        info["ultralyticsError"] = f"{type(error).__name__}: {error}"
    return info


def _split_stats(data: Mapping[str, Any], split: str) -> dict[str, Any]:
    names = class_names(data)
    images = split_image_files(data, split)
    boxes = {name: 0 for name in names}
    empty = 0
    missing = 0
    sizes: set[tuple[int, int]] = set()
    from PIL import Image

    for image in images[:80]:
        with Image.open(image) as handle:
            sizes.add(handle.size)
    for image in images:
        label = label_path_for(image)
        if not label.is_file():
            missing += 1
            continue
        text = label.read_text(encoding="utf-8").strip()
        if not text:
            empty += 1
            continue
        for line in text.splitlines():
            parts = line.split()
            if not parts:
                continue
            index = int(parts[0])
            name = names[index] if index < len(names) else str(index)
            boxes[name] = boxes.get(name, 0) + 1
    return {
        "images": len(images),
        "boxesByClass": boxes,
        "emptyLabels": empty,
        "missingLabels": missing,
        "imageSizes": sorted([list(size) for size in sizes]),
    }


def _group_stats(data: Mapping[str, Any], pattern: str) -> dict[str, Any]:
    groups: dict[str, str] = {}
    for split in SPLITS:
        try:
            images = split_image_files(data, split)
        except (FileNotFoundError, KeyError):
            continue
        for image in images:
            try:
                groups.setdefault(group_key(image.name, pattern), split)
            except ValueError:
                pass
    keys = sorted(groups)
    return {"count": len(keys), "sample": keys[:5]}


def config_info(config_path: str | Path) -> dict[str, Any]:
    """读原始 YAML 取训练关键字段；不经过框架校验，训练时仍会再校验一次。"""
    source = Path(config_path)
    raw = yaml.safe_load(source.read_text(encoding="utf-8")) or {}
    return {
        "path": str(source),
        "runName": (raw.get("run") or {}).get("name"),
        "epochs": (raw.get("train") or {}).get("epochs"),
        "batch": (raw.get("train") or {}).get("batch"),
        "device": (raw.get("train") or {}).get("device"),
        "imgsz": (raw.get("model") or {}).get("imgsz"),
        "weights": (raw.get("model") or {}).get("weights"),
        "dataRoot": (raw.get("data") or {}).get("root"),
        "classes": (raw.get("data") or {}).get("classes"),
    }


def build_preflight(
    data_yaml: str | Path,
    *,
    config_path: str | Path | None = None,
    groups: Mapping[str, int] | None = None,
    pattern: str = DEFAULT_GROUP_PATTERN,
) -> dict[str, Any]:
    """返回 ``ok`` / ``checks`` / ``errors`` / ``warnings`` 的自检结果。"""
    from .dataset import read_data_yaml

    errors: list[str] = []
    warnings: list[str] = []
    checks: dict[str, Any] = {}

    checks["env"] = env_info()
    if checks["env"].get("torch") is None:
        errors.append("torch 不可用，训练无法启动")
    elif not checks["env"].get("cudaAvailable"):
        warnings.append("CUDA 不可用：只能跑 CPU smoke，不要用来出实验结论")
    if checks["env"].get("ultralytics") is None:
        errors.append("ultralytics 不可用，训练无法启动")

    data = read_data_yaml(data_yaml)
    names = class_names(data)
    checks["classes"] = names
    if names != EXPECTED_CLASSES:
        errors.append(f"类别顺序应为 {EXPECTED_CLASSES}，实际 {names}（顺序错会带歪所有指标）")

    checks["splits"] = {}
    for split in SPLITS:
        try:
            checks["splits"][split] = _split_stats(data, split)
        except (FileNotFoundError, KeyError) as error:
            errors.append(f"划分 {split} 读不到：{error}")
            continue
        expected = (groups or EXPECTED_IMAGES).get(split)
        actual = checks["splits"][split]["images"]
        if expected and actual != expected:
            warnings.append(f"{split} 图像数 {actual}，预期 {expected}（不是错误，但要确认来源）")
        for size in checks["splits"][split]["imageSizes"]:
            if tuple(size) != EXPECTED_IMAGE_SIZE:
                warnings.append(f"{split} 出现非 416×416 图像：{size}")
                break

    checks["groups"] = _group_stats(data, pattern)
    expected_groups = (groups or {}).get("total", EXPECTED_GROUPS)
    if checks["groups"]["count"] != expected_groups:
        warnings.append(
            f"组数 {checks['groups']['count']}，预期 {expected_groups}（组键正则或数据版本可能不对）"
        )

    checks["leakage"] = check_leakage(Path(data["path"]), pattern=pattern)
    if not checks["leakage"]["clean"]:
        errors.append("组键或源图键跨集合泄漏，禁止训练")

    if config_path is not None:
        config = config_info(config_path)
        checks["config"] = config
        if config.get("classes") and list(config["classes"]) != names:
            errors.append(f"配置里的类别 {config['classes']} 与 data.yaml 的 {names} 不一致")
        root = config.get("dataRoot")
        if root and not Path(str(root)).exists():
            errors.append(f"配置的 data.root 不存在：{root}")
        weights = config.get("weights")
        if weights and str(weights).endswith(".pt") and not Path(str(weights)).exists():
            warnings.append(f"配置的初始权重 {weights} 本地不存在，训练时会尝试下载")
        device = str(config.get("device") or "")
        if device.isdigit() and not checks["env"].get("cudaAvailable"):
            errors.append(f"配置 device={device} 但 CUDA 不可用")

    return {
        "ok": not errors,
        "errors": errors,
        "warnings": warnings,
        "checks": checks,
        "hint": "ok=true 且 warnings 已确认后再开始训练；训练日志与产物必须回填到 EXP-004 记录",
    }


def summarize(result: Mapping[str, Any]) -> str:
    """一行结论，方便 notebook 里直接看。"""
    if result.get("ok"):
        head = "PREFLIGHT OK"
    else:
        head = "PREFLIGHT FAILED"
    return (
        f"{head} | errors={len(result.get('errors') or [])} "
        f"warnings={len(result.get('warnings') or [])}"
    )
