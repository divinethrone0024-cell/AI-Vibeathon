
from ai_engine.events.event_manager import EventManager


manager = EventManager()

# Simulate events from two different detectors.
sample_events = [
    {
        "event_type": "restricted_zone_intrusion",
        "track_id": 12,
        "timestamp_seconds": 4.5,
        "reference_point": (150, 300),
    },
    {
        "event_type": "line_crossing",
        "track_id": 15,
        "direction": "A_to_B",
        "timestamp_seconds": 4.5,
        "reference_point": (200, 250),
    },
]

# Add events to manager.
recorded = manager.add_events(
    events=sample_events,
    frame_index=135,
    timestamp_seconds=4.5,
)

assert len(recorded) == 2
assert recorded[0]["event_id"] == "EVT-000001"
assert recorded[1]["event_id"] == "EVT-000002"

# Verify event counts.
counts = manager.get_event_counts()

assert counts["restricted_zone_intrusion"] == 1
assert counts["line_crossing"] == 1

# Export JSON.
summary = manager.get_summary(
    source_video="sample_videos/sample_cctv.mp4",
    processed_frames=110,
    frame_stride=5,
)

path = manager.save_json(
    "outputs/event_manager_test.json",
    summary,
)

assert path.exists()

print("Test 1 passed: Events standardized")
print("Test 2 passed: Unique event IDs generated")
print("Test 3 passed: Event counts correct")
print("Test 4 passed: JSON export successful")
print("\nAll EventManager tests passed.")
