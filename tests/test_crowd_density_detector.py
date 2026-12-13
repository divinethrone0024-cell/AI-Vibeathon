import unittest

from ai_engine.rules.crowd_density_detector import CrowdDensityDetector


ZONE = [(0, 0), (400, 0), (400, 400), (0, 400)]


def people(*track_ids, x=None):
    return [
        {
            "track_id": track_id,
            "class_name": "person",
            "bbox": [
                (x or 20 * track_id) - 5, 100,
                (x or 20 * track_id) + 5, 200,
            ],
        }
        for track_id in track_ids
    ]


def make_detector(**settings):
    options = {
        "occupancy_threshold": 3,
        "rapid_increase_count": 100,
        "rapid_window_seconds": 5,
        "confirm_seconds": 1,
        "occlusion_grace_seconds": 1,
        "clear_seconds": 2,
        **settings,
    }

    return CrowdDensityDetector(ZONE, **options)


def run(detector, start, stop, tracks):
    """Feed the same tracks every 0.5 s for start <= t < stop."""
    events = []

    for index in range(int(start * 2), int(stop * 2)):
        events.extend(detector.process(tracks, index / 2))

    return events


def types(events):
    return [event["event_type"] for event in events]


class CrowdDensityDetectorTests(unittest.TestCase):

    def test_threshold_exceeded_alerts_once(self):
        events = run(make_detector(), 0, 20, people(1, 2, 3, 4))

        self.assertEqual(types(events), ["crowd_density_exceeded"])
        self.assertEqual(events[0]["person_count"], 4)
        self.assertEqual(events[0]["timestamp_seconds"], 1.0)
        self.assertNotIn("track_id", events[0])

    def test_at_threshold_outside_and_non_person_do_not_alert(self):
        self.assertEqual(run(make_detector(), 0, 10, people(1, 2, 3)), [])
        self.assertEqual(
            run(make_detector(), 0, 10, people(1, 2, 3, 4, x=900)), []
        )

        cars = [{**obj, "class_name": "car"} for obj in people(1, 2, 3, 4)]
        self.assertEqual(run(make_detector(), 0, 10, cars), [])

    def test_short_spikes_are_ignored(self):
        for spike_end in (3.5, 4.0):  # one and two observations
            with self.subTest(spike_end=spike_end):
                detector = make_detector(rapid_increase_count=3)
                events = run(detector, 0, 3, people(1))
                events += run(detector, 3, spike_end, people(1, 2, 3, 4, 5))
                events += run(detector, spike_end, 10, people(1))

                self.assertEqual(events, [])

    def test_rapid_increase_alerts_once(self):
        detector = make_detector(
            occupancy_threshold=50, rapid_increase_count=3
        )
        events = run(detector, 0, 3, people(1))
        events += run(detector, 3, 20, people(1, 2, 3, 4))

        self.assertEqual(types(events), ["rapid_gathering"])
        self.assertEqual(events[0]["baseline_count"], 1)
        self.assertEqual(events[0]["increase"], 3)

    def test_slow_increase_does_not_alert(self):
        detector = make_detector(
            occupancy_threshold=50, rapid_increase_count=3
        )
        events = []

        for step in range(1, 7):
            events += run(
                detector, step * 6, (step + 1) * 6,
                people(*range(1, step + 1)),
            )

        self.assertEqual(events, [])

    def test_occlusion_grace_prevents_duplicate(self):
        detector = make_detector()
        events = run(detector, 0, 4, people(1, 2, 3, 4))
        events += run(detector, 4, 5, people(1, 2))
        self.assertEqual(detector.current_count, 4)
        events += run(detector, 5, 10, people(1, 2, 3, 4))

        self.assertEqual(types(events), ["crowd_density_exceeded"])

    def test_alert_rearms_only_after_sustained_clearance(self):
        detector = make_detector()
        crowd = people(1, 2, 3, 4)

        events = run(detector, 0, 4, crowd)
        events += run(detector, 4, 6.5, people(1))
        events += run(detector, 6.5, 10, crowd)
        self.assertEqual(len(events), 1)

        events += run(detector, 10, 16, people(1))
        events += run(detector, 16, 20, crowd)
        self.assertEqual(len(events), 2)

    def test_expired_and_departed_tracks_are_removed(self):
        detector = make_detector()
        run(detector, 0, 1.5, people(1, 2))
        self.assertEqual(detector.current_count, 2)

        detector.process(people(1, x=900), 1.5)
        self.assertEqual(set(detector.track_last_inside), {2})

        detector.process([], 2.5)
        self.assertEqual(detector.track_last_inside, {})
        self.assertEqual(detector.track_first_inside, {})
        self.assertEqual(detector.current_count, 0)

    def test_history_stays_bounded(self):
        detector = make_detector()
        run(detector, 0, 500, people(1))

        self.assertLessEqual(len(detector.count_samples), 3)
        self.assertLessEqual(len(detector.sustained_history), 11)

    def test_normalized_zone_and_validation(self):
        detector = CrowdDensityDetector.from_normalized_zone(
            [(0, 0), (1, 0), (1, 1)], 101, 101
        )
        self.assertEqual(detector.zone, [(0, 0), (100, 0), (100, 100)])

        for bad in (
            {"rapid_increase_count": 0},
            {"rapid_window_seconds": 0},
            {"clear_seconds": -1},
        ):
            with self.subTest(bad=bad), self.assertRaises(ValueError):
                make_detector(**bad)


if __name__ == "__main__":
    unittest.main()
