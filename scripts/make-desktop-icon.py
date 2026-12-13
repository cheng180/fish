"""生成桌面客户端图标与 Splash 用的鱼形素材。

- app.ico / app.png：深色海洋底 + 简笔鱼形（应用图标）
- fish.png：只有鱼和水波、背景透明（Splash 用，避免糊一块深色底板）
"""
from PIL import Image, ImageDraw

S = 256
TOP = (10, 28, 51)      # #0a1c33
BOT = (14, 42, 72)      # #0e2a48
ACCENT = (60, 196, 245, 255)     # #3cc4f5
ACCENT2 = (138, 228, 255, 255)   # #8ae4ff
DARK = (6, 20, 34, 255)
WHITE = (255, 255, 255, 255)


def draw_fish(d):
    """在 256x256 画布上画鱼身与水波（不含底板）。"""
    # 尾巴（左侧三角）
    d.polygon([(96, 128), (36, 88), (36, 168)], fill=ACCENT2)
    # 身体
    d.ellipse([72, 86, 204, 170], fill=ACCENT)
    # 腹部高光
    d.ellipse([104, 126, 190, 160], fill=(255, 255, 255, 70))
    # 背鳍
    d.polygon([(126, 92), (158, 60), (170, 96)], fill=ACCENT2)
    # 眼白 + 瞳孔
    d.ellipse([160, 110, 180, 130], fill=WHITE)
    d.ellipse([165, 115, 175, 125], fill=DARK)
    # 两道水波
    d.arc([40, 190, 216, 236], 200, 340, fill=(138, 228, 255, 120), width=6)
    d.arc([60, 202, 236, 248], 200, 340, fill=(138, 228, 255, 70), width=5)


# —— 应用图标：带深色海洋底板 ——
icon = Image.new("RGBA", (S, S), (0, 0, 0, 0))
d = ImageDraw.Draw(icon)
for y in range(S):
    t = y / (S - 1)
    c = tuple(int(TOP[i] * (1 - t) + BOT[i] * t) for i in range(3)) + (255,)
    d.line([(0, y), (S - 1, y)], fill=c)

mask = Image.new("L", (S, S), 0)
ImageDraw.Draw(mask).rounded_rectangle([0, 0, S - 1, S - 1], radius=56, fill=255)
icon.putalpha(mask)
draw_fish(ImageDraw.Draw(icon))

icon.save("F:/se_lab/fish/apps/desktop/assets/app.ico",
          sizes=[(16, 16), (24, 24), (32, 32), (48, 48), (64, 64), (128, 128), (256, 256)])
icon.save("F:/se_lab/fish/apps/desktop/assets/app.png")

# —— Splash 素材：透明背景，只有鱼和水波 ——
fish = Image.new("RGBA", (S, S), (0, 0, 0, 0))
draw_fish(ImageDraw.Draw(fish))
fish.save("F:/se_lab/fish/apps/desktop/assets/fish.png")

print("icon + fish written")
