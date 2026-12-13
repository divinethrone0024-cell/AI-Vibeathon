
from ai_engine.rules.intrusion_detector import IntrusionDetector


normalized_zone = [
    (0.18, 0.21),
    (0.78, 0.21),
    (0.78, 0.65),
    (0.18, 0.65)
]

detector = IntrusionDetector.from_normalized_zone(
    normalized_zone=normalized_zone,
    frame_width=270,
    frame_height=480
)

print("Converted zone:", detector.restricted_zone)

person_outside = {
    "track_id": 3,
    "class_name": "person",
    "bbox": [5, 20, 30, 80]
}

person_inside = {
    "track_id": 3,
    "class_name": "person",
    "bbox": [100, 150, 140, 250]
}

# Person initially outside
events = detector.process([person_outside], 0)
print("Frame 0 events:", len(events))

# Person enters
events = detector.process([person_inside], 1)
print("Frame 1 events:", len(events))

assert len(events) == 1

print("\nZone integration test passed!")
