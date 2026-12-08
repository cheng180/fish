"""生成退化的 test 集（用于跨域评估）：同一批 286 张 test 图，按两档水下退化各生成一份。

T2 = strength 0.60（与 E1 的训练增强同强度）
T3 = strength 1.00（训练**没见过**的更强退化，避开「train/test 同参数」的乐观偏差）

标签（多边形）原样复制 —— 光度变换不改几何。
"""
from __future__ import annotations

import argparse
import json
import shutil
import sys
from pathlib import Path

import cv2
import numpy as np
import yaml

sys.path.insert(0, str(Path(__file__).resolve().parent))
from uw_operators import apply as uw_apply, sample_params  # noqa: E402

FONT_STD = None


def build(src_test: Path, src_label: Path, out: Path, strength: float, seed: int) -> dict:
    (out / "images").mkdir(parents=True, exist_ok=True)
    (out / "labels").mkdir(parents=True, exist_ok=True)
    imgs = sorted(p for p in src_test.glob("*.jpg"))
    std_b, std_a = [], []
    for i, p in enumerate(imgs):
        img = cv2.imdecode(np.fromfile(str(p), dtype=np.uint8), cv2.IMREAD_COLOR)
        rgb = cv2.cvtColor(img, cv2.COLOR_BGR2RGB)
        rng = np.random.default_rng([seed, i, int(strength * 100)])
        params = sample_params(rng, strength)
        o = uw_apply(rgb, params)
        bgr = cv2.cvtColor(o, cv2.COLOR_RGB2BGR)
        ok, buf = cv2.imencode(".jpg", bgr, [cv2.IMWRITE_JPEG_QUALITY, 95])
        if not ok:
            continue
        (out / "images" / p.name).write_bytes(buf.tobytes())
        lp = src_label / (p.stem + ".txt")
        if lp.exists():
            shutil.copy2(lp, out / "labels" / lp.name)
        std_b.append(rgb.reshape(-1, 3).std(0))
        std_a.append(o.reshape(-1, 3).std(0))
    mb, ma = np.array(std_b).mean(0), np.array(std_a).mean(0)
    man = {
        "source_test": str(src_test).replace("\\", "/"),
        "strength": strength, "seed": seed, "n": len(std_b),
        "rgb_std_before": [round(float(v), 1) for v in mb],
        "rgb_std_after": [round(float(v), 1) for v in ma],
        "note": "仅光度退化，几何不变，多边形标签原样复制",
    }
    (out / "manifest.json").write_text(json.dumps(man, ensure_ascii=False, indent=2), encoding="utf-8")
    return man


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("--src", default=r"D:/fish_data/fish1/split-grouped")
    ap.add_argument("--out", default=r"D:/fish_data/uw-aug")
    ap.add_argument("--seed", type=int, default=20261208)
    args = ap.parse_args()
    src = Path(args.src)
    test_img, test_lbl = src / "images" / "test", src / "labels" / "test"
    for tag, st in (("uw06", 0.60), ("uw10", 1.00)):
        out = Path(args.out) / f"fish1-test-{tag}"
        if out.exists():
            shutil.rmtree(out)
        m = build(test_img, test_lbl, out, st, args.seed)
        # 复制 data.yaml 并把路径指过去（ultralytics val 需 yaml；这里 train 也指 test，只用于 val）
        dy = yaml.safe_load((src / "data.yaml").read_text(encoding="utf-8"))
        dy["path"] = str(out).replace("\\", "/")
        dy["train"] = "images"
        dy["val"] = "images"
        dy["test"] = "images"
        (out / "data.yaml").write_text(yaml.safe_dump(dy, allow_unicode=True, sort_keys=False), encoding="utf-8")
        print(f"[{tag}] strength={st} n={m['n']} std {m['rgb_std_before']} → {m['rgb_std_after']}")


if __name__ == "__main__":
    main()
