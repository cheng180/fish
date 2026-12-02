"""数据版本配置：一个 ``data-NNN-*.yaml`` 描述一次「从源数据集物化出新版本」的动作。

和训练配置分开：这里没有 ``model`` / ``train`` / ``augment`` 字段，
只有「源在哪、写到哪、对哪个划分施加什么强度的退化」。字段写错一律报错，
不允许静默忽略——静默忽略会让人以为退化开了、其实没开。
"""

from __future__ import annotations

from dataclasses import dataclass, field
from pathlib import Path
from typing import Any, Mapping, Sequence

import yaml

__all__ = [
    "DataVersionError",
    "SourceSpec",
    "OutputSpec",
    "DegradeSpec",
    "DataVersionConfig",
    "load_data_config",
]

#: 允许被施加退化的划分。val/test 固定不动是硬约束，写进来只是为了让报错更直白。
DEGRADABLE_SPLITS = frozenset({"train"})
ALL_SPLITS = ("train", "val", "test")


class DataVersionError(ValueError):
    """数据版本配置缺字段、类型不对或多出未知字段。"""


@dataclass
class SourceSpec:
    root: str
    yaml: str = "data.yaml"

    @property
    def yaml_path(self) -> Path:
        path = Path(self.yaml)
        return path if path.is_absolute() else Path(self.root) / path


@dataclass
class OutputSpec:
    root: str


@dataclass
class DegradeSpec:
    """退化参数。``strength`` 是闭区间 ``[lo, hi]``，逐图均匀采样。"""

    family: str = "underwater-physical"
    strength: tuple[float, float] = (0.35, 1.0)
    ratio: float = 1.0
    seed: int = 20261201
    jpeg: bool = True


@dataclass
class DataVersionConfig:
    version: str
    source: SourceSpec
    output: OutputSpec
    degrade: DegradeSpec = field(default_factory=DegradeSpec)
    splits: dict[str, list[str]] = field(
        default_factory=lambda: {"degrade": ["train"], "frozen": ["val", "test"]}
    )
    description: str = ""

    def to_dict(self) -> dict[str, Any]:
        """摊平成 dict；``dump_config`` 只要求对象有这个方法，因此控制程序能直接 dry-run。"""
        return {
            "version": self.version,
            "description": self.description,
            "source": {"root": self.source.root, "yaml": self.source.yaml},
            "output": {"root": self.output.root},
            "splits": {k: list(v) for k, v in self.splits.items()},
            "degrade": {
                "family": self.degrade.family,
                "strength": list(self.degrade.strength),
                "ratio": self.degrade.ratio,
                "seed": self.degrade.seed,
                "jpeg": self.degrade.jpeg,
            },
        }

    def validate(self) -> None:
        problems: list[str] = []
        if not self.version.strip():
            problems.append("version 不能为空")
        if not self.source.root.strip():
            problems.append("source.root 不能为空")
        if not self.output.root.strip():
            problems.append("output.root 不能为空")
        if Path(self.source.yaml_path) == Path(self.output.root).resolve():
            problems.append("output.root 不能等于 source.root（只追加新版本，不原地覆盖）")

        degrade = [s.lower() for s in self.splits.get("degrade", [])]
        frozen = [s.lower() for s in self.splits.get("frozen", [])]
        unknown = sorted(set(degrade + frozen) - set(ALL_SPLITS))
        if unknown:
            problems.append(f"splits 里有未知划分 {unknown}，只支持 {list(ALL_SPLITS)}")
        overlap = sorted(set(degrade) & set(frozen))
        if overlap:
            problems.append(f"划分 {overlap} 同时出现在 degrade 和 frozen 里")
        if not degrade:
            problems.append("splits.degrade 不能为空（否则这个版本和源数据集完全一样）")
        illegal = sorted(set(degrade) - DEGRADABLE_SPLITS)
        if illegal:
            problems.append(
                f"只允许对 {sorted(DEGRADABLE_SPLITS)} 施加退化，收到 {illegal}："
                "验证/测试集必须固定，否则对照实验不成立"
            )

        lo, hi = self.degrade.strength
        if not (0.0 <= lo <= hi <= 1.0):
            problems.append(f"degrade.strength 必须满足 0<=lo<=hi<=1，实际 {list(self.degrade.strength)}")
        if not (0.0 <= self.degrade.ratio <= 1.0):
            problems.append(f"degrade.ratio 必须在 [0,1]，实际 {self.degrade.ratio}")
        if self.degrade.ratio <= 0.0:
            problems.append("degrade.ratio=0 表示一张都不退化，请直接用源数据集")
        if self.degrade.family != "underwater-physical":
            problems.append(
                f"未知退化族 {self.degrade.family!r}，目前只实现 underwater-physical"
            )

        if problems:
            raise DataVersionError("；".join(problems))


_TOP_LEVEL = {"version", "description", "source", "output", "splits", "degrade"}


def _check_unknown(raw: Mapping[str, Any], allowed: set[str], where: str) -> None:
    unknown = sorted(set(raw) - allowed)
    if unknown:
        raise DataVersionError(f"{where}：未知字段 {unknown}，可用字段 {sorted(allowed)}")


def _as_float_pair(value: Any, where: str) -> tuple[float, float]:
    if isinstance(value, (int, float)):
        pair = (float(value), float(value))
    elif isinstance(value, Sequence) and len(value) == 2:
        pair = (float(value[0]), float(value[1]))
    else:
        raise DataVersionError(f"{where}：需要数字或 [lo, hi]，实际 {value!r}")
    return pair


def build_config(raw: Mapping[str, Any]) -> DataVersionConfig:
    if not isinstance(raw, Mapping):
        raise DataVersionError(f"配置必须是映射，实际 {type(raw).__name__}")
    _check_unknown(raw, _TOP_LEVEL, "config")

    for key in ("version", "source", "output"):
        if key not in raw:
            raise DataVersionError(f"config：缺少必填字段 {key}")

    source_raw = raw["source"]
    _check_unknown(source_raw, {"root", "yaml"}, "source")
    source = SourceSpec(root=str(source_raw["root"]), yaml=str(source_raw.get("yaml", "data.yaml")))

    output_raw = raw["output"]
    _check_unknown(output_raw, {"root"}, "output")
    output = OutputSpec(root=str(output_raw["root"]))

    degrade_raw = raw.get("degrade") or {}
    _check_unknown(
        degrade_raw,
        {"family", "strength", "ratio", "seed", "jpeg"},
        "degrade",
    )
    degrade = DegradeSpec(
        family=str(degrade_raw.get("family", "underwater-physical")),
        strength=_as_float_pair(degrade_raw.get("strength", (0.35, 1.0)), "degrade.strength"),
        ratio=float(degrade_raw.get("ratio", 1.0)),
        seed=int(degrade_raw.get("seed", 20261201)),
        jpeg=bool(degrade_raw.get("jpeg", True)),
    )

    splits_raw = raw.get("splits") or {"degrade": ["train"], "frozen": ["val", "test"]}
    _check_unknown(splits_raw, {"degrade", "frozen"}, "splits")
    splits = {
        "degrade": [str(s) for s in splits_raw.get("degrade", ["train"])],
        "frozen": [str(s) for s in splits_raw.get("frozen", ["val", "test"])],
    }

    config = DataVersionConfig(
        version=str(raw["version"]),
        source=source,
        output=output,
        degrade=degrade,
        splits=splits,
        description=str(raw.get("description", "")),
    )
    config.validate()
    return config


def apply_overrides(config: DataVersionConfig, overrides: Mapping[str, Any] | None) -> DataVersionConfig:
    """按点号路径覆盖字段，例如 ``--override degrade.strength=0.6,1.0``。

    走「摊平 → 改 → 重建」而不是原地改 dataclass，和框架配置的做法保持一致：
    覆盖后的值同样要过一遍校验。
    """
    if not overrides:
        return config

    data = config.to_dict()
    for path, raw in overrides.items():
        parts = str(path).split(".")
        node: Any = data
        for part in parts[:-1]:
            if not isinstance(node, dict) or part not in node:
                raise DataVersionError(f"未知配置路径 {path}")
            node = node[part]
        leaf = parts[-1]
        if not isinstance(node, dict) or leaf not in node:
            raise DataVersionError(f"未知配置路径 {path}，可用字段 {sorted(node) if isinstance(node, dict) else []}")
        node[leaf] = _coerce_like(node[leaf], str(raw), path)

    return build_config(data)


def _coerce_like(existing: Any, raw: str, where: str) -> Any:
    if isinstance(existing, bool):
        value = raw.strip().lower()
        if value in {"true", "1", "yes", "y", "on"}:
            return True
        if value in {"false", "0", "no", "n", "off"}:
            return False
        raise DataVersionError(f"{where}：需要 true/false，实际 {raw!r}")
    if isinstance(existing, int):
        try:
            return int(raw)
        except ValueError:
            raise DataVersionError(f"{where}：需要整数，实际 {raw!r}") from None
    if isinstance(existing, float):
        try:
            return float(raw)
        except ValueError:
            raise DataVersionError(f"{where}：需要数字，实际 {raw!r}") from None
    if isinstance(existing, list):
        items = [item.strip() for item in raw.split(",")]
        return [float(item) if item.replace(".", "", 1).isdigit() else item for item in items]
    return raw


def load_data_config(
    path: str | Path,
    overrides: Mapping[str, Any] | None = None,
) -> DataVersionConfig:
    """读 YAML 并校验；未知字段、越界取值直接抛 ``DataVersionError``。"""
    path = Path(path)
    if not path.is_file():
        raise DataVersionError(f"配置文件不存在：{path}")
    raw = yaml.safe_load(path.read_text(encoding="utf-8"))
    if raw is None:
        raise DataVersionError(f"{path}：配置为空")
    return apply_overrides(build_config(raw), overrides)
