import dataclasses
import tempfile
import unittest
from pathlib import Path

from model_service.config import Settings
from model_service.run_worker import (
    ModelSelectionError,
    _resolve_job_settings,
    classify_error,
)


class WorkerModelSelectionTest(unittest.TestCase):
    def _settings(self, directory: Path) -> Settings:
        base = Settings.load()
        return dataclasses.replace(
            base,
            model_path=directory / "default.onnx",
            model_name="default-model",
            model_version="default-model:v0.1",
        )

    def test_default_and_matching_versions_use_configured_model(self) -> None:
        with tempfile.TemporaryDirectory() as directory:
            settings = self._settings(Path(directory))
            self.assertEqual(_resolve_job_settings(settings, "default"), settings)
            self.assertEqual(_resolve_job_settings(settings, "default-model:v0.1"), settings)

    def test_named_model_version_uses_name_mapped_onnx(self) -> None:
        with tempfile.TemporaryDirectory() as directory:
            root = Path(directory)
            (root / "candidate.onnx").write_bytes(b"onnx")
            selected = _resolve_job_settings(self._settings(root), "candidate:v0.2")
            self.assertEqual(selected.model_path, root / "candidate.onnx")
            self.assertEqual(selected.model_version, "candidate:v0.2")
            self.assertIn("candidate", selected.model_name)

    def test_missing_model_and_path_traversal_fail_loudly(self) -> None:
        with tempfile.TemporaryDirectory() as directory:
            settings = self._settings(Path(directory))
            with self.assertRaises(ModelSelectionError):
                _resolve_job_settings(settings, "missing:v0.1")
            with self.assertRaises(ModelSelectionError):
                _resolve_job_settings(settings, "../escape:v0.1")
            self.assertEqual(
                classify_error(ModelSelectionError("missing")),
                "MODEL_VERSION_UNAVAILABLE",
            )


if __name__ == "__main__":
    unittest.main()
