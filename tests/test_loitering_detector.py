import unittest

from ai_engine.rules.loitering_detector import LoiteringDetector


ZONE = [(100, 100), (300, 100), (300, 300), (100, 300)]


def person(track_id=1, x=200, y=200, class_name="person"):
    return {
        "track_id": track_id,
        "class_name": class_name,
        "bbox": [x - 10, y - 40, x + 10, y],
    }


def make_detector():
    return LoiteringDetector(
        ZONE,
        duration_seconds=5,
        exit_grace_seconds=1,
        track_timeout_seconds=3,
    )


def run(detector, observations):
    """observations: iterable of (timestamp, tracks)."""
    events = []

    for timestamp, tracks in observations:
        events.extend(detector.process(tracks, timestamp))

    return events


class LoiteringDetectorTests(unittest.TestCase):

    def test_alerts_once_after_duration(self):
        events = run(make_detector(), [(t, [person()]) for t in range(20)])

        self.assertEqual(len(events), 1)
        self.assertEqual(events[0]["event_type"], "loitering")
        self.assertEqual(events[0]["timestamp_seconds"], 5)
        self.assertEqual(events[0]["dwell_duration_seconds"], 5)

    def test_short_stay_outside_person_and_non_person_do_not_alert(self):
        self.assertEqual(
            run(make_detector(), [(t, [person()]) for t in range(5)]), []
        )
        self.assertEqual(
            run(make_detector(), [(t, [person(x=500)]) for t in range(20)]),
            [],
        )
        self.assertEqual(
            run(
                make_detector(),
                [(t, [person(class_name="car")]) for t in range(20)],
            ),
            [],
        )

    def test_temporary_occlusion_keeps_timer(self):
        events = run(make_detector(), [
            (0, [person()]), (1, [person()]), (2, []), (3, []),
            (4, [person()]), (5, [person()]),
        ])

        self.assertEqual([e["timestamp_seconds"] for e in events], [5])

    def test_long_disappearance_restarts_timer(self):
        detector = make_detector()
        events = run(detector, [
            (0, [person()]), (2, [person()]), (6, [person()]),
            (8, [person()]),
        ])

        self.assertEqual(events, [])
        self.assertEqual(detector.track_states[1]["entered_at"], 6)

    def test_boundary_jitter_does_not_reset_or_duplicate(self):
        outside = person(x=305)
        observations = [
            (t / 2, [outside if t % 4 == 3 else person()]) for t in range(40)
        ]

        self.assertEqual(len(run(make_detector(), observations)), 1)

    def test_leaving_and_returning_is_a_new_visit(self):
        observations = [(t, [person()]) for t in range(7)]
        observations += [(t, [person(x=500)]) for t in range(7, 10)]
        observations += [(t, [person()]) for t in range(10, 17)]

        events = run(make_detector(), observations)

        self.assertEqual([e["timestamp_seconds"] for e in events], [5, 15])

    def test_tracks_are_independent_and_cleaned_up(self):
        detector = make_detector()
        run(detector, [(0, [person(1), person(2, x=150)])])
        self.assertEqual(set(detector.track_states), {1, 2})

        detector.process([], 3)
        self.assertEqual(set(detector.track_states), {1, 2})

        detector.process([], 3.1)
        self.assertEqual(detector.track_states, {})

    def test_normalized_zone_and_validation(self):
        detector = LoiteringDetector.from_normalized_zone(
            [(0, 0), (1, 0), (1, 1)], 101, 201
        )
        self.assertEqual(detector.zone, [(0, 0), (100, 0), (100, 200)])

        with self.assertRaises(ValueError):
            LoiteringDetector(ZONE, duration_seconds=0)

        with self.assertRaises(ValueError):
            LoiteringDetector.from_normalized_zone(
                [(0, 0), (2, 0), (1, 1)], 100, 100
            )


if __name__ == "__main__":
    unittest.main()
