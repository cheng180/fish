"""实机演示：同一张 test 图，E0 / E1 两模型 × 原图 / 退化 1.0 两档水体，四格对照。

跑法（gpu venv）：
  python run_demo.py --img <test图> --e0 <best.pt> --e1 <best.pt>
输出：demo_e0_vs_e1.jpg + 控制台表格
"""
from __future__ import annotations

import argparse
import sys
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw, ImageFont

sys.path.insert(0, str(Path(__file__).parent))
from uw_operators import apply, sample_params, describe  # noqa: E402

ZH = ["黑鱼", "鲫鱼", "鲢鱼", "罗非鱼", "鲈鱼", "鲶鱼", "清道夫", "虾虎鱼", "鳙鱼", "鲻鱼"]
COLORS = [(255, 82, 82), (255, 168, 0), (255, 235, 59), (124, 220, 82),
          (0, 200, 150), (0, 188, 212), (92, 140, 255), (156, 108, 255),
          (255, 108, 200), (176, 190, 197)]

F_T = "C:/Windows/Fonts/msyhbd.ttc"
F_B = "C:/Windows/Fonts/msyh.ttc"


def font(path, size):
    try:
        return ImageFont.truetype(path, size)
    except Exception:
        return ImageFont.load_default()


def flatten_masks(res, hw):
    """把 ultralytics 的 masks 还原成 N×H×W 的 bool 数组。"""
    m = res.masks
    if m is None:
        return np.zeros((0, hw[0], hw[1]), dtype=bool)
    data = m.data.cpu().numpy() if hasattr(m.data, "cpu") else np.asarray(m.data)
    if data.dtype != bool:
        data = data > 0.5
    return data


def render(res, img_rgb, title, subtitle, title_h=64):
    h, w = img_rgb.shape[:2]
    base = Image.fromarray(img_rgb).convert("RGB")
    masks = flatten_masks(res, (h, w))
    boxes = res.boxes
    n = 0 if boxes is None else len(boxes)

    overlay = np.array(base).astype(np.float32)
    for i in range(min(len(masks), n)):
        c = np.array(COLORS[int(boxes.cls[i]) % len(COLORS)], dtype=np.float32)
        msk = masks[i][:, :, None]
        overlay = np.where(msk, overlay * 0.55 + c * 0.45, overlay)
    base = Image.fromarray(overlay.astype(np.uint8))
    dr = ImageDraw.Draw(base, "RGBA")

    fb, fs = font(F_B, 19), font(F_B, 17)
    for i in range(n):
        x1, y1, x2, y2 = [float(v) for v in boxes.xyxy[i]]
        cid = int(boxes.cls[i])
        conf = float(boxes.conf[i])
        col = COLORS[cid % len(COLORS)]
        dr.rectangle([x1, y1, x2, y2], outline=col, width=3)
        zh = ZH[cid] if cid < len(ZH) else str(cid)
        txt = f"{zh} {conf:.2f}"
        tw = dr.textlength(txt, font=fs) + 8
        ty = max(0, y1 - 24)
        dr.rectangle([x1, ty, x1 + tw, ty + 22], fill=(*col, 235))
        dr.text((x1 + 4, ty + 1), txt, font=fs, fill=(15, 15, 15))

    canvas = Image.new("RGB", (w, h + title_h), (24, 26, 30))
    canvas.paste(base, (0, title_h))
    d2 = ImageDraw.Draw(canvas)
    d2.text((14, 9), title, font=font(F_T, 27), fill=(245, 245, 245))
    d2.text((14, 40), f"{subtitle}  ·  检出 {n} 个实例", font=fb, fill=(150, 155, 165))
    return canvas, n


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--img", required=True)
    ap.add_argument("--e0", required=True)
    ap.add_argument("--e1", required=True)
    ap.add_argument("--conf", type=float, default=0.35)
    ap.add_argument("--imgsz", type=int, default=640)
    ap.add_argument("--out", default="demo_e0_vs_e1.jpg")
    a = ap.parse_args()

    from ultralytics import YOLO

    img = Image.open(a.img).convert("RGB")
    arr = np.array(img)
    p = sample_params(np.random.default_rng(20261208), 1.0)
    print("退化参数:", describe(p))
    uw = apply(arr, p)
    Image.fromarray(uw).save("_demo_uw.png")

    panels = []
    for tag, wpath in (("E0 无增强", a.e0), ("E1 +退化增强", a.e1)):
        m = YOLO(wpath)
        for cond, src in (("原图", a.img), ("退化 1.0", "_demo_uw.png")):
            r = m.predict(src, imgsz=a.imgsz, conf=a.conf, retina_masks=True, verbose=False)[0]
            panels.append((tag, cond, r))

    # 统一渲染（尺寸对齐）
    caps = []
    for tag, cond, r in panels:
        src = a.img if cond == "原图" else "_demo_uw.png"
        arr2 = np.array(Image.open(src).convert("RGB"))
        cap, n = render(r, arr2, f"{cond}", tag)
        caps.append((tag, cond, cap, n, r))

    print()
    print(f"{'模型':<16}{'水体':<12}{'检出数':>6}   各类别")
    for tag, cond, cap, n, r in caps:
        cls = [int(c) for c in r.boxes.cls] if r.boxes is not None else []
        from collections import Counter
        cc = Counter(ZH[c] if c < len(ZH) else c for c in cls)
        confs = [float(v) for v in r.boxes.conf] if r.boxes is not None else []
        print(f"{tag:<16}{cond:<12}{n:>6}   {dict(cc)}  平均conf {np.mean(confs) if confs else 0:.3f}")

    w, h = caps[0][2].size
    grid = Image.new("RGB", (w * 2, h * 2), (24, 26, 30))
    for i, (_, _, cap, _, _) in enumerate(caps):
        grid.paste(cap, ((i % 2) * w, (i // 2) * h))
    grid.save(a.out, quality=92)
    print("\n→", a.out, grid.size)


if __name__ == "__main__":
    main()
