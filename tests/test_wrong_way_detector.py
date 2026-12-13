import unittest

from ai_engine.rules.wrong_way_detector import WrongWayDetector


def vehicle(x, y=200, track_id=1, class_name="car"):
    return {
        "track_id": track_id,
        "class_name": class_name,
        "bbox": [x - 30, y - 30, x + 30, y],
    }


def make_detector(**settings):
    # Permitted direction is left to right.
    return WrongWayDetector((1, 0), 640, 480, **settings)


def drive(detector, positions, step=0.25, start=0.0, **kwargs):
    events = []

    for index, position in enumerate(positions):
        tracks = [] if position is None else [vehicle(position, **kwargs)]
        events.extend(detector.process(tracks, start + index * step))

    return events


LEFTWARD = list(range(600, 200, -20))
RIGHTWARD = list(range(100, 500, 20))


class WrongWayDetectorTests(unittest.TestCase):

    def test_every_vehicle_class_alerts_exactly_once(self):
        for class_name in ("car", "motorcycle", "bus", "truck"):
            with self.subTest(class_name=class_name):
                events = drive(
                    make_detector(), LEFTWARD, class_name=class_name
                )

                self.assertEqual(len(events), 1)
                self.assertEqual(events[0]["event_type"], "wrong_way_vehicle")
                self.assertEqual(events[0]["class_name"], class_name)
                self.assertEqual(events[0]["deviation_degrees"], 180.0)

    def test_permitted_and_crossing_movement_do_not_alert(self):
        self.assertEqual(drive(make_detector(), RIGHTWARD), [])

        detector = make_detector()
        events = []

        for index in range(15):
            events += detector.process(
                [vehicle(300, y=100 + index * 20)], index * 0.25
            )

        self.assertEqual(events, [])

    def test_persons_and_jittering_parked_vehicle_do_not_alert(self):
        self.assertEqual(
            drive(make_detector(), LEFTWARD, class_name="person"), []
        )
        self.assertEqual(drive(make_detector(), [300, 295, 303, 297] * 10), [])

    def test_single_bad_box_does_not_alert(self):
        positions = [300, 300, 300, 300, 240, 300, 300, 300]

        self.assertEqual(drive(make_detector(), positions), [])

    def test_short_occlusion_is_tolerated(self):
        positions = LEFTWARD[:4] + [None, None] + LEFTWARD[6:]

        self.assertEqual(len(drive(make_detector(), positions)), 1)

    def test_expired_track_state_is_removed(self):
        detector = make_detector(track_timeout_seconds=3)
        drive(detector, LEFTWARD)
        self.assertIn(1, detector.track_states)

        detector.process([], 100)
        self.assertEqual(detector.track_states, {})

    def test_zone_limits_the_rule(self):
        zone = [(0, 0), (639, 0), (639, 100), (0, 100)]

        self.assertEqual(drive(make_detector(zone=zone), LEFTWARD), [])
        self.assertEqual(
            len(drive(make_detector(zone=zone), LEFTWARD, y=50)), 1
        )

    def test_direction_is_configurable(self):
        detector = WrongWayDetector((-1, 0), 640, 480)

        self.assertEqual(drive(detector, LEFTWARD), [])
        self.assertEqual(
            len(drive(WrongWayDetector((-1, 0), 640, 480), RIGHTWARD)), 1
        )

    def test_normalized_config_and_validation(self):
        detector = WrongWayDetector.from_normalized_config(
            (0, 2), 101, 101, zone=[(0, 0), (1, 0), (1, 1)]
        )
        self.assertEqual(detector.allowed_direction, (0.0, 1.0))
        self.assertEqual(detector.zone, [(0, 0), (100, 0), (100, 100)])

        for bad in (
            {"allowed_direction": (0, 0)},
            {"angle_threshold_degrees": 0},
            {"min_observations": 1},
        ):
            settings = {"allowed_direction": (1, 0), **bad}

            with self.subTest(bad=bad), self.assertRaises(ValueError):
                WrongWayDetector(
                    frame_width=640, frame_height=480, **settings
                )


if __name__ == "__main__":
    unittest.main()
