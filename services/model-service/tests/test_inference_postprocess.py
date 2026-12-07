"""YOLO ONNX 输出后处理单元测试（离线、可无 GPU/无模型文件运行）。

覆盖：letterbox 反算、[1,4+nc,N] / [1,N,4+nc] 两种布局、带 objectness 布局、
已 NMS 的 [N,6] 布局、class-aware NMS、置信度 logits 兜底。
"""

from __future__ import annotations

import unittest

import numpy as np

from model_service.inference import (
    InferenceError,
    decode_predictions,
    letterbox,
    nms,
)

NUM_CLASSES = 10
INPUT_W = 416
INPUT_H = 416
SOURCE_W = 1280
SOURCE_H = 720
# 1280x720 -> 416x416：ratio=0.325，宽填满，高上下各 pad 91。
RATIO = INPUT_W / SOURCE_W
PAD_X = 0
PAD_Y = (INPUT_H - round(SOURCE_H * RATIO)) // 2


def _decode(raw, **overrides):  # noqa: ANN001, ANN201
    params = {
        "input_width": INPUT_W,
        "input_height": INPUT_H,
        "source_width": SOURCE_W,
        "source_height": SOURCE_H,
        "ratio": RATIO,
        "pad_x": PAD_X,
        "pad_y": PAD_Y,
        "num_classes": NUM_CLASSES,
        "conf_threshold": 0.25,
        "iou_threshold": 0.45,
    }
    params.update(overrides)
    return decode_predictions(raw, **params)


def _feature_matrix(n: int = 100) -> np.ndarray:
    """构造 (n, 14) 的 v8 风格候选：前三行分别放有效框/重叠框/另一类。"""
    data = np.zeros((n, 4 + NUM_CLASSES), dtype=np.float32)
    # 输入坐标系（letterbox 后）里：cx, cy, w, h
    data[0, :4] = [208.0, 208.0, 50.0, 30.0]
    data[0, 4 + 1] = 0.9  # 鲫鱼

    data[1, :4] = [210.0, 209.0, 50.0, 30.0]
    data[1, 4 + 1] = 0.8  # 与上框同类高 IoU，应被 NMS 抑制

    data[2, :4] = [100.0, 100.0, 20.0, 20.0]
    data[2, 4 + 3] = 0.5  # 鲶鱼（仅测试类别 id），与上面不同类，不应被抑制

    data[3, :4] = [300.0, 300.0, 10.0, 10.0]
    data[3, 4 + 0] = 0.1  # 低于阈值，丢弃
    return data


def _expected_original_box(cx: float, cy: float, w: float, h: float) -> tuple[float, ...]:
    x1 = (cx - w / 2 - PAD_X) / RATIO
    y1 = (cy - h / 2 - PAD_Y) / RATIO
    x2 = (cx + w / 2 - PAD_X) / RATIO
    y2 = (cy + h / 2 - PAD_Y) / RATIO
    return (
        float(np.clip(x1, 0, SOURCE_W)),
        float(np.clip(y1, 0, SOURCE_H)),
        float(np.clip(x2, 0, SOURCE_W)),
        float(np.clip(y2, 0, SOURCE_H)),
    )


class LetterboxTest(unittest.TestCase):
    def test_letterbox_geometry(self) -> None:
        image = np.zeros((SOURCE_H, SOURCE_W, 3), dtype=np.uint8)
        canvas, ratio, pad_x, pad_y = letterbox(image, INPUT_W, INPUT_H)
        self.assertEqual(canvas.shape, (INPUT_H, INPUT_W, 3))
        self.assertAlmostEqual(ratio, RATIO, places=6)
        self.assertEqual((pad_x, pad_y), (PAD_X, PAD_Y))
        self.assertTrue(np.all(canvas[0, 0] == 114))  # 灰边

    def test_letterbox_portrait(self) -> None:
        image = np.zeros((720, 1280, 3), dtype=np.uint8)
        canvas, ratio, pad_x, _ = letterbox(image, 640, 640)
        self.assertEqual(canvas.shape, (640, 640, 3))
        self.assertAlmostEqual(ratio, 0.5)
        self.assertEqual(pad_x, 0)


class DecodeLayoutTest(unittest.TestCase):
    def _assert_three_detections(self, detections, layout: str) -> None:  # noqa: ANN001
        self.assertIn("yolo", layout)
        self.assertEqual(len(detections), 2, f"应保留 2 个框，实际 {detections}")
        # 按分数降序：鲫鱼 0.9，鲶鱼 0.5
        self.assertEqual(detections[0].class_id, 1)
        self.assertAlmostEqual(detections[0].score, 0.9, places=5)
        self.assertEqual(detections[1].class_id, 3)
        expected = _expected_original_box(208.0, 208.0, 50.0, 30.0)
        for actual, target in zip(detections[0].box, expected):
            self.assertAlmostEqual(actual, target, places=2)
        # 框必须落在原图范围内
        x1, y1, x2, y2 = detections[0].box
        self.assertGreaterEqual(x1, 0)
        self.assertGreaterEqual(y1, 0)
        self.assertLessEqual(x2, SOURCE_W)
        self.assertLessEqual(y2, SOURCE_H)

    def test_layout_channels_first(self) -> None:
        data = _feature_matrix()
        raw = data.T[None]  # (1, 14, N)
        self.assertEqual(raw.shape, (1, 4 + NUM_CLASSES, 100))
        detections, layout = _decode(raw)
        self._assert_three_detections(detections, layout)
        self.assertIn("transposed", layout)

    def test_layout_anchors_first(self) -> None:
        data = _feature_matrix()
        raw = data[None]  # (1, N, 14)
        self.assertEqual(raw.shape, (1, 100, 4 + NUM_CLASSES))
        detections, layout = _decode(raw)
        self._assert_three_detections(detections, layout)

    def test_layout_with_objectness(self) -> None:
        data = _feature_matrix()
        objectness = np.zeros((data.shape[0], 1), dtype=np.float32)
        objectness[0, 0] = 0.9
        objectness[2, 0] = 0.8
        data5 = np.concatenate([data[:, :4], objectness, data[:, 4:]], axis=1)
        # 类别概率 0.9 * obj 0.9 = 0.81 / 0.5 * 0.8 = 0.4
        raw = data5.T[None]  # (1, 15, N)
        detections, _ = _decode(raw)
        self.assertEqual(len(detections), 2)
        self.assertAlmostEqual(detections[0].score, 0.81, places=4)
        self.assertAlmostEqual(detections[1].score, 0.4, places=4)

    def test_end2end_nms_output(self) -> None:
        x1, y1, x2, y2 = 100.0, 100.0, 180.0, 160.0
        raw = np.array(
            [
                [x1, y1, x2, y2, 0.88, 1.0],
                [10.0, 10.0, 50.0, 50.0, 0.10, 2.0],
            ],
            dtype=np.float32,
        )[None]
        detections, layout = _decode(raw)
        self.assertIn("end2end", layout)
        self.assertEqual(len(detections), 1)
        self.assertEqual(detections[0].class_id, 1)
        expected = _expected_original_box(
            (x1 + x2) / 2,
            (y1 + y2) / 2,
            x2 - x1,
            y2 - y1,
        )
        for actual, target in zip(detections[0].box, expected):
            self.assertAlmostEqual(actual, target, places=2)

    def test_logits_class_scores_get_sigmoid(self) -> None:
        data = np.zeros((100, 4 + NUM_CLASSES), dtype=np.float32)
        data[0, :4] = [208.0, 208.0, 50.0, 30.0]
        data[0, 4 + 1] = 2.0  # logit 2.0 -> sigmoid 0.88
        raw = data[None]
        detections, _ = _decode(raw)
        self.assertEqual(len(detections), 1)
        self.assertAlmostEqual(detections[0].score, 0.8808, places=4)

    def test_unsupported_shape_raises(self) -> None:
        with self.assertRaises(InferenceError):
            _decode(np.zeros((2, 2, 2), dtype=np.float32))


class NmsTest(unittest.TestCase):
    def test_nms_suppresses_overlap(self) -> None:
        boxes = np.array(
            [
                [0.0, 0.0, 100.0, 100.0],
                [5.0, 5.0, 105.0, 105.0],
                [200.0, 200.0, 260.0, 260.0],
            ],
            dtype=np.float32,
        )
        scores = np.array([0.9, 0.8, 0.7], dtype=np.float32)
        keep = nms(boxes, scores, 0.45)
        self.assertEqual(sorted(keep.tolist()), [0, 2])

    def test_nms_empty(self) -> None:
        keep = nms(np.zeros((0, 4), dtype=np.float32), np.zeros((0,), dtype=np.float32), 0.5)
        self.assertEqual(keep.tolist(), [])


if __name__ == "__main__":
    unittest.main(verbosity=2)
