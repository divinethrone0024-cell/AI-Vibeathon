import os
import cv2
import json

from ai_engine.video.video_reader import VideoReader
from ai_engine.tracking.tracker import ObjectTracker
from ai_engine.rules.intrusion_detector import IntrusionDetector


# ---------------- CONFIGURATION ----------------

VIDEO_PATH = "sample_videos/sample_cctv.mp4"

OUTPUT_DIR = "outputs"
VIDEO_OUTPUT = os.path.join(OUTPUT_DIR, "intrusion_detection.mp4")
JSON_OUTPUT = os.path.join(OUTPUT_DIR, "intrusion_events.json")

FRAME_STRIDE = 5

WALKWAY_ZONE = [
    (0.39, 0.35),
    (0.61, 0.35),
    (0.89, 0.98),
    (0.15, 0.98)
]

os.makedirs(OUTPUT_DIR, exist_ok=True)


# ---------------- INITIALIZE MODULES ----------------

reader = VideoReader(
    video_path=VIDEO_PATH,
    frame_stride=FRAME_STRIDE
)

tracker = ObjectTracker(
    confidence_threshold=0.1
)

# Read the first frame to determine actual processed dimensions.
# Metadata is also captured here, while the reader is still open.
reader.open()

metadata = reader.get_metadata()

first_frame_data = next(reader.frames(), None)

if first_frame_data is None:
    reader.close()
    raise RuntimeError("Video contains no readable frames")

first_frame = first_frame_data["frame"]

height, width = first_frame.shape[:2]

reader.close()

intrusion_detector = IntrusionDetector.from_normalized_zone(
    normalized_zone=WALKWAY_ZONE,
    frame_width=width,
    frame_height=height
)

polygon = cv2.convexHull(
    cv2.UMat(
        __import__("numpy").array(
            intrusion_detector.restricted_zone,
            dtype="int32"
        )
    )
).get()

# ---------------- VIDEO PROCESSING ----------------

output_fps = metadata["fps"] / FRAME_STRIDE

writer = cv2.VideoWriter(
    VIDEO_OUTPUT,
    cv2.VideoWriter_fourcc(*"mp4v"),
    output_fps,
    (width, height)
)

all_events = []
processed_frames = 0

print("Starting intrusion detection...")
print("Frame dimensions:", width, "x", height)

try:
    with reader:
        for frame_data in reader.frames():

            frame = frame_data["frame"]
            timestamp = frame_data["timestamp_seconds"]
            frame_index = frame_data["frame_index"]

            # 1. Detect and track objects
            tracks = tracker.track(frame)

            # 2. Check restricted-zone intrusion
            events = intrusion_detector.process(
                tracks=tracks,
                timestamp_seconds=timestamp
            )

            all_events.extend(events)

            # 3. Draw restricted zone
            cv2.polylines(
                frame,
                [polygon],
                True,
                (0, 255, 0),
                2
            )

            # 4. Draw tracked objects
            for obj in tracks:
                x1, y1, x2, y2 = map(
                    int,
                    obj["bbox"]
                )

                label = (
                    f'{obj["class_name"]} '
                    f'ID:{obj["track_id"]}'
                )

                cv2.rectangle(
                    frame,
                    (x1, y1),
                    (x2, y2),
                    (255, 0, 0),
                    2
                )

                cv2.putText(
                    frame,
                    label,
                    (x1, max(20, y1 - 8)),
                    cv2.FONT_HERSHEY_SIMPLEX,
                    0.5,
                    (255, 0, 0),
                    2
                )

            # 5. Display newly generated events
            for event in events:
                print(
                    f'INTRUSION | Track ID: {event["track_id"]} '
                    f'| Timestamp: {timestamp:.2f}s'
                )

            # 6. Draw intrusion alert on video
            if events:
                cv2.rectangle(
                    frame,
                    (0, 40),
                    (width, 85),
                    (0, 0, 255),
                    -1
                )

                cv2.putText(
                    frame,
                    f"INTRUSION DETECTED: {len(events)}",
                    (10, 70),
                    cv2.FONT_HERSHEY_SIMPLEX,
                    0.65,
                    (255, 255, 255),
                    2
                )

            cv2.putText(
                frame,
                f"Timestamp: {timestamp:.2f}s",
                (10, 25),
                cv2.FONT_HERSHEY_SIMPLEX,
                0.6,
                (0, 0, 255),
                2
            )

            writer.write(frame)
            processed_frames += 1

            if processed_frames % 10 == 0:
                print(
                    f"Processed {processed_frames} frames | "
                    f"Events: {len(all_events)}"
                )

finally:
    writer.release()

# ---------------- EXPORT EVENTS ----------------

with open(JSON_OUTPUT, "w", encoding="utf-8") as file:
    json.dump(
        {
            "video": VIDEO_PATH,
            "processed_frames": processed_frames,
            "total_intrusion_events": len(all_events),
            "events": all_events
        },
        file,
        indent=4
    )

print("\n========== PIPELINE SUMMARY ==========")
print("Frames processed:", processed_frames)
print("Intrusion events:", len(all_events))
print("Annotated video:", VIDEO_OUTPUT)
print("Event JSON:", JSON_OUTPUT)
print("======================================")
