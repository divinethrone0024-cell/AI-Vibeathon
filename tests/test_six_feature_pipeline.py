"""
All six features through the unified pipeline.

The video file, VideoReader, rules, EventManager and outputs are real.
Only the tracker is replaced by a scripted one, so results are exact.
"""

import json
import tempfile
import unittest
from collections import Counter
from pathlib import Path
from unittest import mock

import cv2
import numpy as np

from ai_engine.pipeline import video_analysis_pipeline as module
from ai_engine.run_pipeline import load_config


FPS = 10
FRAMES = 130

EVENT_TYPES = {
    "intrusion": {"restricted_zone_intrusion"},
    "line_crossing": {"line_crossing"},
    "unattended_object": {"unattended_object_candidate"},
    "loitering": {"loitering"},
    "wrong_way": {"wrong_way_vehicle"},
    "crowd": {"crowd_density_exceeded", "rapid_gathering"},
}
ALL_TYPES = set().union(*EVENT_TYPES.values())


def box(track_id, class_name, x, y, width=30, height=80):
    return {
        "track_id": track_id,
        "class_id": 0,
        "class_name": class_name,
        "confidence": 0.9,
        "bbox": [x - width / 2, y - height, x + width / 2, y],
    }


def scene(t):
    """Tracks visible at time t in a 640x480 frame."""
    tracks = [
        box(1, "person", 200 if t < 1 else 80, 200),     # intrusion
        box(2, "person", 300 if t < 2 else 340, 400),    # line crossing
        box(3, "person", 540, 150),                      # loitering
        box(10, "backpack", 400, 110, 20, 20),           # unattended
        box(20, "car", 600 - 30 * t, 260, 80, 40),       # wrong way
    ]

    if t >= 4:                                           # gathering
        tracks += [
            box(track_id, "person", x, 400)
            for track_id, x in ((4, 40), (5, 100), (6, 160))
        ]

    return tracks


class ScriptedTracker:
    instances = []

    def __init__(self, **kwargs):
        self.calls = 0
        self.total_calls = 0
        self.resets = 0
        ScriptedTracker.instances.append(self)

    def reset(self):
        self.calls = 0
        self.resets += 1

    def track(self, frame):
        tracks = scene(self.calls / FPS)
        self.calls += 1
        self.total_calls += 1
        return tracks


CONFIG = {
    "normalized_zone": [(0, 0), (0.25, 0), (0.25, 0.5), (0, 0.5)],
    "normalized_line": [(0.5, 0.6), (0.5, 1.0)],
    "frame_stride": 1,
    "loitering": {
        "zone": [(0.7, 0), (1, 0), (1, 0.45), (0.7, 0.45)],
        "duration_seconds": 3,
    },
    "wrong_way": {"allowed_direction": (1, 0)},
    "crowd": {
        "zone": [(0, 0.55), (0.45, 0.55), (0.45, 1), (0, 1)],
        "occupancy_threshold": 2,
        "rapid_increase_count": 3,
        "rapid_window_seconds": 5,
    },
}


class SixFeaturePipelineTests(unittest.TestCase):

    def setUp(self):
        temporary = tempfile.TemporaryDirectory()
        self.addCleanup(temporary.cleanup)
        self.root = Path(temporary.name)
        self.video = self.root / "input.mp4"

        writer = cv2.VideoWriter(
            str(self.video),
            cv2.VideoWriter_fourcc(*"mp4v"),
            FPS,
            (640, 480),
        )

        for _ in range(FRAMES):
            writer.write(np.zeros((480, 640, 3), dtype=np.uint8))

        writer.release()

        ScriptedTracker.instances = []
        patcher = mock.patch.object(module, "ObjectTracker", ScriptedTracker)
        patcher.start()
        self.addCleanup(patcher.stop)

    def analyse(self, pipeline=None, name="out", **overrides):
        pipeline = pipeline or module.VideoAnalysisPipeline(
            **{**CONFIG, **overrides}
        )
        output = self.root / name
        return pipeline, pipeline.run(self.video, output), output

    def test_six_features_one_pass_and_unified_outputs(self):
        with mock.patch.object(
            module, "VideoReader", wraps=module.VideoReader
        ) as reader:
            _, summary, output = self.analyse()

        self.assertEqual(reader.call_count, 1)
        self.assertEqual(len(ScriptedTracker.instances), 1)
        self.assertEqual(ScriptedTracker.instances[0].total_calls, FRAMES)

        self.assertEqual(
            Counter(event["event_type"] for event in summary["events"]),
            Counter({event_type: 1 for event_type in ALL_TYPES}),
        )
        self.assertEqual(
            [event["event_id"] for event in summary["events"]],
            [f"EVT-{index:06d}" for index in range(1, 8)],
        )

        report = json.loads((output / "unified_events.json").read_text())
        self.assertEqual(report["total_events"], 7)
        self.assertTrue(all(report["enabled_features"].values()))

        self.assertEqual(len(list((output / "evidence").glob("*.jpg"))), 7)

        for event in report["events"]:
            path = output / event["evidence"]["image_path"]
            self.assertIsNotNone(cv2.imread(str(path)))

        capture = cv2.VideoCapture(str(output / "unified_analysis.mp4"))
        self.assertEqual(int(capture.get(cv2.CAP_PROP_FRAME_COUNT)), FRAMES)
        capture.release()

        self.assertEqual(len(list(output.glob("*.mp4"))), 1)
        self.assertEqual(len(list(output.glob("*.json"))), 1)

    def test_disabling_each_feature_keeps_the_other_five(self):
        for feature, disabled_types in EVENT_TYPES.items():
            with self.subTest(disabled=feature):
                _, summary, _ = self.analyse(
                    name=feature, enabled_features={feature: False}
                )

                self.assertEqual(
                    set(summary["event_counts"]),
                    ALL_TYPES - disabled_types,
                )
                self.assertEqual(
                    summary["total_events"], 7 - len(disabled_types)
                )

    def test_each_feature_alone(self):
        for feature, expected in EVENT_TYPES.items():
            with self.subTest(feature=feature):
                flags = {
                    name: name == feature
                    for name in module.VideoAnalysisPipeline.FEATURES
                }
                _, summary, _ = self.analyse(
                    name=feature, enabled_features=flags
                )

                self.assertEqual(set(summary["event_counts"]), expected)

    def test_repeated_analysis_starts_fresh(self):
        pipeline, first, output = self.analyse()
        first_events = [
            (e["event_type"], e["track_id"], e["timestamp_seconds"])
            for e in first["events"]
        ]
        (output / "evidence" / "EVT-999999.jpg").write_bytes(b"stale")

        _, second, _ = self.analyse(pipeline=pipeline)

        self.assertEqual(first_events, [
            (e["event_type"], e["track_id"], e["timestamp_seconds"])
            for e in second["events"]
        ])
        self.assertEqual(second["events"][0]["event_id"], "EVT-000001")
        self.assertEqual(ScriptedTracker.instances[0].resets, 2)
        self.assertEqual(len(list((output / "evidence").glob("*.jpg"))), 7)

    def test_original_constructor_runs_only_original_features(self):
        pipeline, summary, _ = self.analyse(
            loitering=None, wrong_way=None, crowd=None
        )

        self.assertEqual(set(summary["event_counts"]), {
            "restricted_zone_intrusion",
            "line_crossing",
            "unattended_object_candidate",
        })
        self.assertIsNone(pipeline.loitering_detector)

    def test_invalid_configuration_fails_before_model_loading(self):
        for overrides in (
            {"enabled_features": {"unknown": True}},
            {"loitering": None, "enabled_features": {"loitering": True}},
            {"normalized_zone": None},
            {"wrong_way": {"allowed_direction": (0, 0)}},
            {"crowd": {**CONFIG["crowd"], "typo": 1}},
        ):
            with self.subTest(overrides=overrides):
                with self.assertRaises((ValueError, TypeError)):
                    module.VideoAnalysisPipeline(**{**CONFIG, **overrides})

        self.assertEqual(ScriptedTracker.instances, [])

    def test_example_configuration_is_valid(self):
        path = (
            Path(module.__file__).resolve().parents[1]
            / "pipeline_config.example.json"
        )
        pipeline = module.VideoAnalysisPipeline(**load_config(path))

        self.assertTrue(all(pipeline.enabled_features.values()))


if __name__ == "__main__":
    unittest.main()
