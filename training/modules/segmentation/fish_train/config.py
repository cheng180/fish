"""训练配置：加载、字段校验和快照输出。

一份配置对应一次实验，只允许一个主要字段与基线不同。所有未知字段、类型错误
和越界取值都直接报错——写错 ``optimizer: rmsprop`` 不该静默跑完十个 epoch。
"""

from __future__ import annotations

import dataclasses
import types
import typing
from dataclasses import dataclass, field
from pathlib import Path
from typing import Any, Mapping

import yaml

TASKS = frozenset({"detect", "segment"})
OPTIMIZERS = frozenset({"SGD", "Adam", "AdamW", "NAdam", "RAdam", "auto"})
SPLITS = frozenset({"train", "val", "test"})

# 换任务但不换模型时用的默认结构文件，避免 task=segment 配 detect 权重这种自相矛盾。
DEFAULT_WEIGHTS = {
    "detect": "yolo26n.yaml",
    "segment": "yolo26n-seg.yaml",
}


class ConfigError(ValueError):
    """配置缺字段、类型不对或多出未知字段。"""


@dataclass
class RunConfig:
    name: str
    output_dir: str = "runs"
    seed: int = 0


@dataclass
class ModelConfig:
    """``weights`` 可以是官方权重（``yolo26n-seg.pt``）或结构文件（``yolo26n-seg.yaml``）。"""

    weights: str
    imgsz: int = 416


@dataclass
class DataConfig:
    root: str
    yaml: str = "data.yaml"
    classes: list[str] = field(
        default_factory=lambda: [
            "heiyu",
            "jiyu",
            "lianyu",
            "luofeiyu",
            "luyu",
            "nianyu",
            "qingdaofu",
            "xiahuyu",
            "yongyu",
            "ziyu",
        ]
    )

    @property
    def yaml_path(self) -> Path:
        path = Path(self.yaml)
        return path if path.is_absolute() else Path(self.root) / path


@dataclass
class TrainConfig:
    epochs: int = 10
    batch: int = 4
    lr0: float = 0.01
    optimizer: str = "SGD"
    cos_lr: bool = True
    warmup_epochs: float = 1.0
    weight_decay: float = 5e-4
    amp: bool = True
    workers: int = 8
    device: str = "0"
    patience: int = 0
    cache: bool = False
    close_mosaic: int = 0
    deterministic: bool = True


@dataclass
class EvalConfig:
    conf: float = 0.001
    iou: float = 0.6
    split: str = "val"
    #: 测试时增强（TTA）：开启后同一张图会做翻转/缩放推理再融合，评估慢 2–3 倍。
    tta: bool = False


@dataclass
class AugmentConfig:
    """训练增强开关，字段名与 Ultralytics 的 train 参数同名，整体透传给 ``model.train``。"""

    hsv_h: float = 0.015
    hsv_s: float = 0.7
    hsv_v: float = 0.4
    degrees: float = 0.0
    translate: float = 0.1
    scale: float = 0.5
    shear: float = 0.0
    perspective: float = 0.0
    flipud: float = 0.0
    fliplr: float = 0.5
    bgr: float = 0.0
    mosaic: float = 0.0
    mixup: float = 0.0
    copy_paste: float = 0.0
    copy_paste_mode: str = "flip"
    auto_augment: str | None = None
    erasing: float = 0.4
    crop_fraction: float = 1.0
    multi_scale: float = 0.0


#: 增强字段的合法区间；``bgr`` 用 0/1 表示布尔，方便与 Ultralytics 的浮点参数统一校验。
AUGMENT_BOUNDS: dict[str, tuple[float, float]] = {
    "hsv_h": (0.0, 1.0),
    "hsv_s": (0.0, 1.0),
    "hsv_v": (0.0, 1.0),
    "degrees": (0.0, 180.0),
    "translate": (0.0, 1.0),
    "scale": (0.0, 1.0),
    "shear": (0.0, 180.0),
    "perspective": (0.0, 0.001),
    "flipud": (0.0, 1.0),
    "fliplr": (0.0, 1.0),
    "bgr": (0.0, 1.0),
    "mosaic": (0.0, 1.0),
    "mixup": (0.0, 1.0),
    "copy_paste": (0.0, 1.0),
    "erasing": (0.0, 0.9),
    "crop_fraction": (0.1, 1.0),
    "multi_scale": (0.0, 1.0),
}

#: ``auto_augment`` 的合法取值；``None`` 表示关闭 RandAugment 一类的自动增强。
AUTO_AUGMENTS = frozenset({"randaugment", "autoaugment", "augmix"})
#: ``copy_paste_mode`` 的合法取值。
COPY_PASTE_MODES = frozenset({"flip", "mixup"})


@dataclass
class Config:
    run: RunConfig
    task: str
    model: ModelConfig
    data: DataConfig
    train: TrainConfig = field(default_factory=TrainConfig)
    eval: EvalConfig = field(default_factory=EvalConfig)
    augment: AugmentConfig = field(default_factory=AugmentConfig)

    def validate(self) -> None:
        problems: list[str] = []
        if not self.run.name.strip():
            problems.append("run.name 不能为空")
        if self.task not in TASKS:
            problems.append(f"task 只能是 {sorted(TASKS)}")
        weights = self.model.weights
        if not weights.endswith((".pt", ".yaml", ".yml")):
            problems.append("model.weights 必须是 .pt 或 .yaml")
        if self.task == "segment" and "seg" not in Path(weights).name:
            problems.append(
                "task=segment 时 model.weights 必须指向 -seg 权重或结构文件，"
                f"当前是 {weights!r}"
            )
        if self.task == "detect" and "seg" in Path(weights).name:
            problems.append(
                "task=detect 配了分割权重，YOLO 允许但会浪费掩码头；改用 -seg 训练请把 task 写成 segment"
            )
        if self.model.imgsz <= 0 or self.model.imgsz % 32:
            problems.append("model.imgsz 必须是 32 的正整数倍")
        if self.train.epochs <= 0:
            problems.append("train.epochs 必须大于 0")
        if self.train.batch == 0 or self.train.batch < -1:
            problems.append("train.batch 必须是正整数或 -1（自动）")
        if self.train.lr0 <= 0:
            problems.append("train.lr0 必须为正数")
        if self.train.optimizer not in OPTIMIZERS:
            problems.append(f"train.optimizer 只能是 {sorted(OPTIMIZERS)}")
        if self.train.weight_decay < 0:
            problems.append("train.weight_decay 不能为负")
        if self.train.warmup_epochs < 0:
            problems.append("train.warmup_epochs 不能为负")
        if self.train.workers < 0:
            problems.append("train.workers 不能为负")
        if self.train.patience < 0:
            problems.append("train.patience 不能为负")
        if not 0 <= self.train.close_mosaic <= self.train.epochs:
            problems.append("train.close_mosaic 必须落在 [0, train.epochs] 内")
        if self.eval.split not in SPLITS:
            problems.append(f"eval.split 只能是 {sorted(SPLITS)}")
        if not 0 <= self.eval.conf < 1:
            problems.append("eval.conf 必须在 [0, 1) 内")
        if not 0 < self.eval.iou <= 1:
            problems.append("eval.iou 必须在 (0, 1] 内")
        if not self.data.classes:
            problems.append("data.classes 至少要有一个类别")
        if len(set(self.data.classes)) != len(self.data.classes):
            problems.append("data.classes 有重复类别")
        for name, (low, high) in AUGMENT_BOUNDS.items():
            value = getattr(self.augment, name)
            if isinstance(value, bool) or not isinstance(value, (int, float)):
                problems.append(f"augment.{name} 必须是数字，当前是 {value!r}")
            elif not low <= value <= high:
                problems.append(f"augment.{name} 必须在 [{low}, {high}] 内，当前是 {value}")
        if self.augment.auto_augment is not None and self.augment.auto_augment not in AUTO_AUGMENTS:
            problems.append(
                f"augment.auto_augment 只能是 None 或 {sorted(AUTO_AUGMENTS)}，"
                f"当前是 {self.augment.auto_augment!r}"
            )
        if self.augment.copy_paste_mode not in COPY_PASTE_MODES:
            problems.append(
                f"augment.copy_paste_mode 只能是 {sorted(COPY_PASTE_MODES)}，"
                f"当前是 {self.augment.copy_paste_mode!r}"
            )
        if not isinstance(self.eval.tta, bool):
            problems.append(f"eval.tta 必须是布尔值，当前是 {self.eval.tta!r}")
        if problems:
            raise ConfigError("配置校验失败：\n- " + "\n- ".join(problems))

    def to_dict(self) -> dict[str, Any]:
        return dataclasses.asdict(self)


def _build(cls: type, data: Any, where: str) -> Any:
    if not isinstance(data, Mapping):
        raise ConfigError(f"{where}：需要 key: value 结构，实际是 {type(data).__name__}")
    fields = {f.name: f for f in dataclasses.fields(cls)}
    unknown = sorted(set(data) - set(fields))
    if unknown:
        raise ConfigError(f"{where}：未知字段 {unknown}，可用字段 {sorted(fields)}")
    hints = typing.get_type_hints(cls)
    kwargs: dict[str, Any] = {}
    for name, item in fields.items():
        if name in data:
            kwargs[name] = _coerce(data[name], hints[name], f"{where}.{name}")
        elif item.default is dataclasses.MISSING and item.default_factory is dataclasses.MISSING:
            raise ConfigError(f"{where}：缺少必填字段 {name}")
    return cls(**kwargs)


def _coerce(value: Any, tp: Any, where: str) -> Any:
    origin = typing.get_origin(tp)
    if origin is types.UnionType or origin is typing.Union:
        args = typing.get_args(tp)
        inner = [a for a in args if a is not type(None)]
        if value is None:
            if len(inner) == len(args):
                raise ConfigError(f"{where}：不能为 null")
            return None
        if len(inner) != 1:
            raise ConfigError(f"{where}：不支持的联合类型 {tp}")
        return _coerce(value, inner[0], where)
    if origin is list:
        item_types = typing.get_args(tp)
        item_tp = item_types[0] if item_types else Any
        if not isinstance(value, list):
            raise ConfigError(f"{where}：需要列表，实际是 {type(value).__name__}")
        return [_coerce(item, item_tp, f"{where}[{i}]") for i, item in enumerate(value)]
    if tp is bool:
        if not isinstance(value, bool):
            raise ConfigError(f"{where}：需要 true/false，实际是 {value!r}")
        return value
    if tp is int:
        if isinstance(value, bool) or not isinstance(value, int):
            raise ConfigError(f"{where}：需要整数，实际是 {value!r}")
        return value
    if tp is float:
        if isinstance(value, bool) or not isinstance(value, (int, float)):
            raise ConfigError(f"{where}：需要数字，实际是 {value!r}")
        return float(value)
    if tp is str:
        if not isinstance(value, str):
            raise ConfigError(f"{where}：需要字符串，实际是 {value!r}")
        return value
    if dataclasses.is_dataclass(tp):
        return _build(tp, value, where)
    raise ConfigError(f"{where}：不支持的字段类型 {tp}")


def load_config(path: str | Path, overrides: Mapping[str, str] | None = None) -> Config:
    """读 yaml，再按 ``{"train.epochs": "5"}`` 形式覆盖，最后统一校验。"""
    source = Path(path)
    if not source.is_file():
        raise ConfigError(f"配置文件不存在：{source}")
    raw = yaml.safe_load(source.read_text(encoding="utf-8"))
    if raw is None:
        raise ConfigError(f"{source}：配置为空")
    config = _build(Config, raw, "config")
    config.validate()
    if overrides:
        config = apply_overrides(config, overrides)
    return config


def _coerce_like(existing: Any, raw: str, where: str) -> Any:
    """按字段当前类型解释命令行字符串，避免把 int 悄悄写成 str。"""
    if isinstance(existing, bool):
        value = raw.strip().lower()
        if value in {"true", "1", "yes", "y", "on"}:
            return True
        if value in {"false", "0", "no", "n", "off"}:
            return False
        raise ConfigError(f"{where}：需要 true/false，实际 {raw!r}")
    if isinstance(existing, int):
        try:
            return int(raw)
        except ValueError:
            raise ConfigError(f"{where}：需要整数，实际 {raw!r}") from None
    if isinstance(existing, float):
        try:
            return float(raw)
        except ValueError:
            raise ConfigError(f"{where}：需要数字，实际 {raw!r}") from None
    if isinstance(existing, list):
        items = [item.strip() for item in raw.split(",")]
        return [item for item in items if item]
    return raw


def apply_overrides(config: Config, overrides: Mapping[str, Any]) -> Config:
    """按点号路径覆盖字段，例如 ``train.epochs``、``model.imgsz``。

    改了 ``task`` 却没指定 ``model.weights`` 时，自动换成该任务的结构文件，
    省掉「task=segment 配了 detect 权重」这种一改就报错的来回。
    """
    data = config.to_dict()
    for path, raw in overrides.items():
        parts = str(path).split(".")
        node: Any = data
        for part in parts[:-1]:
            if not isinstance(node, dict) or part not in node:
                raise ConfigError(f"未知配置路径 {path}")
            node = node[part]
        leaf = parts[-1]
        if not isinstance(node, dict) or leaf not in node:
            available = sorted(node) if isinstance(node, dict) else []
            raise ConfigError(f"未知配置路径 {path}，可用字段 {available}")
        node[leaf] = _coerce_like(node[leaf], str(raw), path)

    if "task" in overrides and "model.weights" not in overrides:
        data["model"]["weights"] = DEFAULT_WEIGHTS.get(data["task"], data["model"]["weights"])

    updated = _build(Config, data, "config")
    updated.validate()
    return updated


def dump_config(config: Config) -> str:
    return yaml.safe_dump(
        config.to_dict(), allow_unicode=True, sort_keys=False, default_flow_style=False
    )


def train_kwargs(config: Config) -> dict[str, Any]:
    """把配置翻译成 ``ultralytics.YOLO.train`` 的关键字参数。

    ``project`` 传绝对路径：相对路径会被 Ultralytics 再拼一层任务名，
    产物落到 ``runs/segment/runs/<name>`` 这种位置，和 run 目录规范对不上。
    """
    return {
        "data": str(config.data.yaml_path),
        "epochs": config.train.epochs,
        "imgsz": config.model.imgsz,
        "batch": config.train.batch,
        "lr0": config.train.lr0,
        "optimizer": config.train.optimizer,
        "cos_lr": config.train.cos_lr,
        "warmup_epochs": config.train.warmup_epochs,
        "weight_decay": config.train.weight_decay,
        "amp": config.train.amp,
        "workers": config.train.workers,
        "device": config.train.device,
        "patience": config.train.patience,
        "cache": config.train.cache,
        "close_mosaic": config.train.close_mosaic,
        "deterministic": config.train.deterministic,
        "seed": config.run.seed,
        "project": str(Path(config.run.output_dir).resolve()),
        "name": config.run.name,
        "exist_ok": False,
        "verbose": True,
        "plots": True,
        **dataclasses.asdict(config.augment),
    }
