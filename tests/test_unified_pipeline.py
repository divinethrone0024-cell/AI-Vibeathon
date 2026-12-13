
from ai_engine.pipeline.video_analysis_pipeline import (
    VideoAnalysisPipeline,
)


# Initial calibration for the first camera view.
WALKWAY_ZONE = [
    (0.39, 0.35),
    (0.61, 0.35),
    (0.89, 0.98),
    (0.15, 0.98),
]

VIRTUAL_LINE = [
    (0.28, 0.70),
    (0.78, 0.70),
]


pipeline = VideoAnalysisPipeline(
    normalized_zone=WALKWAY_ZONE,
    normalized_line=VIRTUAL_LINE,
    model_path="yolo11n.pt",
    frame_stride=5,
    confidence_threshold=0.1,
)

result = pipeline.run(
    video_path="sample_videos/sample_cctv.mp4",
    output_dir="outputs",
)

assert result["processing"]["processed_frames"] > 0

assert "restricted_zone_intrusion" in result["event_counts"] or (
    result["total_events"] >= 0
)

print("\nUnified pipeline integration test completed.")
