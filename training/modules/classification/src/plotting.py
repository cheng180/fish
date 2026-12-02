"""极简折线 / 柱状图：只依赖 Pillow，给评估报告出 PNG 证据。

为什么不用 matplotlib：GPU 训练镜像里不一定有，而 ``requirements.txt`` 只锁了
ultralytics / pyyaml / pillow / numpy / pytest；评估报告是交付物，不能因为少一个
绘图库就出不来。这里的 API 刻意很小：坐标轴 + 折线 + 柱 + 图例 + 标题。
"""

from __future__ import annotations

from dataclasses import dataclass, field
from pathlib import Path
from typing import Sequence

from PIL import Image, ImageDraw, ImageFont

PALETTE = (
    (31, 119, 180),
    (214, 39, 40),
    (44, 160, 44),
    (148, 103, 189),
    (255, 127, 14),
    (23, 190, 207),
)


def _font(size: int) -> ImageFont.FreeTypeFont | ImageFont.ImageFont:
    candidates = (
        "C:/Windows/Fonts/segoeui.ttf",
        "C:/Windows/Fonts/arial.ttf",
        "/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf",
        "/usr/share/fonts/truetype/liberation/LiberationSans-Regular.ttf",
    )
    for candidate in candidates:
        try:
            return ImageFont.truetype(candidate, size)
        except OSError:
            continue
    try:
        return ImageFont.load_default(size=size)
    except TypeError:  # Pillow < 10
        return ImageFont.load_default()


@dataclass
class Axes:
    width: int = 1100
    height: int = 660
    margin_left: int = 120
    margin_right: int = 240
    margin_top: int = 70
    margin_bottom: int = 80
    x_range: tuple[float, float] = (0.0, 1.0)
    y_range: tuple[float, float] = (0.0, 1.0)
    x_label: str = ""
    y_label: str = ""
    title: str = ""
    categorical: bool = False
    image: Image.Image = field(init=False)
    draw: ImageDraw.ImageDraw = field(init=False)

    def __post_init__(self) -> None:
        self.image = Image.new("RGB", (self.width, self.height), (255, 255, 255))
        self.draw = ImageDraw.Draw(self.image)
        self._frame()

    # ---- 坐标换算 -------------------------------------------------
    @property
    def plot_box(self) -> tuple[int, int, int, int]:
        return (
            self.margin_left,
            self.margin_top,
            self.width - self.margin_right,
            self.height - self.margin_bottom,
        )

    def _sx(self, x: float) -> float:
        x0, x1 = self.x_range
        left, _, right, _ = self.plot_box
        return left + (x - x0) / (x1 - x0) * (right - left)

    def _sy(self, y: float) -> float:
        y0, y1 = self.y_range
        _, top, _, bottom = self.plot_box
        return bottom - (y - y0) / (y1 - y0) * (bottom - top)

    def _frame(self) -> None:
        left, top, right, bottom = self.plot_box
        self.draw.rectangle((left, top, right, bottom), outline=(120, 120, 120))
        title_font = _font(24)
        if self.title:
            box = self.draw.textbbox((0, 0), self.title, font=title_font)
            self.draw.text(
                ((self.width - (box[2] - box[0])) / 2, 22),
                self.title,
                font=title_font,
                fill=(20, 20, 20),
            )
        if self.x_label:
            font = _font(18)
            box = self.draw.textbbox((0, 0), self.x_label, font=font)
            self.draw.text(
                ((left + right) / 2 - (box[2] - box[0]) / 2, bottom + 34),
                self.x_label,
                font=font,
                fill=(40, 40, 40),
            )
        if self.y_label:
            font = _font(18)
            label = Image.new("RGBA", (260, 30), (255, 255, 255, 0))
            ImageDraw.Draw(label).text((0, 0), self.y_label, font=font, fill=(40, 40, 40))
            rotated = label.rotate(90, expand=True)
            self.image.paste(
                rotated, (8, int((top + bottom) / 2 - rotated.height / 2)), rotated
            )

    # ---- 元素 -----------------------------------------------------
    def grid(self, steps: int = 5) -> None:
        left, top, right, bottom = self.plot_box
        font = _font(15)
        for step in range(steps + 1):
            fraction = step / steps
            y = bottom - fraction * (bottom - top)
            self.draw.line((left, y, right, y), fill=(228, 228, 228))
            value = self.y_range[0] + fraction * (self.y_range[1] - self.y_range[0])
            self.draw.text((left - 70, y - 8), f"{value:.2f}", font=font, fill=(90, 90, 90))
            if self.categorical:
                continue
            x = left + fraction * (right - left)
            self.draw.line((x, top, x, bottom), fill=(240, 240, 240))
            value = self.x_range[0] + fraction * (self.x_range[1] - self.x_range[0])
            box = self.draw.textbbox((0, 0), f"{value:.2f}", font=font)
            self.draw.text((x - (box[2] - box[0]) / 2, bottom + 10), f"{value:.2f}", font=font, fill=(90, 90, 90))

    def line(
        self,
        points: Sequence[tuple[float, float]],
        color: tuple[int, int, int],
        width: int = 3,
        dashed: bool = False,
    ) -> None:
        pixels = [(self._sx(x), self._sy(y)) for x, y in points]
        if len(pixels) < 2:
            for x, y in pixels:
                self.draw.ellipse((x - 3, y - 3, x + 3, y + 3), fill=color)
            return
        if not dashed:
            self.draw.line(pixels, fill=color, width=width, joint="curve")
            return
        for index in range(len(pixels) - 1):
            if index % 2 == 0:
                self.draw.line(
                    (pixels[index], pixels[index + 1]), fill=color, width=width
                )

    def bars(
        self,
        values: Sequence[float],
        labels: Sequence[str],
        values2: Sequence[float] | None = None,
        colors: tuple[tuple[int, int, int], tuple[int, int, int]] = (
            (31, 119, 180),
            (214, 39, 40),
        ),
    ) -> None:
        count = len(values)
        if count == 0:
            return
        left, top, right, bottom = self.plot_box
        span = (right - left) / count
        bar_width = span * 0.32
        group_ratio = 0.5 if values2 is not None else 0.0
        font = _font(14)
        for index, value in enumerate(values):
            center = left + span * (index + 0.5)
            if values2 is None:
                x0 = center - bar_width
                x1 = center + bar_width
            else:
                x0 = center - bar_width - group_ratio * bar_width
                x1 = center + bar_width - group_ratio * bar_width
            self._bar(x0, x1, value, bottom, top, colors[0])
            self._value_label(center if values2 is None else x0 + 0.5 * (x1 - x0), value)
            if values2 is not None:
                self._bar(x1, x1 + 2 * bar_width, values2[index], bottom, top, colors[1])
                self._value_label(x1 + bar_width, values2[index])
            box = self.draw.textbbox((0, 0), labels[index], font=font)
            self.draw.text(
                (center - (box[2] - box[0]) / 2, bottom + 12),
                labels[index],
                font=font,
                fill=(40, 40, 40),
            )

    def _value_label(self, x: float, value: float) -> None:
        font = _font(13)
        text = f"{value:.2f}"
        box = self.draw.textbbox((0, 0), text, font=font)
        y = self._sy(min(max(value, 0.0), 1.0)) - 18
        self.draw.text(
            (x - (box[2] - box[0]) / 2, max(self.margin_top + 4, y)),
            text,
            font=font,
            fill=(50, 50, 50),
        )

    def _bar(
        self,
        x0: float,
        x1: float,
        value: float,
        bottom: float,
        top: float,
        color: tuple[int, int, int],
    ) -> None:
        y = self._sy(min(max(value, 0.0), 1.0))
        self.draw.rectangle((x0, y, x1, bottom), fill=color, outline=(255, 255, 255))

    def legend(self, entries: Sequence[tuple[str, tuple[int, int, int]]]) -> None:
        font = _font(16)
        x = self.width - self.margin_right + 24
        y = self.margin_top + 10
        for label, color in entries:
            self.draw.line((x, y + 8, x + 26, y + 8), fill=color, width=4)
            self.draw.text((x + 34, y), label, font=font, fill=(30, 30, 30))
            y += 30

    def save(self, path: str | Path) -> Path:
        target = Path(path)
        target.parent.mkdir(parents=True, exist_ok=True)
        self.image.save(target)
        return target
