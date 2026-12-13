
import os
import cv2
import json
import numpy as np

from ai_engine.video.video_reader import VideoReader
from ai_engine.tracking.tracker import ObjectTracker
from ai_engine.rules.line_crossing_detector import LineCrossingDetector


# ---------------- CONFIGURATION ----------------

VIDEO_PATH = "sample_videos/sample_cctv.mp4"

OUTPUT_DIR = "outputs"
VIDEO_OUTPUT = os.path.join(OUTPUT_DIR, "line_crossing_video.mp4")
JSON_OUTPUT = os.path.join(OUTPUT_DIR, "line_crossing_events.json")

FRAME_STRIDE = 5

VIRTUAL_LINE = [
    (0.28, 0.70),
    (0.78, 0.70)
]

os.makedirs(OUTPUT_DIR, exist_ok=True)


# ---------------- INITIALIZATION ----------------

reader = VideoReader(
    video_path=VIDEO_PATH,
    frame_stride=FRAME_STRIDE
)

reader.open()

try:
    metadata = reader.get_metadata()
    first_frame_data = next(reader.frames(), None)
finally:
    reader.close()

if first_frame_data is None:
    raise RuntimeError("Could not read video")

height, width = first_frame_data["frame"].shape[:2]

point_a = (
    round(VIRTUAL_LINE[0][0] * (width - 1)),
    round(VIRTUAL_LINE[0][1] * (height - 1))
)

point_b = (
    round(VIRTUAL_LINE[1][0] * (width - 1)),
    round(VIRTUAL_LINE[1][1] * (height - 1))
)

line_detector = LineCrossingDetector(
    line_start=point_a,
    line_end=point_b,
    track_timeout_seconds=5.0
)

tracker = ObjectTracker(
    confidence_threshold=0.1
)

output_fps = metadata["fps"] / FRAME_STRIDE

writer = cv2.VideoWriter(
    VIDEO_OUTPUT,
    cv2.VideoWriter_fourcc(*"mp4v"),
    output_fps,
    (width, height)
)

if not writer.isOpened():
    raise RuntimeError("Could not initialize output video writer")


# ---------------- PROCESS VIDEO ----------------

all_events = []
processed_frames = 0

print("Starting line-crossing detection...")
print("Virtual line:", point_a, "to", point_b)

try:
    with reader:

        for frame_data in reader.frames():

            frame = frame_data["frame"]
            timestamp = frame_data["timestamp_seconds"]

            # 1. Object detection and tracking
            tracks = tracker.track(frame)

            # 2. Line-crossing detection
            events = line_detector.process(
                tracks=tracks,
                timestamp_seconds=timestamp
            )

            all_events.extend(events)

            # 3. Draw virtual line
            cv2.line(
                frame,
                point_a,
                point_b,
                (0, 0, 255),
                3
            )

            # 4. Draw tracked objects
            for obj in tracks:

                if obj["class_name"] != "person":
                    continue

                x1, y1, x2, y2 = map(
                    int,
                    obj["bbox"]
                )

                cv2.rectangle(
                    frame,
                    (x1, y1),
                    (x2, y2),
                    (255, 0, 0),
                    2
                )

                label = f'Person ID: {obj["track_id"]}'

                cv2.putText(
                    frame,
                    label,
                    (x1, max(20, y1 - 8)),
                    cv2.FONT_HERSHEY_SIMPLEX,
                    0.5,
                    (255, 0, 0),
                    2
                )

            # 5. Display crossing alerts
            if events:

                for event in events:
                    print(
                        f'LINE CROSSING | '
                        f'ID: {event["track_id"]} | '
                        f'Direction: {event["direction"]} | '
                        f'Time: {timestamp:.2f}s'
                    )

                cv2.rectangle(
                    frame,
                    (0, 40),
                    (width, 85),
                    (0, 0, 255),
                    -1
                )

                cv2.putText(
                    frame,
                    f"LINE CROSSING: {len(events)}",
                    (10, 70),
                    cv2.FONT_HERSHEY_SIMPLEX,
                    0.6,
                    (255, 255, 255),
                    2
                )

            writer.write(frame)
            processed_frames += 1

            if processed_frames % 10 == 0:
                print(
                    f"Processed: {processed_frames} | "
                    f"Events: {len(all_events)}"
                )

finally:
    writer.release()


# ---------------- EXPORT JSON ----------------

with open(JSON_OUTPUT, "w", encoding="utf-8") as file:

    json.dump(
        {
            "video": VIDEO_PATH,
            "processed_frames": processed_frames,
            "total_line_crossings": len(all_events),
            "events": all_events
        },
        file,
        indent=4
    )


# ---------------- SUMMARY ----------------

print("\n========== PIPELINE SUMMARY ==========")
print("Frames processed:", processed_frames)
print("Line-crossing events:", len(all_events))
print("Video:", VIDEO_OUTPUT)
print("JSON:", JSON_OUTPUT)
print("======================================")
