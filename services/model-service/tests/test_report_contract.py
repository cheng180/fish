"""报告契约单元测试：对齐 packages/contracts 的 ReportSchema。"""

from __future__ import annotations

import copy
import unittest
from pathlib import Path

from model_service.ffmpeg import VideoInfo
from model_service.inference import Detection
from model_service.report import (
    FrameRecord,
    ReportInput,
    ReportValidationError,
    build_report,
    validate_report,
)


def _video_info() -> VideoInfo:
    return VideoInfo(
        path=Path("sample.mp4"),
        duration_ms=15040,
        width=1280,
        height=720,
        frame_rate=24.0,
        frame_count=361,
        codec="hevc",
        has_audio=True,
    )


def _detection(class_id: int, score: float, box=(100.0, 100.0, 300.0, 220.0)) -> Detection:
    return Detection(class_id=class_id, score=score, box=box)


def _frames() -> list[FrameRecord]:
    return [
        FrameRecord(
            frame_index=0,
            timestamp_ms=0,
            detections=[
                _detection(1, 0.9),
                _detection(1, 0.7, box=(300.0, 300.0, 500.0, 380.0)),
            ],
        ),
        FrameRecord(frame_index=12, timestamp_ms=500, detections=[]),
        FrameRecord(frame_index=24, timestamp_ms=1000, detections=[_detection(5, 0.3)]),
    ]


def _report() -> dict:
    return build_report(
        ReportInput(
            job_id="job-1",
            video_id="video-1",
            attempt_id="attempt-1",
            file_name="sample.mp4",
            model_name="seg-002-fish10 (YOLO26n-seg ONNX)",
            model_version="seg-002-fish10:v0.1",
            video_info=_video_info(),
            sample_fps=2.0,
            conf_threshold=0.25,
            iou_threshold=0.45,
            overlay_enabled=True,
            model_input_width=416,
            model_input_height=416,
            frames=_frames(),
            processing_duration_ms=1234,
            artifacts={
                "overlayVideoKey": "results/job-1/attempt-1/overlay.mp4",
                "resultJsonKey": "results/job-1/attempt-1/result.json",
            },
        ),
    )


class ReportBuildTest(unittest.TestCase):
    def test_required_fields_and_units(self) -> None:
        report = _report()
        validate_report(report)  # 不抛即通过
        self.assertEqual(report["schemaVersion"], "report-1.0")
        self.assertEqual(report["jobId"], "job-1")
        self.assertEqual(report["videoId"], "video-1")
        self.assertIn("T", report["generatedAt"])
        self.assertTrue(report["generatedAt"].endswith("Z"))
        self.assertEqual(report["video"]["fileName"], "sample.mp4")
        self.assertEqual(report["video"]["width"], 1280)
        self.assertEqual(report["processing"]["modelVersion"], "seg-002-fish10:v0.1")
        self.assertEqual(report["processing"]["parameters"]["sampleFps"], 2.0)
        self.assertEqual(report["processing"]["parameters"]["extra"]["modelInputWidth"], 416)

    def test_counts_and_tracking_note(self) -> None:
        report = _report()
        self.assertAlmostEqual(report["counts"]["averageFishPerFrame"], 1.0, places=3)
        self.assertEqual(report["counts"]["trackCount"], 0)
        self.assertIn("trackCount", report["counts"]["note"])
        self.assertIn("不可混用", report["counts"]["note"])

    def test_species_uses_chinese_labels(self) -> None:
        report = _report()
        labels = {item["label"]: item for item in report["species"]}
        self.assertIn("鲫鱼", labels)
        self.assertIn("鲶鱼", labels)
        self.assertEqual(labels["鲫鱼"]["count"], 2)
        self.assertAlmostEqual(labels["鲫鱼"]["ratio"], 2 / 3, places=4)
        self.assertAlmostEqual(labels["鲫鱼"]["averageConfidence"], 0.8, places=4)

    def test_size_pixel_only(self) -> None:
        report = _report()
        size = report["size"]
        self.assertEqual(size["unit"], "pixel")
        self.assertEqual(size["method"], "box")
        # 两个 200x120 框 + 一个 200x80 框（原测试注释里的 300x80 是旧的）
        expected_area = (200 * 120 * 2 + 200 * 80) / 3
        self.assertAlmostEqual(size["averagePixels"], expected_area, delta=0.5)
        self.assertAlmostEqual(size["averageWidthPixels"], 200.0, delta=0.1)
        self.assertAlmostEqual(size["averageHeightPixels"], 106.7, delta=0.2)
        self.assertAlmostEqual(size["averageLengthPixels"], 200.0, delta=0.1)
        self.assertAlmostEqual(size["averageRelativeLength"], 200 / 1280, delta=0.001)
        self.assertAlmostEqual(size["averageRelativeArea"], expected_area / (1280 * 720), delta=0.001)
        self.assertTrue(any(item["bucket"] == "128-256px" for item in size["distribution"]))
        per_class = {item["label"]: item for item in size["perClass"]}
        self.assertEqual(per_class["鲫鱼"]["count"], 2)
        self.assertEqual(per_class["鲶鱼"]["count"], 1)
        self.assertAlmostEqual(per_class["鲫鱼"]["averageWidthPixels"], 200.0, delta=0.1)
        self.assertIn("不是厘米", size["note"])

    def test_health_all_uncertain(self) -> None:
        report = _report()
        self.assertEqual(report["health"]["normal"], 0)
        self.assertEqual(report["health"]["suspectedDead"], 0)
        self.assertEqual(report["health"]["uncertain"], 3)

    def test_risks_cover_no_detection_and_low_confidence(self) -> None:
        report = _report()
        types = {item["type"] for item in report["risks"]}
        self.assertIn("NO_DETECTION", types)
        self.assertIn("LOW_CONFIDENCE", types)
        no_detection = next(item for item in report["risks"] if item["type"] == "NO_DETECTION")
        self.assertEqual(no_detection["startMs"], 500)

    def test_limitations_mention_health_tracking_calibration(self) -> None:
        report = _report()
        text = "\n".join(report["limitations"])
        self.assertIn("健康", text)
        self.assertIn("跟踪", text)
        self.assertIn("标定", text)
        self.assertIn("416", text)

    def test_artifacts_relative_keys(self) -> None:
        report = _report()
        self.assertEqual(
            report["artifacts"]["overlayVideoKey"],
            "results/job-1/attempt-1/overlay.mp4",
        )

    def test_mask_size_uses_mask_area_and_method(self) -> None:
        report = build_report(
            ReportInput(
                job_id="job-mask",
                video_id="video-mask",
                attempt_id="attempt-1",
                file_name="mask.mp4",
                model_name="seg-002-fish10 (YOLO26n-seg ONNX)",
                model_version="seg-002-fish10:v0.1",
                video_info=_video_info(),
                sample_fps=2.0,
                conf_threshold=0.25,
                iou_threshold=0.45,
                overlay_enabled=True,
                model_input_width=640,
                model_input_height=640,
                frames=[
                    FrameRecord(
                        frame_index=0,
                        timestamp_ms=0,
                        detections=[
                            Detection(
                                class_id=1,
                                score=0.9,
                                box=(100.0, 100.0, 300.0, 220.0),
                                mask=((100, 100), (300, 100), (300, 220), (100, 220)),
                            )
                        ],
                    )
                ],
                processing_duration_ms=1,
            ),
        )
        self.assertEqual(report["size"]["method"], "mask")
        self.assertAlmostEqual(report["size"]["averagePixels"], 24000.0, delta=0.1)
        self.assertEqual(report["species"][0]["label"], "鲫鱼")

    def test_empty_detection_report_is_valid(self) -> None:
        report = build_report(
            ReportInput(
                job_id="job-empty",
                video_id="video-empty",
                attempt_id="attempt-1",
                file_name="empty.mp4",
                model_name="det",
                model_version="v0",
                video_info=_video_info(),
                sample_fps=2.0,
                conf_threshold=0.25,
                iou_threshold=0.45,
                overlay_enabled=False,
                model_input_width=416,
                model_input_height=416,
                frames=[FrameRecord(frame_index=0, timestamp_ms=0, detections=[])],
                processing_duration_ms=10,
            ),
        )
        validate_report(report)
        self.assertEqual(report["counts"]["averageFishPerFrame"], 0)
        self.assertEqual(report["species"], [])
        self.assertEqual(report["health"]["uncertain"], 0)
        self.assertNotIn("artifacts", report)


class ReportValidationTest(unittest.TestCase):
    def test_missing_required_field(self) -> None:
        report = copy.deepcopy(_report())
        del report["counts"]
        with self.assertRaises(ReportValidationError):
            validate_report(report)

    def test_wrong_schema_version(self) -> None:
        report = copy.deepcopy(_report())
        report["schemaVersion"] = "report-2.0"
        with self.assertRaises(ReportValidationError):
            validate_report(report)

    def test_ratio_out_of_range(self) -> None:
        report = copy.deepcopy(_report())
        report["species"][0]["ratio"] = 1.2
        with self.assertRaises(ReportValidationError):
            validate_report(report)

    def test_unknown_artifact_key(self) -> None:
        report = copy.deepcopy(_report())
        report["artifacts"]["badKey"] = "x"
        with self.assertRaises(ReportValidationError):
            validate_report(report)


if __name__ == "__main__":
    unittest.main(verbosity=2)
