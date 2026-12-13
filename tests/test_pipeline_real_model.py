"""
Unified pipeline with the real YOLO11n model and ByteTrack.

The input is generated from the bus.jpg image bundled with Ultralytics,
sliding to the right. Skipped when yolo11n.pt is not in the project root.
"""

import tempfile
import unittest
from pathlib import Path

import cv2
import numpy as np
import ultralytics

from ai_engine.pipeline.video_analysis_pipeline import VideoAnalysisPipeline


MODEL = Path(__file__).resolve().parents[1] / "yolo11n.pt"
IMAGE = Path(ultralytics.__file__).parent / "assets" / "bus.jpg"
FRAMES = 60

FULL_FRAME = [(0, 0), (1, 0), (1, 1), (0, 1)]


@unittest.skipUnless(MODEL.exists() and IMAGE.exists(), "model not available")
class RealModelPipelineTests(unittest.TestCase):

    def test_new_features_and_tracker_reset(self):
        with tempfile.TemporaryDirectory() as directory:
            video = Path(directory) / "moving.mp4"
            picture = cv2.resize(cv2.imread(str(IMAGE)), (270, 360))

            writer = cv2.VideoWriter(
                str(video), cv2.VideoWriter_fourcc(*"mp4v"), 10, (640, 480)
            )

            for index in range(FRAMES):
                frame = np.full((480, 640, 3), 114, dtype=np.uint8)
                x = index * 6
                frame[60:420, x:x + 270] = picture
                writer.write(frame)

            writer.release()

            pipeline = VideoAnalysisPipeline(
                normalized_zone=FULL_FRAME,
                normalized_line=[(0.5, 0), (0.5, 1)],
                model_path=str(MODEL),
                frame_stride=1,
                loitering={"zone": FULL_FRAME, "duration_seconds": 2},
                wrong_way={"allowed_direction": (-1, 0)},
                crowd={"zone": FULL_FRAME, "occupancy_threshold": 1},
            )

            runs = [
                pipeline.run(video, Path(directory) / f"run{index}")
                for index in range(2)
            ]

        signatures = [
            [
                (e["event_type"], e["track_id"], e["timestamp_seconds"])
                for e in summary["events"]
            ]
            for summary in runs
        ]

        for event_type in (
            "loitering", "wrong_way_vehicle", "crowd_density_exceeded"
        ):
            self.assertIn(event_type, runs[0]["event_counts"])

        # Same IDs and events: no tracker or rule state leaked across runs.
        self.assertEqual(signatures[0], signatures[1])

        keys = [(kind, track_id) for kind, track_id, _ in signatures[0]]
        self.assertEqual(len(keys), len(set(keys)))


if __name__ == "__main__":
    unittest.main()
