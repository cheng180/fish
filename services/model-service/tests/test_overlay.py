"""叠加渲染的 mask / fallback 单元测试（无需模型权重）。"""

from __future__ import annotations

import unittest

import numpy as np

from model_service.inference import Detection
from model_service.overlay import FrameAnnotator


def _frame() -> np.ndarray:
    return np.full((120, 200, 3), 235, dtype=np.uint8)


def _masked_detection() -> Detection:
    return Detection(
        class_id=7,
        score=0.93,
        box=(40, 30, 160, 95),
        mask=((40, 70), (70, 30), (130, 35), (160, 75), (120, 100), (60, 95)),
    )


class OverlayMaskTest(unittest.TestCase):
    def test_mask_overlay_draws_mask_and_label(self) -> None:
        annotator = FrameAnnotator(200, 120, font_path=None)
        rgb = _frame()
        output = annotator.annotate(
            rgb,
            [_masked_detection()],
            frame_number=1,
            timestamp_ms=0,
        )
        self.assertEqual(output.shape, rgb.shape)
        self.assertTrue(np.any(output != rgb))
        # mask 模式不应在左上角画旧 HUD：HUD 首块区域应仍接近底色
        self.assertGreater(int(output[4, 8].mean()), 200)

    def test_box_fallback_still_works_without_mask(self) -> None:
        annotator = FrameAnnotator(200, 120, font_path=None)
        rgb = _frame()
        detection = Detection(class_id=1, score=0.8, box=(20, 20, 100, 80))
        output = annotator.annotate(
            rgb,
            [detection],
            frame_number=2,
            timestamp_ms=500,
        )
        self.assertEqual(output.shape, rgb.shape)
        self.assertTrue(np.any(output != rgb))

    def test_mask_serialized_in_result_dict(self) -> None:
        payload = _masked_detection().to_dict("qingdaofu", "清道夫")
        self.assertEqual(payload["mask"]["format"], "polygon")
        self.assertEqual(len(payload["mask"]["points"]), 6)
        self.assertIn("box", payload)


if __name__ == "__main__":
    unittest.main()
