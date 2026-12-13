import math
from collections import deque

from ai_engine.rules.zone import is_inside_zone
from ai_engine.rules.zone_config import normalized_to_pixel_polygon


class WrongWayDetector:
    """
    Alert when a tracked vehicle moves against the permitted direction.

    Direction is measured from the oldest to the newest point of a
    short trajectory window, and must be wrong on several consecutive
    observations before one alert per track is emitted.
    """

    VEHICLE_CLASSES = {"car", "motorcycle", "bus", "truck"}

    def __init__(
        self,
        allowed_direction,
        frame_width,
        frame_height,
        zone=None,
        history_seconds=2.0,
        min_observations=4,
        min_displacement=0.03,
        angle_threshold_degrees=120.0,
        confirm_observations=3,
        track_timeout_seconds=5.0,
    ):
        """
        Args:
            allowed_direction: (dx, dy) in normalized frame units.
                (1, 0) is rightwards, (0, -1) is upwards.
            zone: optional pixel polygon limiting where the rule applies.
            min_displacement: minimum movement inside the window, as a
                fraction of the frame diagonal.
            angle_threshold_degrees: deviation from the permitted
                direction at or above which movement is wrong-way.
        """
        if (
            len(allowed_direction) != 2
            or not all(math.isfinite(v) for v in allowed_direction)
            or not any(allowed_direction)
        ):
            raise ValueError("allowed_direction must be a non-zero (dx, dy)")

        if history_seconds <= 0:
            raise ValueError("history_seconds must be positive")

        if min_observations < 2 or confirm_observations < 1:
            raise ValueError(
                "min_observations must be >= 2 and "
                "confirm_observations >= 1"
            )

        if min_displacement <= 0:
            raise ValueError("min_displacement must be positive")

        if not 0 < angle_threshold_degrees <= 180:
            raise ValueError("angle_threshold_degrees must be in (0, 180]")

        if track_timeout_seconds < 0:
            raise ValueError("track_timeout_seconds cannot be negative")

        dx = allowed_direction[0] * (frame_width - 1)
        dy = allowed_direction[1] * (frame_height - 1)
        length = math.hypot(dx, dy)

        self.allowed_direction = (dx / length, dy / length)
        self.zone = zone
        self.history_seconds = history_seconds
        self.min_observations = min_observations
        self.min_displacement_pixels = (
            min_displacement * math.hypot(frame_width, frame_height)
        )
        self.angle_threshold_degrees = angle_threshold_degrees
        self.confirm_observations = confirm_observations
        self.track_timeout_seconds = track_timeout_seconds

        self.track_states = {}

    @classmethod
    def from_normalized_config(
        cls,
        allowed_direction,
        frame_width,
        frame_height,
        zone=None,
        **settings,
    ):
        if zone is not None:
            zone = normalized_to_pixel_polygon(
                zone, frame_width, frame_height
            )

        return cls(
            allowed_direction,
            frame_width,
            frame_height,
            zone=zone,
            **settings,
        )

    def cleanup_expired_tracks(self, timestamp_seconds):
        expired_ids = [
            track_id
            for track_id, state in self.track_states.items()
            if timestamp_seconds - state["last_seen"]
            > self.track_timeout_seconds
        ]

        for track_id in expired_ids:
            del self.track_states[track_id]

    def process(self, tracks, timestamp_seconds):
        events = []

        self.cleanup_expired_tracks(timestamp_seconds)

        for obj in tracks:

            if obj["class_name"] not in self.VEHICLE_CLASSES:
                continue

            track_id = obj["track_id"]
            x1, y1, x2, y2 = obj["bbox"]
            point = ((x1 + x2) / 2, y2)

            state = self.track_states.setdefault(track_id, {
                "history": deque(),
                "wrong_count": 0,
                "event_emitted": False,
            })
            state["last_seen"] = timestamp_seconds
            history = state["history"]

            if self.zone is not None and not is_inside_zone(point, self.zone):
                history.clear()
                state["wrong_count"] = 0
                continue

            history.append((timestamp_seconds, point))

            while timestamp_seconds - history[0][0] > self.history_seconds:
                history.popleft()

            if len(history) < self.min_observations:
                state["wrong_count"] = 0
                continue

            start = history[0][1]
            move_x = point[0] - start[0]
            move_y = point[1] - start[1]
            distance = math.hypot(move_x, move_y)

            # Stationary vehicles and bounding-box jitter are ignored.
            if distance < self.min_displacement_pixels:
                state["wrong_count"] = 0
                continue

            cosine = (
                move_x * self.allowed_direction[0]
                + move_y * self.allowed_direction[1]
            ) / distance

            angle = math.degrees(math.acos(max(-1.0, min(1.0, cosine))))

            # The tolerance keeps an exactly opposite path valid at 180.
            if angle < self.angle_threshold_degrees - 1e-6:
                state["wrong_count"] = 0
                continue

            state["wrong_count"] += 1

            if (
                not state["event_emitted"]
                and state["wrong_count"] >= self.confirm_observations
            ):
                events.append({
                    "event_type": "wrong_way_vehicle",
                    "track_id": track_id,
                    "class_name": obj["class_name"],
                    "timestamp_seconds": timestamp_seconds,
                    "deviation_degrees": round(angle, 1),
                    "reference_point": point,
                })

                state["event_emitted"] = True

        return events
