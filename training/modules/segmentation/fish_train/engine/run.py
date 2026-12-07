"""run 目录、结果表和哈希。

Ultralytics 自己会建 run 目录（``<project>/<name>``），这里只补两件事：
把配置和环境快照写进去、把 ``results.csv`` 转成一行一条的 ``metrics.jsonl``。
"""

from __future__ import annotations

import csv
import hashlib
import json
from pathlib import Path
from typing import Any, Mapping

import yaml


def sha256_file(path: str | Path) -> str:
    digest = hashlib.sha256()
    with Path(path).open("rb") as handle:
        for chunk in iter(lambda: handle.read(4 * 1024 * 1024), b""):
            digest.update(chunk)
    return digest.hexdigest()


def write_metadata(run_dir: str | Path, config: Mapping[str, Any], env: Mapping[str, Any]) -> None:
    target = Path(run_dir)
    target.mkdir(parents=True, exist_ok=True)
    (target / "config.yaml").write_text(
        yaml.safe_dump(dict(config), allow_unicode=True, sort_keys=False), encoding="utf-8"
    )
    (target / "env.json").write_text(
        json.dumps(dict(env), ensure_ascii=False, indent=2), encoding="utf-8"
    )


def parse_results_csv(path: str | Path) -> list[dict[str, Any]]:
    """``results.csv`` 的列名带前后空格，这里统一 strip 并把数字转 float。"""
    source = Path(path)
    if not source.is_file():
        raise FileNotFoundError(f"{source} 不存在，训练可能没跑完")
    records: list[dict[str, Any]] = []
    with source.open(encoding="utf-8", newline="") as handle:
        for row in csv.DictReader(handle):
            record: dict[str, Any] = {}
            for key, value in row.items():
                if key is None:
                    continue
                name = key.strip()
                text = "" if value is None else value.strip()
                if not text:
                    record[name] = None
                    continue
                try:
                    record[name] = float(text)
                except ValueError:
                    record[name] = text
            records.append(record)
    return records


def write_metrics_jsonl(run_dir: str | Path, records: list[dict[str, Any]]) -> Path:
    target = Path(run_dir) / "metrics.jsonl"
    with target.open("w", encoding="utf-8") as handle:
        for record in records:
            handle.write(json.dumps(record, ensure_ascii=False) + "\n")
    return target
