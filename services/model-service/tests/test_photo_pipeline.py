"""照片批量检测流水线单元测试（不加载 ONNX，不需要模型文件/ffmpeg）。

覆盖：
- 多张图片 → 逐张检测、标注图落盘、result.json/report.json 结构；
- ZIP 输入解压（图片按文件名排序、非图片忽略、zip slip 条目拒绝）；
- 无有效图片/损坏 ZIP 报 ``PhotoInputError``、坏图片报 ``ImageDecodeError``；
- 照片报告可通过 ``validate_report``（并对照片字段做负例校验）；
- worker ``process_one_job`` 的 PHOTO 分支：不 probe、提交 SUCCEEDED + report。
"""

from __future__ import annotations

import copy
import dataclasses
import io
import json
import tempfile
import unittest
import zipfile
from pathlib import Path

from PIL import Image

from model_service.config import Settings
from model_service.inference import Detection
from model_service.photo_pipeline import (
    ImageDecodeError,
    PhotoFile,
    PhotoInputError,
    PhotoJobSpec,
    process_photo_job,
)
from model_service.report import ReportValidationError, validate_report
from model_service.run_worker import classify_error, process_one_job, resolve_media_type

JOB_ID = "job-photo-1"
ATTEMPT_ID = "attempt-1"
VIDEO_ID = "batch-1"


# ---------------------------------------------------------------- 测试替身


class FakeDetector:
    """按调用顺序返回固定 Detection 列表的假检测器（实现 load/info/detect）。"""

    def __init__(self, batches: list[list[Detection]] | None = None) -> None:
        self.batches = batches or []
        self.calls: list[tuple[int, int]] = []  # (width, height)
        self.conf_threshold = 0.25
        self.iou_threshold = 0.45
        self.loaded = False
        self.info = {
            "path": "fake.onnx",
            "inputWidth": 416,
            "inputHeight": 416,
            "classes": 10,
        }

    def load(self) -> "FakeDetector":
        self.loaded = True
        return self

    def detect(self, rgb) -> list[Detection]:  # noqa: ANN001
        self.calls.append((int(rgb.shape[1]), int(rgb.shape[0])))
        index = len(self.calls) - 1
        return list(self.batches[index]) if index < len(self.batches) else []


class FakeWorkerClient:
    """记录 probe/progress/result 调用的最小 worker 客户端。"""

    def __init__(self) -> None:
        self.probe_calls: list[tuple[str, dict]] = []
        self.progress_calls: list[dict] = []
        self.result_calls: list[dict] = []

    def probe(self, attempt_id: str, metadata: dict):  # noqa: ANN201
        self.probe_calls.append((attempt_id, dict(metadata)))
        return {"ok": True}

    def progress(  # noqa: PLR0913 - 对齐 WorkerClient 签名
        self,
        job_id: str,
        attempt_id: str,
        *,
        stage: str,
        percent: float,
        processed_frames: int | None = None,
        total_frames: int | None = None,
        heartbeat_only: bool = False,
        timeout: float | None = None,
    ):
        self.progress_calls.append(
            {
                "stage": stage,
                "percent": percent,
                "processedFrames": processed_frames,
                "totalFrames": total_frames,
                "heartbeatOnly": heartbeat_only,
            },
        )
        return {"ok": True}

    def result(  # noqa: PLR0913 - 对齐 WorkerClient 签名
        self,
        job_id: str,
        attempt_id: str,
        *,
        status: str,
        report: dict | None = None,
        error_code: str | None = None,
        error_message: str | None = None,
        timeout: float | None = None,
    ):
        self.result_calls.append(
            {
                "jobId": job_id,
                "attemptId": attempt_id,
                "status": status,
                "report": report,
                "errorCode": error_code,
                "errorMessage": error_message,
            },
        )
        return {"ok": True}


# ---------------------------------------------------------------- 测试工具


def _detection(
    class_id: int,
    score: float,
    box: tuple[float, float, float, float] = (10.0, 10.0, 70.0, 50.0),
) -> Detection:
    return Detection(class_id=class_id, score=score, box=box)


def _write_image(path: Path, size: tuple[int, int] = (96, 64), color=(20, 140, 200)) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    Image.new("RGB", size, color).save(path)


def _image_bytes(size: tuple[int, int] = (48, 32), color=(30, 60, 90)) -> bytes:
    buffer = io.BytesIO()
    Image.new("RGB", size, color).save(buffer, format="PNG")
    return buffer.getvalue()


def _settings(storage_dir: Path) -> Settings:
    base = Settings.load()
    return dataclasses.replace(
        base,
        storage_dir=storage_dir,
        model_name="fake-det-model",
        model_path=storage_dir / "fake.onnx",
    )


def _photo_spec(photos: list[Path]) -> PhotoJobSpec:
    def _mime_type(path: Path) -> str | None:
        suffix = path.suffix.lower()
        if suffix == ".zip":
            return "application/zip"
        if suffix in {".jpg", ".jpeg"}:
            return "image/jpeg"
        if suffix == ".png":
            return "image/png"
        if suffix == ".bmp":
            return "image/bmp"
        return None

    return PhotoJobSpec(
        job_id=JOB_ID,
        video_id=VIDEO_ID,
        attempt_id=ATTEMPT_ID,
        batch_name="batch-1",
        model_version="fake:v0",
        photos=[
            PhotoFile(
                file_name=path.name,
                path=path,
                storage_key=path.name,
                mime_type=_mime_type(path),
            )
            for path in photos
        ],
    )


def _progress_events() -> list[tuple[str, float, int | None, int | None]]:
    return []


def _run_pipeline(
    tmp: Path,
    photos: list[Path],
    detector: FakeDetector,
    *,
    events: list | None = None,
):  # noqa: ANN201
    result_dir = tmp / "results" / JOB_ID / ATTEMPT_ID
    artifact_prefix = f"results/{JOB_ID}/{ATTEMPT_ID}"
    callback = None
    if events is not None:
        callback = lambda stage, percent, processed, total: events.append(  # noqa: E731
            (stage, percent, processed, total),
        )
    return process_photo_job(
        _photo_spec(photos),
        _settings(tmp),
        result_dir=result_dir,
        artifact_prefix=artifact_prefix,
        detector=detector,
        on_progress=callback,
    )


# ---------------------------------------------------------------- 流水线测试


class PhotoPipelineTest(unittest.TestCase):
    def test_process_images_generates_annotated_photos_and_report(self) -> None:
        with tempfile.TemporaryDirectory() as directory:
            tmp = Path(directory)
            images = [tmp / "a.jpg", tmp / "b.png", tmp / "c.bmp"]
            _write_image(images[0], (96, 64))
            _write_image(images[1], (80, 60))
            _write_image(images[2], (64, 48))
            detector = FakeDetector(
                [
                    [_detection(1, 0.9), _detection(3, 0.5)],
                    [],
                    [_detection(0, 0.3)],
                ],
            )
            events = _progress_events()

            output = _run_pipeline(tmp, images, detector, events=events)

            self.assertTrue(detector.loaded)
            self.assertEqual(detector.calls, [(96, 64), (80, 60), (64, 48)])
            self.assertEqual(output.photo_count, 3)
            self.assertEqual(output.total_detections, 3)
            self.assertAlmostEqual(output.average_fish_per_photo, 1.0, places=6)

            report = output.report
            validate_report(report)  # 不抛即通过
            self.assertEqual(report["schemaVersion"], "report-1.0")
            self.assertEqual(report["mediaType"], "PHOTO")
            self.assertEqual(report["video"]["fileName"], "batch-1")
            self.assertEqual(report["video"]["width"], 96)
            self.assertEqual(report["video"]["height"], 64)
            self.assertEqual(report["video"]["durationMs"], 0)
            self.assertAlmostEqual(report["counts"]["averageFishPerFrame"], 1.0, places=3)
            self.assertEqual(report["counts"]["trackCount"], 0)
            self.assertIn("每张照片", report["counts"]["note"])
            self.assertIn("跟踪", report["counts"]["note"])
            self.assertEqual(report["risks"], [])
            self.assertEqual(report["health"], {"normal": 0, "suspectedDead": 0, "uncertain": 3})
            self.assertEqual(report["processing"]["parameters"]["extra"]["mediaType"], "PHOTO")
            self.assertEqual(report["processing"]["parameters"]["extra"]["photoCount"], 3)
            self.assertEqual(report["processing"]["parameters"]["extra"]["modelInputWidth"], 416)
            self.assertEqual(
                report["artifacts"]["resultJsonKey"],
                f"results/{JOB_ID}/{ATTEMPT_ID}/result.json",
            )
            self.assertEqual(
                report["artifacts"]["annotatedPhotosKey"],
                f"results/{JOB_ID}/{ATTEMPT_ID}/photos",
            )

            # species 按检测聚合（中文 label），ratio 覆盖全部检测。
            species = {item["label"]: item for item in report["species"]}
            self.assertEqual(species["鲫鱼"]["count"], 1)
            self.assertEqual(species["鲶鱼"]["count"], 1)
            self.assertEqual(species["罗非鱼"]["count"], 1)
            self.assertAlmostEqual(species["罗非鱼"]["ratio"], 1 / 3, places=4)

            # photos[]：逐张文件名/尺寸/鱼数/species/标注图 key/人工复核备注。
            self.assertEqual(len(report["photos"]), 3)
            first, second, third = report["photos"]
            # 跨模块约定：photos[].index 0-based，标注图文件名 1-based。
            self.assertEqual(first["index"], 0)
            self.assertEqual(first["fileName"], "a.jpg")
            self.assertEqual((first["width"], first["height"]), (96, 64))
            self.assertEqual(first["fishCount"], 2)
            self.assertAlmostEqual(first["averageConfidence"], 0.7, places=4)
            self.assertEqual(first["annotatedImageKey"], "0001.jpg")
            self.assertNotIn("note", first)
            self.assertEqual(second["index"], 1)
            self.assertEqual(second["fishCount"], 0)
            self.assertIn("人工复核", second["note"])
            self.assertEqual(third["index"], 2)
            self.assertEqual(third["fishCount"], 1)
            self.assertIn("人工复核", third["note"])  # 0.30 < 0.40 低置信度
            self.assertEqual(
                [item["annotatedImageKey"] for item in report["photos"]],
                ["0001.jpg", "0002.jpg", "0003.jpg"],
            )

            # 标注图文件存在、可解码、尺寸与原图一致。
            photos_dir = output.annotated_photos_dir
            for index, (width, height) in enumerate([(96, 64), (80, 60), (64, 48)], start=1):
                annotated_path = photos_dir / f"{index:04d}.jpg"
                self.assertTrue(annotated_path.is_file(), annotated_path)
                with Image.open(annotated_path) as annotated:
                    self.assertEqual(annotated.format, "JPEG")
                    self.assertEqual(annotated.size, (width, height))

            # result.json：每张原图文件名、宽高、detections（沿用 Detection.to_dict）。
            result_payload = json.loads(output.result_json_path.read_text(encoding="utf-8"))
            self.assertEqual(result_payload["schemaVersion"], "result-1.0")
            self.assertEqual(result_payload["mediaType"], "PHOTO")
            self.assertEqual(len(result_payload["photos"]), 3)
            self.assertEqual(result_payload["batch"]["photoCount"], 3)
            first_result = result_payload["photos"][0]
            self.assertEqual(first_result["fileName"], "a.jpg")
            self.assertEqual((first_result["width"], first_result["height"]), (96, 64))
            self.assertEqual(len(first_result["detections"]), 2)
            detection = first_result["detections"][0]
            self.assertEqual(detection["classId"], 1)
            self.assertEqual(detection["label"], "crucian_carp")
            self.assertEqual(detection["labelZh"], "鲫鱼")
            self.assertIn("box", detection)

            # 进度：STARTING/MODEL → INFER 逐张（8→90，processed/total）→ REPORTING 95/98。
            stages = [event[0] for event in events]
            self.assertIn("STARTING", stages)
            self.assertIn("MODEL", stages)
            infer = [event for event in events if event[0] == "INFER"]
            self.assertEqual([event[2] for event in infer], [1, 2, 3])
            self.assertEqual([event[3] for event in infer], [3, 3, 3])
            self.assertAlmostEqual(infer[0][1], 8.0 + 82.0 / 3, places=1)
            self.assertEqual(infer[-1][1], 90.0)
            reporting = [event[1] for event in events if event[0] == "REPORTING"]
            self.assertIn(95.0, reporting)
            self.assertIn(98.0, reporting)

    def test_zip_input_extracts_sorts_and_ignores_non_images(self) -> None:
        with tempfile.TemporaryDirectory() as directory:
            tmp = Path(directory)
            archive = tmp / "batch.zip"
            with zipfile.ZipFile(archive, "w") as handle:
                handle.writestr("b.png", _image_bytes())
                handle.writestr("a.jpg", _image_bytes())
                handle.writestr("notes.txt", "not an image")
                handle.writestr("../evil.png", _image_bytes())
            detector = FakeDetector([[], [_detection(2, 0.8)]])

            output = _run_pipeline(tmp, [archive], detector)

            self.assertEqual(output.photo_count, 2)
            # ZIP 内图片按文件名排序：a.jpg 先于 b.png（与写入顺序无关）。
            self.assertEqual([photo.file_name for photo in output.photos], ["a.jpg", "b.png"])
            self.assertEqual([photo.fish_count for photo in output.photos], [0, 1])
            report = output.report
            validate_report(report)
            self.assertEqual(
                [item["annotatedImageKey"] for item in report["photos"]],
                ["0001.jpg", "0002.jpg"],
            )
            # zip slip 条目必须被拒绝，不能写到 sources 目录之外。
            self.assertEqual(list((tmp / "results").rglob("evil.png")), [])
            self.assertFalse((tmp / "evil.png").exists())
            self.assertFalse((tmp / "results" / JOB_ID / "evil.png").exists())
            # 非图片条目被忽略，非法路径条目被拒绝，统计写进 result.json。
            result_payload = json.loads(output.result_json_path.read_text(encoding="utf-8"))
            self.assertEqual(result_payload["batch"]["ignoredZipEntries"], 1)
            self.assertEqual(result_payload["batch"]["rejectedZipEntries"], 1)

    def test_empty_or_invalid_input_raises_photo_input_error(self) -> None:
        with tempfile.TemporaryDirectory() as directory:
            tmp = Path(directory)
            settings = _settings(tmp)
            result_dir = tmp / "results" / JOB_ID / ATTEMPT_ID

            # 1) payload 没有 photos。
            with self.assertRaises(PhotoInputError):
                process_photo_job(
                    PhotoJobSpec(
                        job_id=JOB_ID,
                        video_id=VIDEO_ID,
                        attempt_id=ATTEMPT_ID,
                        batch_name="b",
                        model_version="v",
                    ),
                    settings,
                    result_dir=result_dir,
                    artifact_prefix="results/x",
                    detector=FakeDetector(),
                )

            # 2) payload 只有非图片文件。
            text_file = tmp / "readme.txt"
            text_file.write_text("hello", encoding="utf-8")
            with self.assertRaises(PhotoInputError):
                process_photo_job(
                    _photo_spec([text_file]),
                    settings,
                    result_dir=result_dir,
                    artifact_prefix="results/x",
                    detector=FakeDetector(),
                )

            # 3) ZIP 里没有图片。
            empty_zip = tmp / "empty.zip"
            with zipfile.ZipFile(empty_zip, "w") as handle:
                handle.writestr("readme.txt", "no images")
                handle.writestr("sub/", "")
            with self.assertRaises(PhotoInputError):
                process_photo_job(
                    _photo_spec([empty_zip]),
                    settings,
                    result_dir=result_dir,
                    artifact_prefix="results/x",
                    detector=FakeDetector(),
                )

            # 4) 损坏的 ZIP。
            broken_zip = tmp / "broken.zip"
            broken_zip.write_bytes(b"this is not a zip")
            with self.assertRaises(PhotoInputError):
                process_photo_job(
                    _photo_spec([broken_zip]),
                    settings,
                    result_dir=result_dir,
                    artifact_prefix="results/x",
                    detector=FakeDetector(),
                )

    def test_corrupt_image_raises_decode_error(self) -> None:
        with tempfile.TemporaryDirectory() as directory:
            tmp = Path(directory)
            broken = tmp / "broken.jpg"
            broken.write_bytes(b"\xff\xd8\xff\xe0 definitely-not-a-real-jpeg")
            with self.assertRaises(ImageDecodeError):
                _run_pipeline(tmp, [broken], FakeDetector())

    def test_photo_report_validator_rejects_bad_photos(self) -> None:
        with tempfile.TemporaryDirectory() as directory:
            tmp = Path(directory)
            image = tmp / "a.jpg"
            _write_image(image)
            output = _run_pipeline(tmp, [image], FakeDetector([[_detection(1, 0.9)]]))
        report = output.report

        bad_fish_count = copy.deepcopy(report)
        bad_fish_count["photos"][0]["fishCount"] = -1
        with self.assertRaises(ReportValidationError):
            validate_report(bad_fish_count)

        bad_media_type = copy.deepcopy(report)
        bad_media_type["mediaType"] = "AUDIO"
        with self.assertRaises(ReportValidationError):
            validate_report(bad_media_type)

        bad_annotated_key = copy.deepcopy(report)
        bad_annotated_key["photos"][0]["annotatedImageKey"] = ""
        with self.assertRaises(ReportValidationError):
            validate_report(bad_annotated_key)

        bad_photo_species = copy.deepcopy(report)
        bad_photo_species["photos"][0]["species"][0]["ratio"] = 2.0
        with self.assertRaises(ReportValidationError):
            validate_report(bad_photo_species)


# ---------------------------------------------------------------- worker 分支测试


class WorkerPhotoBranchTest(unittest.TestCase):
    def _job(self, storage_key: str) -> dict:
        return {
            "jobId": JOB_ID,
            "attemptId": ATTEMPT_ID,
            "attemptNo": 1,
            "modelVersion": "fake:v0",
            "mediaType": "PHOTO",
            "parameters": {"extra": {"mediaType": "PHOTO", "photoCount": 1}},
            "photos": [
                {
                    "fileName": "1.jpg",
                    "storageKey": storage_key,
                    "mimeType": "image/jpeg",
                },
            ],
            "video": {
                "videoId": VIDEO_ID,
                "fileName": "batch-1",
                "sizeBytes": 1234,
                "storageKey": "uploads/photo-batches/batch-1/manifest.json",
            },
            "leaseExpiresAt": "2026-12-05T00:00:00.000Z",
        }

    def test_process_one_job_photo_branch_skips_probe_and_submits_report(self) -> None:
        with tempfile.TemporaryDirectory() as directory:
            tmp = Path(directory)
            storage_key = f"uploads/photo-batches/{VIDEO_ID}/1.jpg"
            _write_image(tmp / storage_key)
            settings = _settings(tmp)
            client = FakeWorkerClient()
            detector = FakeDetector([[_detection(1, 0.9), _detection(4, 0.6)]])

            summary = process_one_job(client, settings, detector, self._job(storage_key))

            # 照片任务不走 probe（视频探测）。
            self.assertEqual(client.probe_calls, [])
            self.assertTrue(any(call["stage"] == "STARTING" for call in client.progress_calls))
            self.assertFalse(any(call["stage"] == "PROBING" for call in client.progress_calls))

            self.assertEqual(len(client.result_calls), 1)
            result_call = client.result_calls[0]
            self.assertEqual(result_call["status"], "SUCCEEDED")
            self.assertIsNotNone(result_call["report"])
            validate_report(result_call["report"])
            self.assertEqual(result_call["report"]["mediaType"], "PHOTO")
            self.assertEqual(result_call["report"]["photos"][0]["fileName"], "1.jpg")
            self.assertEqual(result_call["report"]["photos"][0]["annotatedImageKey"], "0001.jpg")

            self.assertEqual(summary["mediaType"], "PHOTO")
            self.assertEqual(summary["photosProcessed"], 1)
            self.assertEqual(summary["totalDetections"], 2)
            annotated = settings.results_dir / JOB_ID / ATTEMPT_ID / "photos" / "0001.jpg"
            self.assertTrue(annotated.is_file())

    def test_media_type_falls_back_to_parameters_extra(self) -> None:
        self.assertEqual(resolve_media_type({}, {"extra": {"mediaType": "PHOTO"}}), "PHOTO")
        self.assertEqual(resolve_media_type({"mediaType": "PHOTO"}, {}), "PHOTO")
        self.assertEqual(resolve_media_type({"mediaType": "VIDEO"}, {"extra": {"mediaType": "PHOTO"}}), "VIDEO")
        self.assertEqual(resolve_media_type({}, {}), "VIDEO")

    def test_classify_error_photo_codes(self) -> None:
        self.assertEqual(classify_error(PhotoInputError("bad payload")), "PHOTO_INPUT_FAILED")
        self.assertEqual(classify_error(ImageDecodeError("bad image")), "IMAGE_DECODE_FAILED")


if __name__ == "__main__":
    unittest.main(verbosity=2)
