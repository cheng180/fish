"""配置/存储键解析单元测试。"""

from __future__ import annotations

import tempfile
import unittest
from pathlib import Path

from model_service.config import ConfigError, Settings, find_repo_root, parse_dotenv


class DotenvTest(unittest.TestCase):
    def test_parse_quotes_and_comments(self) -> None:
        with tempfile.TemporaryDirectory() as directory:
            path = Path(directory) / ".env"
            path.write_text(
                "# comment\n"
                "WORKER_TOKEN='abc123'\n"
                'STORAGE_DIR="storage"\n'
                "\n"
                "INVALID_LINE\n"
                "export FOO=bar\n",
                encoding="utf-8",
            )
            values = parse_dotenv(path)
        self.assertEqual(values["WORKER_TOKEN"], "abc123")
        self.assertEqual(values["STORAGE_DIR"], "storage")
        self.assertEqual(values["FOO"], "bar")
        self.assertNotIn("INVALID_LINE", values)


class SettingsTest(unittest.TestCase):
    def test_repo_root_detection(self) -> None:
        root = find_repo_root()
        self.assertTrue((root / "apps" / "api").is_dir())
        self.assertTrue((root / "training").is_dir())

    def test_overrides_are_applied(self) -> None:
        settings = Settings.load(
            {
                "sample_fps": 3.5,
                "conf_threshold": 0.4,
                "iou_threshold": 0.5,
                "overlay_enabled": False,
            },
        )
        self.assertEqual(settings.sample_fps, 3.5)
        self.assertEqual(settings.conf_threshold, 0.4)
        self.assertEqual(settings.iou_threshold, 0.5)
        self.assertFalse(settings.overlay_enabled)

    def test_default_model_is_seg(self) -> None:
        settings = Settings.load()
        self.assertIn("seg-002-fish10", str(settings.model_path))
        self.assertIn("seg-002-fish10", settings.model_name)
        self.assertIn("seg-002-fish10", settings.model_version)

    def test_storage_path_blocks_traversal(self) -> None:
        settings = Settings.load()
        with self.assertRaises(ConfigError):
            settings.storage_path("../escape.mp4")
        with self.assertRaises(ConfigError):
            settings.storage_path("C:/Windows/System32/evil.mp4")

    def test_storage_path_resolves_under_root(self) -> None:
        settings = Settings.load()
        resolved = settings.storage_path("uploads/2026/12/video.mp4")
        self.assertTrue(str(resolved).startswith(str(settings.storage_dir.resolve())))


if __name__ == "__main__":
    unittest.main(verbosity=2)
