"""叠加渲染：分割掩码 + 鱼种标签；无掩码时回退检测框 + HUD。

每帧的展示口径：

- **有 mask（分割推理）**：半透明鱼体多边形 + 类别名，不画框、不画 HUD；
- **无 mask（当前检测推理 / fallback）**：检测框 + 中文类别名 + 置信度 + HUD；
- HUD 只在检测框 fallback 模式显示，最终分割视频保持干净。

字体优先用系统中文字体（Windows 默认微软雅黑），避免中文变豆腐块；
没有中文字体时回退英文类别名并由调用方在 limitations 里说明。
"""

from __future__ import annotations

import logging
from pathlib import Path
from typing import Sequence

import numpy as np
from PIL import Image, ImageDraw, ImageFont

from .inference import Detection
from .labels import COLORS, CLASSES, CLASSES_ZH

LOGGER = logging.getLogger(__name__)

MASK_ALPHA = 72
MASK_OUTLINE_ALPHA = 235


def resolve_font(configured: str | Path | None = None) -> Path | None:
    """定位中文字体；找不到返回 None（由调用方降级英文）。"""
    candidates: list[Path] = []
    if configured:
        candidates.append(Path(configured))
    candidates.extend(
        [
            Path("C:/Windows/Fonts/msyh.ttc"),
            Path("C:/Windows/Fonts/msyhbd.ttc"),
            Path("C:/Windows/Fonts/simhei.ttf"),
            Path("C:/Windows/Fonts/simsun.ttc"),
            Path("C:/Windows/Fonts/Deng.ttf"),
            Path("/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf"),
            Path("/System/Library/Fonts/PingFang.ttc"),
        ],
    )
    for candidate in candidates:
        try:
            if candidate.is_file():
                return candidate
        except OSError:  # pragma: no cover
            continue
    return None


class FrameAnnotator:
    """有状态的标注器（字体只加载一次）。"""

    def __init__(
        self,
        width: int,
        height: int,
        *,
        font_path: str | Path | None = None,
        classes: Sequence[str] = CLASSES,
        classes_zh: dict[str, str] = CLASSES_ZH,
        show_hud: bool = True,
    ) -> None:
        self.width = int(width)
        self.height = int(height)
        self.classes = list(classes)
        self.classes_zh = dict(classes_zh)
        self.show_hud = bool(show_hud)
        self.font_path = resolve_font(font_path)
        base = min(self.width, self.height)
        self._font = self._load_font(max(14, int(round(base / 32.0))))  # 720p -> 22
        self._hud_font = self._load_font(max(12, int(round(base / 40.0))))
        self._thickness = max(2, int(round(base / 240.0)))
        if self.font_path is None:
            LOGGER.warning("未找到中文字体，叠加视频将回退英文类别名")

    def _load_font(self, size: int) -> ImageFont.FreeTypeFont | ImageFont.ImageFont:
        if self.font_path is not None:
            try:
                return ImageFont.truetype(str(self.font_path), size)
            except OSError:  # pragma: no cover - 字体文件损坏
                LOGGER.warning("加载字体失败，回退默认字体：%s", self.font_path)
        return ImageFont.load_default(size=size)

    def _label(self, detection: Detection, *, with_score: bool = True) -> str:
        if 0 <= detection.class_id < len(self.classes):
            english = self.classes[detection.class_id]
            if self.font_path is not None:
                name = self.classes_zh.get(english, english)
            else:
                name = english
        else:
            name = f"class_{detection.class_id}"
        return f"{name} {detection.score:.2f}" if with_score else name

    def _clamp_point(self, x: float, y: float) -> tuple[int, int]:
        return (
            max(0, min(self.width - 1, int(round(x)))),
            max(0, min(self.height - 1, int(round(y)))),
        )

    def _draw_label(
        self,
        draw: ImageDraw.ImageDraw,
        text: str,
        x: int,
        y: int,
        color: tuple[int, int, int],
    ) -> None:
        left, top, right, bottom = draw.textbbox((0, 0), text, font=self._font)
        text_width, text_height = right - left, bottom - top
        label_top = y - text_height - 6
        if label_top < 0:
            label_top = y + 2
        label_left = max(0, x)
        draw.rectangle(
            [label_left, label_top, label_left + text_width + 10, label_top + text_height + 4],
            fill=color,
        )
        draw.text(
            (label_left + 5, label_top + 1),
            text,
            font=self._font,
            fill=(255, 255, 255),
            stroke_width=1,
            stroke_fill=(0, 0, 0),
        )

    def annotate(
        self,
        rgb: np.ndarray,
        detections: list[Detection],
        *,
        frame_number: int,
        timestamp_ms: int,
    ) -> np.ndarray:
        """在 RGB 帧上绘制结果，返回新的 RGB ndarray（不修改入参）。

        任一条检测带 mask 时进入“分割展示”：只画掩码 + 鱼种标签（不画框/HUD）；
        否则保持检测框 + 置信度 + HUD 的 fallback。
        """
        image = Image.fromarray(np.ascontiguousarray(rgb)).convert("RGB")
        draw = ImageDraw.Draw(image, "RGBA")
        has_mask = any(detection.mask and len(detection.mask) >= 3 for detection in detections)

        for detection in detections:
            color = COLORS[detection.class_id % len(COLORS)]
            if detection.mask and len(detection.mask) >= 3:
                points = [self._clamp_point(x, y) for x, y in detection.mask]
                draw.polygon(
                    points,
                    fill=(*color, MASK_ALPHA),
                )
                outline = [*points, points[0]]
                draw.line(
                    outline,
                    fill=(*color, MASK_OUTLINE_ALPHA),
                    width=self._thickness,
                    joint="curve",
                )
                x1, y1, _, _ = detection.box
                self._draw_label(
                    draw,
                    self._label(detection, with_score=False),
                    int(round(x1)),
                    int(round(y1)),
                    color,
                )
                continue

            # 无 mask：保留检测框 fallback（分割模式下也不抢画面，但保证有可读标签）。
            x1, y1, x2, y2 = (int(round(value)) for value in detection.box)
            draw.rectangle([x1, y1, x2, y2], outline=(*color, 255), width=self._thickness)
            self._draw_label(draw, self._label(detection), x1, y1, color)

        if not has_mask and self.show_hud:
            hud = f"frame {frame_number:04d} | {timestamp_ms / 1000.0:6.2f}s | fish {len(detections)}"
            hud_left, hud_top, hud_right, hud_bottom = draw.textbbox((0, 0), hud, font=self._hud_font)
            hud_height = hud_bottom - hud_top
            draw.rectangle([0, 0, hud_right + 16, hud_height + 12], fill=(0, 0, 0))
            draw.text(
                (8, 4),
                hud,
                font=self._hud_font,
                fill=(255, 255, 255),
                stroke_width=1,
                stroke_fill=(0, 0, 0),
            )
        return np.asarray(image.convert("RGB"))
