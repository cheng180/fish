"""Fish1 (Roboflow yolov8-z3vfi/fish1-pv4ki v1) 收到包的内容审计。

用户 2026-12-08 18:11 从微信收到 `Fish1.v1i.yolo26.zip`（137.5MB / 5717 文件），
解压到 D:/fish_data/fish1。**关键：只有 train 一个划分**（2857 图），
lhy 报告里的 valid/test（284/284）是他本地分组切出来的，没打进包。

审计项：
1. 划分与文件数、图片尺寸
2. 12 类实例数（含 lhy 砍掉的 caoyu / xunyu）
3. 标注格式：检测框(5 列) vs 多边形(>5 列)
4. 文件名前缀 = 源对象/源视频，检查「同一前缀跨帧」程度 ⇒ 决定分组粒度
5. 框面积占画幅分布（对比 RAS-MortDB 44% / EXP-16）
6. 标签合法性：越界、退化框、类别越界
"""
from __future__ import annotations

import json
import re
from collections import Counter, defaultdict
from pathlib import Path

ROOT = Path(r"D:/fish_data/fish1")
NAMES = ['caoyu', 'heiyu', 'jiyu', 'lianyu', 'luofeiyu', 'luyu',
         'nianyu', 'qingdaofu', 'xiahuyu', 'xunyu', 'yongyu', 'ziyu']
NAMES_ZH = {'caoyu': '草鱼', 'heiyu': '黑鱼', 'jiyu': '鲫鱼', 'lianyu': '鲢鱼',
            'luofeiyu': '罗非鱼', 'luyu': '鲈鱼', 'nianyu': '鲶鱼',
            'qingdaofu': '清道夫', 'xiahuyu': '虾虎鱼', 'xunyu': '鲟鱼',
            'yongyu': '鳙鱼', 'ziyu': '鲻鱼'}

# roboflow 文件名：<前缀>_<4位序号>_jpg.rf.<hash>.jpg
RE_RF = re.compile(r"^(?P<stem>.+?)_jpg\.rf\.[0-9a-f]+$")


def parse_stem(p: Path) -> tuple[str, int]:
    s = p.stem
    m = RE_RF.match(s)
    if m:
        s = m.group("stem")
    # 末尾取序号
    m2 = re.match(r"^(?P<name>.+?)_(\d+)$", s)
    if m2:
        return m2.group("name"), int(m2.group("2") if "2" in m2.groupdict() else m2.group(2))
    return s, -1


def main() -> None:
    out: dict = {}
    splits = {}
    for d in ("train", "valid", "test"):
        ip = ROOT / d / "images"
        if ip.is_dir():
            splits[d] = len(list(ip.glob("*.jpg")))
    out["splits"] = splits
    print(f"[1] 划分: {splits}  (只有 train ⇒ 需本地分组切分)")

    # 图片尺寸
    from PIL import Image
    imgs = sorted((ROOT / "train" / "images").glob("*.jpg"))
    sizes = Counter()
    for p in imgs[:: max(1, len(imgs) // 200)]:
        sizes[Image.open(p).size] += 1
    out["image_sizes_top"] = sizes.most_common(5)
    print(f"[1b] 抽样尺寸分布: {sizes.most_common(5)}")

    # 标注
    lbls = sorted((ROOT / "train" / "labels").glob("*.txt"))
    cls_cnt = Counter()
    line_lens = Counter()
    bad = {"multi_obj": 0, "empty": 0, "bad_cols": 0, "cls_oob": 0, "degen": 0, "oob": 0, "polygon": 0}
    area_frac = []
    ar_list = []
    group_map: dict[str, list[int]] = defaultdict(list)
    per_img_inst = []

    for lp in lbls:
        txt = lp.read_text(errors="ignore").strip()
        ip = ROOT / "train" / "images" / (lp.stem + ".jpg")
        W, H = Image.open(ip).size if ip.exists() else (640, 640)
        if not txt:
            bad["empty"] += 1
            continue
        lines = [ln for ln in txt.splitlines() if ln.strip()]
        n_obj = len(lines)
        per_img_inst.append(n_obj)
        if n_obj > 1:
            bad["multi_obj"] += 1
        name, idx = parse_stem(lp)
        group_map[name].append(idx)
        for ln in lines:
            t = ln.split()
            line_lens[len(t)] += 1
            c = int(float(t[0]))
            if c < 0 or c >= len(NAMES):
                bad["cls_oob"] += 1
                continue
            cls_cnt[c] += 1
            if len(t) == 5:
                # 检测框
                x, y, w, h = (float(v) for v in t[1:5])
            elif len(t) >= 7 and (len(t) - 1) % 2 == 0:
                # 多边形 → 取包围盒
                bad["polygon"] += 1
                xs = [float(v) for v in t[1::2]]
                ys = [float(v) for v in t[2::2]]
                x0, x1 = min(xs), max(xs)
                y0, y1 = min(ys), max(ys)
                w, h = x1 - x0, y1 - y0
                x, y = (x0 + x1) / 2, (y0 + y1) / 2
            else:
                bad["bad_cols"] += 1
                continue
            if w <= 0.002 or h <= 0.002:
                bad["degen"] += 1
            if x - w / 2 < -1e-3 or x + w / 2 > 1 + 1e-3 or y - h / 2 < -1e-3 or y + h / 2 > 1 + 1e-3:
                bad["oob"] += 1
            area_frac.append(w * h)
            if h > 0:
                ar_list.append(w / h)

    out["instances_total"] = sum(cls_cnt.values())
    out["per_class"] = {NAMES[k]: cls_cnt[k] for k in sorted(cls_cnt)}
    out["label_line_lens"] = dict(line_lens)
    out["bad"] = bad
    src = sorted(area_frac)
    out["box_area_frac"] = {
        "n": len(src),
        "p10": round(src[int(0.1 * len(src))], 4),
        "p50": round(src[len(src) // 2], 4),
        "p90": round(src[int(0.9 * len(src))], 4),
    }
    out["images"] = len(lbls)
    out["inst_per_image"] = round(sum(per_img_inst) / len(per_img_inst), 3) if per_img_inst else 0

    print(f"[2] 图片 {len(lbls)}，实例 {out['instances_total']}，每图 {out['inst_per_image']}")
    print(f"    标签列数分布: {dict(line_lens)}  ⇒ {'检测框' if set(line_lens) <= {5} else '含多边形/异常'}")
    print(f"[3] 每类实例数：")
    for k in sorted(cls_cnt, key=lambda i: -cls_cnt[i]):
        print(f"    {NAMES[k]:12s} {NAMES_ZH[NAMES[k]]:6s} {cls_cnt[k]:6d}")
    print(f"[4] 标签缺陷: {bad}")
    print(f"[5] 框面积占画幅: p10={out['box_area_frac']['p10']} p50={out['box_area_frac']['p50']} "
          f"p90={out['box_area_frac']['p90']}  (RAS-MortDB 长边中位 44% 画幅)")

    # 分组
    out["n_prefix"] = len(group_map)
    span = {k: (max(v) - min(v), len(set(v))) for k, v in group_map.items() if len(v) > 1}
    out["prefix_with_multi_frames"] = len(span)
    print(f"[4b] 文件名前缀 {len(group_map)} 个；其中含多帧的 {len(span)} 个")
    for k, (rg, n) in sorted(span.items(), key=lambda kv: -kv[1][1])[:8]:
        print(f"     {k:14s} 帧数={n:4d} 序号跨度={rg}")
    out["prefix_detail"] = {k: {"n": len(set(v)), "min": min(v), "max": max(v)}
                            for k, v in group_map.items()}

    (Path(__file__).parent / "fish1_audit.json").write_text(
        json.dumps(out, ensure_ascii=False, indent=2), encoding="utf-8")
    print("\n→ fish1_audit.json")


if __name__ == "__main__":
    main()
