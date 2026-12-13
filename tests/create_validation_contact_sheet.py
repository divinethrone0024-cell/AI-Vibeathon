
from pathlib import Path
import cv2
import numpy as np

INPUT_DIR = Path("outputs/validation_previews")
OUTPUT_PATH = Path("outputs/validation_contact_sheet.jpg")

CAMERAS = [
    "camera_01",
    "camera_02",
    "camera_03",
    "camera_04",
]

PERCENTAGES = [10, 50, 90]

THUMB_WIDTH = 640
THUMB_HEIGHT = 360
HEADER_HEIGHT = 45

canvas = np.full(
    (
        len(CAMERAS) * (THUMB_HEIGHT + HEADER_HEIGHT),
        len(PERCENTAGES) * THUMB_WIDTH,
        3
    ),
    255,
    dtype=np.uint8
)

for row, camera in enumerate(CAMERAS):
    for col, percentage in enumerate(PERCENTAGES):

        filename = f"{camera}_{percentage}percent.jpg"
        image_path = INPUT_DIR / filename

        if not image_path.exists():
            raise FileNotFoundError(image_path)

        image = cv2.imread(str(image_path))

        if image is None:
            raise ValueError(f"Could not read {image_path}")

        image = cv2.resize(
            image,
            (THUMB_WIDTH, THUMB_HEIGHT)
        )

        x = col * THUMB_WIDTH
        y = row * (THUMB_HEIGHT + HEADER_HEIGHT)

        canvas[y + HEADER_HEIGHT:y + HEADER_HEIGHT + THUMB_HEIGHT,
               x:x + THUMB_WIDTH] = image

        label = f"{camera.upper()} | {percentage}%"

        cv2.putText(
            canvas,
            label,
            (x + 12, y + 30),
            cv2.FONT_HERSHEY_SIMPLEX,
            0.8,
            (0, 0, 0),
            2
        )

OUTPUT_PATH.parent.mkdir(parents=True, exist_ok=True)
cv2.imwrite(str(OUTPUT_PATH), canvas)

print(f"Contact sheet saved: {OUTPUT_PATH}")
