import json
import subprocess
import sys
import tempfile
import unittest
from fractions import Fraction
from pathlib import Path

import av
import cv2
import numpy as np


CLI = Path(__file__).with_name("visual_continuity.py")


class VisualContinuityTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.scratch = tempfile.TemporaryDirectory()
        cls.addClassCleanup(cls.scratch.cleanup)
        cls.directory = Path(cls.scratch.name)
        rng = np.random.default_rng(101)
        backgrounds = []
        for _ in range(2):
            image = np.full((180, 320, 3), (75, 102, 125), np.uint8)
            for _ in range(120):
                x, y = rng.integers((0, 0), (320, 180))
                width, height = rng.integers((4, 4), (40, 25))
                color = tuple(int(value) for value in rng.integers(25, 220, 3))
                cv2.rectangle(image, (x, y), (x + width, y + height), color, -1)
            backgrounds.append(image)
        cls.a, cls.b = backgrounds

    def write_video(self, name, frames):
        path = self.directory / (name + ".mp4")
        with av.open(str(path), "w") as video:
            stream = video.add_stream("mpeg4", rate=30)
            stream.width, stream.height = 320, 180
            stream.pix_fmt = "yuv420p"
            stream.codec_context.time_base = Fraction(1, 3000)
            for at, image in frames:
                frame = av.VideoFrame.from_ndarray(image, format="bgr24")
                frame.time_base = Fraction(1, 3000)
                frame.pts = at
                video.mux(stream.encode(frame))
            video.mux(stream.encode())
        return path

    def run_cli(self, video, *args, check=True):
        return subprocess.run(
            [sys.executable, str(CLI), str(video), *args], capture_output=True, text=True, check=check
        )

    def analyze(self, video, *args):
        result = self.run_cli(video, *args)
        report = json.loads(result.stdout)
        self.assertEqual(sum(item["duration_ms"] for item in report["segments"]),
                         report["summary"]["visual_end_ms"] - report["summary"]["visual_start_ms"])
        for left, right in zip(report["segments"], report["segments"][1:]):
            self.assertEqual(left["end_ms"], right["start_ms"])
        return report

    def test_rapid_cuts_and_inclusive_warning_duration(self):
        frames = ((index * 100, self.b if 75 <= index < 81 else self.a) for index in range(150))
        report = self.analyze(self.write_video("rapid", frames), "--warning-duration", "2.5")
        self.assertEqual([event["time_ms"] for event in report["transitions"]], [2500, 2700])
        self.assertEqual([item["duration_ms"] for item in report["segments"]], [2500, 200, 2300])
        self.assertEqual([item["duration_ms"] for item in report["warnings"]], [2500])

    def test_dissolve_splits_at_blend_midpoint(self):
        def frames():
            for index in range(150):
                weight = max(0, min(1, (index - 60) / 30))
                yield index * 100, cv2.addWeighted(self.a, 1 - weight, self.b, weight, 0)

        report = self.analyze(self.write_video("dissolve", frames()))
        splits = [event for event in report["transitions"] if event["decision"] == "split"]
        self.assertEqual(len(splits), 1)
        transition = splits[0]
        self.assertEqual(transition["method"], "windowed_dissolve")
        self.assertEqual(transition["decision"], "split")
        self.assertLessEqual(abs(transition["time_ms"] - 2500), 150)

    def test_same_view_crop_cut_joins(self):
        matrix = cv2.getRotationMatrix2D((160, 90), 0, 1.18)
        zoom = cv2.warpAffine(self.a, matrix, (320, 180))
        frames = ((index * 100, self.a if index < 75 else zoom) for index in range(150))
        report = self.analyze(self.write_video("crop", frames))
        self.assertEqual(len(report["segments"]), 1)
        self.assertEqual(report["segments"][0]["same_view_joins"], 1)
        self.assertEqual(report["warnings"], [])

    def test_variable_frame_rate_uses_presentation_time(self):
        frames = ((index * 70, self.a) for index in range(30))
        rest = ((2100 + index * 140, self.b) for index in range(30))
        path = self.write_video("vfr", [*frames, *rest])
        report = self.analyze(path)
        self.assertEqual(report["summary"]["frames_analyzed"], 60)
        self.assertEqual([event["time_ms"] for event in report["transitions"] if event["decision"] == "split"], [700])

    def test_invalid_warning_duration_exits_without_json(self):
        path = self.write_video("static", [(0, self.a)])
        result = self.run_cli(path, "--warning-duration", "nan", check=False)
        self.assertEqual(result.returncode, 2)
        self.assertEqual(result.stdout, "")
        self.assertIn("finite duration", result.stderr)

    def test_terminal_summary_matches_json(self):
        frames = ((index * 100, self.a if index < 30 else self.b) for index in range(120))
        result = self.run_cli(self.write_video("summary", frames), "--warning-duration", "2.5")
        report = json.loads(result.stdout)
        self.assertIn("Video duration: 00:00:04.000", result.stderr)
        self.assertIn(f"Analysis processing time: {report['summary']['processing_seconds']:.3f} s", result.stderr)
        self.assertIn("Total detected segments: 2", result.stderr)
        self.assertIn("Total warnings: 1", result.stderr)
        self.assertIn("Longest continuous camera view: 3.000 s (00:00:01.000–00:00:04.000)", result.stderr)
        self.assertIn("Warning duration: 2.5 s", result.stderr)
        self.assertRegex(result.stderr, r"00:00:01\.000\s+00:00:04\.000\s+3\.000 s\s+Extended visual continuity")

    def test_summary_shows_disabled_warnings(self):
        result = self.run_cli(self.write_video("no-warnings", [(0, self.a)]))
        self.assertEqual(json.loads(result.stdout)["warnings"], [])
        self.assertIn("Total warnings: 0", result.stderr)
        self.assertIn("Warning duration: disabled", result.stderr)
        self.assertNotIn("Extended visual continuity", result.stderr)


if __name__ == "__main__":
    unittest.main()
