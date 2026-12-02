"""训练入口：把配置翻译成 Ultralytics 的 train 调用，并补齐 run 目录里的证据。"""

from __future__ import annotations

import json
from pathlib import Path
from typing import Any

from ..config import Config, dump_config, train_kwargs
from ..envinfo import collect_env
from .run import parse_results_csv, sha256_file, write_metadata, write_metrics_jsonl


def train(config: Config) -> dict[str, Any]:
    from ultralytics import YOLO

    env = collect_env()
    model = YOLO(config.model.weights)
    model.train(**train_kwargs(config))

    trainer = model.trainer
    run_dir = Path(trainer.save_dir)
    write_metadata(run_dir, config.to_dict(), env)

    records = parse_results_csv(run_dir / "results.csv")
    write_metrics_jsonl(run_dir, records)

    weights = {}
    for name in ("best.pt", "last.pt"):
        path = run_dir / "weights" / name
        if path.is_file():
            weights[name] = {"path": str(path), "sha256": sha256_file(path)}

    best = weights.get("best.pt", {})
    summary = {
        "run": str(run_dir),
        "task": config.task,
        "datasetVersion": config.data.root,
        "epochs": config.train.epochs,
        "imgsz": config.model.imgsz,
        "seed": config.run.seed,
        "gitCommit": env.get("gitCommit"),
        "weights": weights,
        "bestWeights": best.get("path"),
        "bestWeightsSha256": best.get("sha256"),
        "finalEpoch": records[-1] if records else None,
    }
    (run_dir / "summary.json").write_text(
        json.dumps(summary, ensure_ascii=False, indent=2), encoding="utf-8"
    )
    return summary
