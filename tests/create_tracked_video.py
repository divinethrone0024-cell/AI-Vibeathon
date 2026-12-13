
import cv2
from pathlib import Path

from ai_engine.video.video_reader import VideoReader
from ai_engine.tracking.tracker import ObjectTracker


VIDEO_PATH = "sample_videos/sample_cctv.mp4"
OUTPUT_PATH = "outputs/tracked_video.mp4"

FRAME_STRIDE = 5

# Initialize tracker
tracker = ObjectTracker()

# Create output directory
Path("outputs").mkdir(exist_ok=True)

with VideoReader(
    VIDEO_PATH,
    frame_stride=FRAME_STRIDE
) as reader:

    metadata = reader.get_metadata()

    output_fps = metadata["fps"] / FRAME_STRIDE

    writer = None
    total_frames = 0

    try:
        for frame_data in reader.frames():

            frame = frame_data["frame"]

            # Get tracked objects
            tracks = tracker.track(frame)

            # Draw bounding boxes and labels
            for obj in tracks:

                x1, y1, x2, y2 = map(
                    int, obj["bbox"]
                )

                track_id = obj["track_id"]
                class_name = obj["class_name"]
                confidence = obj["confidence"]

                label = (
                    f"ID:{track_id} "
                    f"{class_name} "
                    f"{confidence:.2f}"
                )

                cv2.rectangle(
                    frame,
                    (x1, y1),
                    (x2, y2),
                    (0, 255, 0),
                    2
                )

                cv2.putText(
                    frame,
                    label,
                    (x1, max(y1 - 10, 20)),
                    cv2.FONT_HERSHEY_SIMPLEX,
                    0.5,
                    (0, 255, 0),
                    2
                )

            # Initialize video writer once
            if writer is None:

                height, width = frame.shape[:2]

                fourcc = cv2.VideoWriter_fourcc(
                    *"mp4v"
                )

                writer = cv2.VideoWriter(
                    OUTPUT_PATH,
                    fourcc,
                    output_fps,
                    (width, height)
                )

                if not writer.isOpened():
                    raise RuntimeError(
                        "Could not create output video"
                    )

            # Write annotated frame
            writer.write(frame)

            total_frames += 1

            if total_frames % 10 == 0:
                print(
                    f"Processed: {total_frames} frames"
                )

    finally:
        if writer is not None:
            writer.release()

print("\nTracking video generated!")
print("Output:", OUTPUT_PATH)
print("Frames:", total_frames)
