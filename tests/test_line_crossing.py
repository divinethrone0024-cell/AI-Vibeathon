
from ai_engine.rules.line_crossing_detector import LineCrossingDetector


def make_track(track_id, x, y):
    return {
        "track_id": track_id,
        "class_name": "person",
        "bbox": [x - 5, y - 10, x + 5, y]
    }


def run_test(name, detector, first, second, expected_events):
    detector.process([first], 0.0)
    events = detector.process([second], 1.0)

    assert len(events) == expected_events, (
        f"{name} failed: expected {expected_events}, got {len(events)}"
    )

    print(f"PASSED: {name}")


def main():
    line_start = (0, 100)
    line_end = (200, 100)

    # Test 1: A person crosses the line.
    detector = LineCrossingDetector(line_start, line_end)
    run_test(
        "Person crosses line",
        detector,
        make_track(1, 100, 80),
        make_track(1, 100, 120),
        1
    )

    # Test 2: Person stays on the same side.
    detector = LineCrossingDetector(line_start, line_end)
    run_test(
        "No crossing on same side",
        detector,
        make_track(2, 100, 70),
        make_track(2, 100, 80),
        0
    )

    # Test 3: Person moves across the infinite line,
    # but outside the finite line segment.
    detector = LineCrossingDetector(line_start, line_end)
    run_test(
        "No event outside finite segment",
        detector,
        make_track(3, 250, 70),
        make_track(3, 250, 120),
        0
    )

    # Test 4: Two different tracks must remain independent.
    detector = LineCrossingDetector(line_start, line_end)
    detector.process([make_track(4, 100, 70)], 0.0)
    detector.process([make_track(5, 100, 120)], 0.0)
    events = detector.process([make_track(4, 100, 120)], 1.0)

    assert len(events) == 1 and events[0]["track_id"] == 4
    print("PASSED: Independent track histories")

    print("\nAll line-crossing logic tests passed!")


if __name__ == "__main__":
    main()
