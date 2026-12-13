
import math


class UnattendedObjectDetector:

    OBJECT_CLASSES = {
        "backpack",
        "handbag",
        "suitcase"
    }

    def __init__(
        self,
        stationary_seconds=10.0,
        no_person_seconds=5.0,
        proximity_radius=100.0,
        movement_threshold=20.0,
        track_timeout_seconds=5.0
    ):

        self.stationary_seconds = stationary_seconds
        self.no_person_seconds = no_person_seconds
        self.proximity_radius = proximity_radius
        self.movement_threshold = movement_threshold
        self.track_timeout_seconds = track_timeout_seconds

        self.object_states = {}

    @staticmethod
    def get_center(bbox):
        x1, y1, x2, y2 = bbox

        return (
            (x1 + x2) / 2,
            (y1 + y2) / 2
        )

    @staticmethod
    def distance(point_a, point_b):

        return math.hypot(
            point_a[0] - point_b[0],
            point_a[1] - point_b[1]
        )

    def cleanup_expired_tracks(self, timestamp_seconds):

        expired_ids = [
            track_id
            for track_id, state in self.object_states.items()
            if timestamp_seconds - state["last_seen"]
            > self.track_timeout_seconds
        ]

        for track_id in expired_ids:
            self.object_states.pop(track_id, None)

    def process(self, tracks, timestamp_seconds):

        events = []

        persons = [
            obj for obj in tracks
            if obj["class_name"] == "person"
        ]

        objects = [
            obj for obj in tracks
            if obj["class_name"] in self.OBJECT_CLASSES
        ]

        for obj in objects:

            track_id = obj["track_id"]
            object_class = obj["class_name"]

            current_position = self.get_center(obj["bbox"])

            nearby_person = any(
                self.distance(
                    current_position,
                    self.get_center(person["bbox"])
                ) <= self.proximity_radius
                for person in persons
            )

            state = self.object_states.get(track_id)

            # Initialize a newly observed object
            if state is None:

                self.object_states[track_id] = {
                    "class_name": object_class,
                    "anchor_position": current_position,
                    "stationary_since": timestamp_seconds,
                    "last_person_nearby": (
                        timestamp_seconds if nearby_person
                        else timestamp_seconds
                    ),
                    "last_seen": timestamp_seconds,
                    "event_emitted": False
                }

                continue

            # Update last observation time
            state["last_seen"] = timestamp_seconds

            # Check whether the object has moved
            displacement = self.distance(
                current_position,
                state["anchor_position"]
            )

            if displacement > self.movement_threshold:

                state["anchor_position"] = current_position
                state["stationary_since"] = timestamp_seconds
                state["event_emitted"] = False

            # Remember the most recent nearby-person observation
            if nearby_person:
                state["last_person_nearby"] = timestamp_seconds
                state["event_emitted"] = False

            stationary_duration = (
                timestamp_seconds - state["stationary_since"]
            )

            time_without_nearby_person = (
                timestamp_seconds - state["last_person_nearby"]
            )

            # Generate one candidate event per stationary period
            if (
                not state["event_emitted"]
                and stationary_duration >= self.stationary_seconds
                and time_without_nearby_person >= self.no_person_seconds
            ):

                events.append({
                    "event_type": "unattended_object_candidate",
                    "track_id": track_id,
                    "class_name": object_class,
                    "timestamp_seconds": timestamp_seconds,
                    "stationary_duration_seconds": stationary_duration,
                    "reference_point": current_position
                })

                state["event_emitted"] = True

        self.cleanup_expired_tracks(timestamp_seconds)

        return events
