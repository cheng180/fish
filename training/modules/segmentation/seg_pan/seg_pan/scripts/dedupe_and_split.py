"""Fish1 去重量化 + 建「防重复泄漏」划分。

背景：`D:/fish_data/fish1/train`（2857 图 / 3164 实例 / 12 类 / 全 640×640 / 多边形标注）。
抽检发现**同一张原图被重复收录**（黑的 3 对目视确认是同一张照片，连水印都相同），
来源是网络爬图而非养殖现场/视频抽帧。

本脚本：
1. dHash(64bit) + pHash(64bit) 双哈希，汉明距离聚类去重 ⇒ 重复组数、涉及图数
2. **量化随机切分的泄漏**：按 lhy 的 8:1:1 随机切 200 次，统计「重复组跨 train↔test」的期望图数
3. 建 `split-grouped`：重复组整体归入同一划分 + 类分层 8:1:1；
   **砍掉 lhy 已弃用的 caoyu(3) / xunyu(18)**，保留 10 类并重映射到 0..9
4. det 版本：多边形 → 包围盒（`split-grouped-det/`），供 model-service（只支持 detect）使用
"""
from __future__ import annotations

import json
import random
import shutil
from collections import Counter, defaultdict
from pathlib import Path

import cv2
import numpy as np

SRC = Path(r"D:/fish_data/fish1/train")
OUT = Path(r"D:/fish_data/fish1/split-grouped")
OUT_DET = Path(r"D:/fish_data/fish1/split-grouped-det")
NAMES = ['caoyu', 'heiyu', 'jiyu', 'lianyu', 'luofeiyu', 'luyu',
         'nianyu', 'qingdaofu', 'xiahuyu', 'xunyu', 'yongyu', 'ziyu']
KEEP = ['heiyu', 'jiyu', 'lianyu', 'luofeiyu', 'luyu',
        'nianyu', 'qingdaofu', 'xiahuyu', 'yongyu', 'ziyu']   # 10 类，与 lhy 一致
NAMES_ZH = {'heiyu': '黑鱼', 'jiyu': '鲫鱼', 'lianyu': '鲢鱼', 'luofeiyu': '罗非鱼',
            'luyu': '鲈鱼', 'nianyu': '鲶鱼', 'qingdaofu': '清道夫',
            'xiahuyu': '虾虎鱼', 'yongyu': '鳙鱼', 'ziyu': '鲻鱼'}


def dhash(p: Path) -> np.ndarray:
    a = cv2.imread(str(p), cv2.IMREAD_GRAYSCALE)
    a = cv2.resize(a, (9, 8), interpolation=cv2.INTER_AREA)
    return (a[:, 1:] > a[:, :-1]).flatten()


def phash(p: Path) -> np.ndarray:
    a = cv2.imread(str(p), cv2.IMREAD_GRAYSCALE)
    a = cv2.resize(a, (32, 32), interpolation=cv2.INTER_AREA).astype(np.float32)
    d = cv2.dct(a)[:8, :8].flatten()
    med = np.median(d[1:])
    return d > med


def hamming_matrix(H: np.ndarray) -> np.ndarray:
    """H: (n,64) bool → (n,n) 汉明距离。"""
    Hi = H.astype(np.uint8)
    # popcount via lookup
    pc = np.array([bin(i).count("1") for i in range(65)], dtype=np.uint8)
    x = Hi @ Hi.T  # 共同为 1 的个数
    ones = Hi.sum(1).astype(np.int16)
    dist = ones[:, None] + ones[None, :] - 2 * x.astype(np.int16)
    return dist


class DSU:
    def __init__(self, n: int):
        self.p = list(range(n))

    def find(self, x: int) -> int:
        while self.p[x] != x:
            self.p[x] = self.p[self.p[x]]
            x = self.p[x]
        return x

    def union(self, a: int, b: int) -> None:
        ra, rb = self.find(a), self.find(b)
        if ra != rb:
            self.p[rb] = ra


def main() -> None:
    imgs = sorted(SRC.joinpath("images").glob("*.jpg"))
    print(f"源图 {len(imgs)}")
    cls_of = {p.name: p.stem.split("_")[0] for p in imgs}

    DH = np.array([dhash(p) for p in imgs])
    PH = np.array([phash(p) for p in imgs])
    dD = hamming_matrix(DH)
    dP = hamming_matrix(PH)
    # 双哈希联合判据：dHash<=2 且 pHash<=6 ⇒ 视为同源
    cand = (dD <= 2) & (dP <= 6)
    np.fill_diagonal(cand, False)
    print(f"候选同源对（dHash≤2 且 pHash≤6）: {int(cand.sum()) // 2}")

    dsu = DSU(len(imgs))
    for i, j in np.argwhere(np.triu(cand, 1)):
        if dsu.find(i) != dsu.find(j):
            dsu.union(int(i), int(j))

    groups: dict[int, list[int]] = defaultdict(list)
    for i in range(len(imgs)):
        groups[dsu.find(i)].append(i)
    dup_groups = {k: v for k, v in groups.items() if len(v) > 1}
    n_extra = sum(len(v) - 1 for v in dup_groups.values())
    print(f"重复组 {len(dup_groups)} 个，涉及图 {sum(len(v) for v in dup_groups.values())} 张，"
          f"多余副本 {n_extra}（{n_extra / len(imgs):.1%}）")

    # 重复组是否跨类（若跨类 ⇒ 标注冲突）
    cross_cls = 0
    for v in dup_groups.values():
        if len({cls_of[imgs[i].name] for i in v}) > 1:
            cross_cls += 1
    print(f"其中跨类重复组: {cross_cls}")

    # ---- 量化随机切分泄漏 ----
    rng = random.Random(0)
    sim_cross_test, sim_cross_val = [], []
    idx_by_group = list(groups.values())
    for _ in range(200):
        order = list(range(len(imgs)))
        rng.shuffle(order)
        n_tr, n_va = int(0.8 * len(order)), int(0.1 * len(order))
        split = np.zeros(len(imgs), dtype=np.int8)  # 0 train 1 val 2 test
        split[order[:n_tr]] = 0
        split[order[n_tr:n_tr + n_va]] = 1
        split[order[n_tr + n_va:]] = 2
        ct = cv = 0
        for v in dup_groups.values():
            s = {split[i] for i in v}
            if 2 in s and 0 in s:
                ct += 1
            if 1 in s and 0 in s:
                cv += 1
        sim_cross_test.append(ct)
        sim_cross_val.append(cv)
    print(f"[泄漏模拟 200 次 8:1:1] 重复组同时出现在 train&test: "
          f"均值 {np.mean(sim_cross_test):.1f} 组（{np.min(sim_cross_test)}–{np.max(sim_cross_test)}）")
    print(f"                      重复组同时出现在 train&val : 均值 {np.mean(sim_cross_val):.1f} 组")

    # ---- 建分组划分：重复组整体入同一侧，类分层 ----
    # 每类的「原子单元」= 重复组（或单图）
    unit_of: dict[str, str] = {}
    for root, v in groups.items():
        uid = f"g{root}"
        for i in v:
            unit_of[imgs[i].name] = uid
    units_by_cls: dict[str, list[str]] = defaultdict(list)
    seen_unit = set()
    for p in imgs:
        c = cls_of[p.name]
        if c not in KEEP:
            continue
        u = unit_of[p.name]
        if u in seen_unit:
            continue
        seen_unit.add(u)
        units_by_cls[c].append(u)

    out_splits: dict[str, list[str]] = {"train": [], "val": [], "test": []}
    rng2 = random.Random(20261208)
    for c, us in units_by_cls.items():
        rng2.shuffle(us)
        n = len(us)
        n_va = max(1, int(round(0.1 * n)))
        n_te = max(1, int(round(0.1 * n)))
        out_splits["val"] += us[:n_va]
        out_splits["test"] += us[n_va:n_va + n_te]
        out_splits["train"] += us[n_va + n_te:]

    print("\n=== 分组划分（10 类，重复组整体入同侧）===")
    u2n = Counter()
    for p in imgs:
        if cls_of[p.name] in KEEP:
            u2n[unit_of[p.name]] += 1
    for sp in ("train", "val", "test"):
        n_img = sum(u2n[u] for u in out_splits[sp])
        print(f"  {sp:5s} 单元 {len(out_splits[sp]):4d}  图 {n_img:5d}")
    # 校验：重复组不跨划分
    unit_split = {}
    for sp, us in out_splits.items():
        for u in us:
            unit_split[u] = sp
    leak = 0
    for v in dup_groups.values():
        sps = {unit_split.get(unit_of[imgs[i].name]) for i in v if cls_of[imgs[i].name] in KEEP}
        sps.discard(None)
        if len(sps) > 1:
            leak += 1
    print(f"  校验：跨划分重复组 = {leak}（应为 0）")

    # ---- 落盘（seg 版 + det 版）----
    for root in (OUT, OUT_DET):
        for part in ("images", "labels"):
            for sp in ("train", "val", "test"):
                (root / part / sp).mkdir(parents=True, exist_ok=True)

    cls_idx = {c: i for i, c in enumerate(KEEP)}
    stats = {sp: Counter() for sp in ("train", "val", "test")}
    det_lines_written = 0
    for sp, us in out_splits.items():
        for u in us:
            for i, p in enumerate(imgs):
                if unit_of[p.name] != u:
                    continue
                c = cls_of[p.name]
                if c not in KEEP:
                    continue
                lp = SRC / "labels" / (p.stem + ".txt")
                if not lp.exists():
                    continue
                raw = [ln.split() for ln in lp.read_text().strip().splitlines() if ln.strip()]
                # seg 标签：类别重映射
                seg_out, det_out = [], []
                for t in raw:
                    cc = int(float(t[0]))
                    if NAMES[cc] not in KEEP:
                        continue
                    k = cls_idx[NAMES[cc]]
                    stats[sp][NAMES[cc]] += 1
                    seg_out.append(" ".join([str(k)] + t[1:]))
                    xs = [float(v) for v in t[1::2]]
                    ys = [float(v) for v in t[2::2]]
                    if not xs or not ys:
                        continue
                    x0, x1, y0, y1 = min(xs), max(xs), min(ys), max(ys)
                    det_out.append(f"{k} {(x0 + x1) / 2:.6f} {(y0 + y1) / 2:.6f} "
                                   f"{x1 - x0:.6f} {y1 - y0:.6f}")
                if not seg_out:
                    continue
                shutil.copy2(p, OUT / "images" / sp / p.name)
                (OUT / "labels" / sp / (p.stem + ".txt")).write_text("\n".join(seg_out) + "\n")
                if det_out:
                    shutil.copy2(p, OUT_DET / "images" / sp / p.name)
                    (OUT_DET / "labels" / sp / (p.stem + ".txt")).write_text("\n".join(det_out) + "\n")
                    det_lines_written += 1

    import yaml
    names = [NAMES_ZH[c] for c in KEEP]
    for root, tag in ((OUT, "seg"), (OUT_DET, "det")):
        (root / "data.yaml").write_text(yaml.safe_dump({
            "path": str(root).replace("\\", "/"),
            "train": "images/train", "val": "images/val", "test": "images/test",
            "nc": len(KEEP), "names": names,
        }, allow_unicode=True, sort_keys=False), encoding="utf-8")

    manifest = {
        "source": str(SRC).replace("\\", "/"),
        "dataset": "Roboflow yolov8-z3vfi/fish1-pv4ki v1 (CC BY 4.0), 2024-06-25 原始上传 / 2026-12-07 导出",
        "note": "原包只有 train，无 valid/test；本划分由本地重复组聚类后类分层切分生成",
        "dup_hash_rule": "dHash<=2 且 pHash<=6（双哈希联合）",
        "dup_groups": len(dup_groups),
        "dup_images": sum(len(v) for v in dup_groups.values()),
        "dup_extra": n_extra,
        "dup_cross_class": cross_cls,
        "random_split_leak_sim": {
            "trials": 200, "train_val": 0.8, "val": 0.1,
            "mean_groups_train_and_test": float(np.mean(sim_cross_test)),
            "mean_groups_train_and_val": float(np.mean(sim_cross_val)),
        },
        "classes": {c: NAMES_ZH[c] for c in KEEP},
        "dropped": {"caoyu": 3, "xunyu": 18},
        "counts": {sp: sum(stats[sp].values()) for sp in stats},
        "per_class": {sp: dict(stats[sp]) for sp in stats},
        "cross_split_dup_groups": leak,
        "det_lines_written": det_lines_written,
    }
    (OUT / "manifest.json").write_text(json.dumps(manifest, ensure_ascii=False, indent=2), encoding="utf-8")
    (OUT_DET / "manifest.json").write_text(json.dumps(manifest, ensure_ascii=False, indent=2), encoding="utf-8")
    print("\n各划分实例数:", manifest["counts"])
    print("各类:", {sp: dict(stats[sp]) for sp in stats})
    print(f"\n→ {OUT}\n→ {OUT_DET}")


if __name__ == "__main__":
    main()
