
from pathlib import Path
import cv2

VIDEO_DIR = Path("sample_videos/validation")
OUTPUT_DIR = Path("outputs/validation_previews")

OUTPUT_DIR.mkdir(parents=True, exist_ok=True)

SUPPORTED_EXTENSIONS = {".mp4", ".avi", ".mkv", ".mov"}

video_files = sorted(
    file for file in VIDEO_DIR.iterdir()
    if file.is_file() and file.suffix.lower() in SUPPORTED_EXTENSIONS
)

if not video_files:
    raise FileNotFoundError(
        f"No supported videos found in {VIDEO_DIR.resolve()}"
    )

print(f"\nFound {len(video_files)} videos")

for video_path in video_files:
    print("\n" + "=" * 55)
    print(f"VIDEO: {video_path.name}")

    cap = cv2.VideoCapture(str(video_path))

    if not cap.isOpened():
        print("ERROR: Could not open video")
        cap.release()
        continue

    width = int(cap.get(cv2.CAP_PROP_FRAME_WIDTH))
    height = int(cap.get(cv2.CAP_PROP_FRAME_HEIGHT))
    fps = cap.get(cv2.CAP_PROP_FPS)
    total_frames = int(cap.get(cv2.CAP_PROP_FRAME_COUNT))

    duration = total_frames / fps if fps > 0 else 0
    aspect_ratio = width / height if height else 0

    print(f"Resolution:     {width} x {height}")
    print(f"FPS:            {fps:.2f}")
    print(f"Total frames:   {total_frames}")
    print(f"Duration:       {duration:.2f} seconds")
    print(f"Aspect ratio:   {aspect_ratio:.3f}")

    # Extract representative frames at 10%, 50%, and 90%.
    for percentage in (10, 50, 90):
        frame_index = int(total_frames * percentage / 100)

        cap.set(cv2.CAP_PROP_POS_FRAMES, frame_index)
        success, frame = cap.read()

        if not success:
            print(f"Could not extract frame at {percentage}%")
            continue

        output_name = (
            f"{video_path.stem}_{percentage}percent.jpg"
        )

        output_path = OUTPUT_DIR / output_name

        cv2.imwrite(str(output_path), frame)

        print(f"Preview saved: {output_path}")

    cap.release()

print("\nVIDEO INSPECTION COMPLETE")
