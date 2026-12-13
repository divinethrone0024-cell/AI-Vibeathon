
from ai_engine.rules.line_crossing_detector import LineCrossingDetector

detector = LineCrossingDetector(
    line_start=(100, 0),
    line_end=(100, 200),
    track_timeout_seconds=5.0
)

person = {
    "track_id": 7,
    "class_name": "person",
    "bbox": [60, 50, 80, 100]
}

# Track first appears
detector.process([person], 0)

assert 7 in detector.track_sides
assert 7 in detector.previous_points
assert 7 in detector.last_seen

print("Test 1 passed: Track history created")

# Person temporarily disappears
detector.process([], 3)

assert 7 in detector.track_sides

print("Test 2 passed: Track retained before timeout")

# Exactly five seconds: still retained
detector.process([], 5)

assert 7 in detector.track_sides

print("Test 3 passed: Track retained at timeout boundary")

# More than five seconds: removed
detector.process([], 5.1)

assert 7 not in detector.track_sides
assert 7 not in detector.previous_points
assert 7 not in detector.last_seen

print("Test 4 passed: Expired track history removed")

print("\nAll track cleanup tests passed!")
