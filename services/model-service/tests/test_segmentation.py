"""seg-002 模型卡与 ONNX 分割解码自检（使用仓库内权重）。"""

from __future__ import annotations

import json
import unittest
from pathlib import Path

import numpy as np

from model_service.inference import (
    YoloOnnxDetector,
    decode_segmentation_predictions,
)
from model_service.labels import CLASSES

ROOT = Path(__file__).resolve().parents[3]
MODEL_DIR = ROOT / "training" / "modules" / "segmentation" / "weights" / "seg-002-fish10"


class SegModelCardTest(unittest.TestCase):
    def test_model_card_classes_match_runtime_labels(self) -> None:
        card = json.loads((MODEL_DIR / "model.card.json").read_text(encoding="utf-8"))
        self.assertEqual(card["task"], "segment")
        self.assertEqual(tuple(item["name"] for item in card["classes"]), CLASSES)
        self.assertEqual(card["input"]["imgsz"], 640)

    def test_onnx_is_detected_as_segmentation_model(self) -> None:
        detector = YoloOnnxDetector(
            MODEL_DIR / "best.onnx",
            num_classes=len(CLASSES),
        )
        info = detector.load().info
        self.assertEqual(info["task"], "segment")
        self.assertEqual(info["maskDim"], 32)
        self.assertEqual(info["inputWidth"], 640)
        self.assertEqual(info["protoOutputShape"][0], 1)

    def test_segmentation_decode_returns_mask_polygon(self) -> None:
        # 1 个 anchor、46 维特征：4 box + 10 class + 32 mask coeff。
        raw = np.zeros((1, 46, 100), dtype=np.float32)
        raw[0, :4, 0] = (320.0, 320.0, 120.0, 80.0)  # cx,cy,w,h
        raw[0, 4 + 6, 0] = 0.9  # qingdaofu
        proto = np.zeros((1, 32, 20, 20), dtype=np.float32)
        detections, layout = decode_segmentation_predictions(
            raw,
            proto,
            input_width=640,
            input_height=640,
            source_width=640,
            source_height=640,
            ratio=1.0,
            pad_x=0,
            pad_y=0,
            num_classes=10,
            conf_threshold=0.25,
            iou_threshold=0.45,
        )
        self.assertIn("yolo_seg", layout)
        self.assertEqual(len(detections), 1)
        self.assertEqual(detections[0].class_id, 6)
        self.assertIsNotNone(detections[0].mask)
        self.assertGreaterEqual(len(detections[0].mask or ()), 3)


if __name__ == "__main__":
    unittest.main()
