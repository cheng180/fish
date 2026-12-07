"""训练引擎：run 目录、训练、评估、导出。"""

from __future__ import annotations

from .evaluate import EVAL_SCHEMA_VERSION, evaluate, format_summary, normalize_metrics
from .export import export_onnx
from .run import (
    parse_results_csv,
    sha256_file,
    write_metadata,
    write_metrics_jsonl,
)
from .train import train

__all__ = [
    "EVAL_SCHEMA_VERSION",
    "evaluate",
    "export_onnx",
    "format_summary",
    "normalize_metrics",
    "parse_results_csv",
    "sha256_file",
    "train",
    "write_metadata",
    "write_metrics_jsonl",
]
