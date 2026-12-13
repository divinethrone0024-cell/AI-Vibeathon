from ai_engine.rules.zone import is_inside_zone
from ai_engine.rules.zone_config import normalized_to_pixel_polygon


class LoiteringDetector:
    """
    Alert when a tracked person stays inside a polygon for too long.

    One alert is emitted per visit. A visit survives short occlusions
    (up to track_timeout_seconds) and brief steps across the boundary
    (up to exit_grace_seconds).
    """

    def __init__(
        self,
        zone,
        duration_seconds=10.0,
        exit_grace_seconds=1.0,
        track_timeout_seconds=5.0,
    ):
        if duration_seconds <= 0:
            raise ValueError("duration_seconds must be positive")

        if exit_grace_seconds < 0 or track_timeout_seconds < 0:
            raise ValueError("Grace and timeout values cannot be negative")

        self.zone = zone
        self.duration_seconds = duration_seconds
        self.exit_grace_seconds = exit_grace_seconds
        self.track_timeout_seconds = track_timeout_seconds

        self.track_states = {}

    @classmethod
    def from_normalized_zone(
        cls, normalized_zone, frame_width, frame_height, **settings
    ):
        pixel_zone = normalized_to_pixel_polygon(
            normalized_zone, frame_width, frame_height
        )

        return cls(zone=pixel_zone, **settings)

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

        # Expire first, so a track returning after a long gap starts over.
        self.cleanup_expired_tracks(timestamp_seconds)

        for obj in tracks:

            if obj["class_name"] != "person":
                continue

            track_id = obj["track_id"]
            x1, y1, x2, y2 = obj["bbox"]
            point = ((x1 + x2) / 2, y2)

            state = self.track_states.get(track_id)

            if not is_inside_zone(point, self.zone):
                if state is not None:
                    state["last_seen"] = timestamp_seconds

                    if (
                        timestamp_seconds - state["last_inside"]
                        > self.exit_grace_seconds
                    ):
                        del self.track_states[track_id]

                continue

            if state is None:
                state = self.track_states[track_id] = {
                    "entered_at": timestamp_seconds,
                    "event_emitted": False,
                }

            state["last_inside"] = timestamp_seconds
            state["last_seen"] = timestamp_seconds

            duration = timestamp_seconds - state["entered_at"]

            if (
                not state["event_emitted"]
                and duration >= self.duration_seconds
            ):
                events.append({
                    "event_type": "loitering",
                    "track_id": track_id,
                    "timestamp_seconds": timestamp_seconds,
                    "dwell_duration_seconds": duration,
                    "reference_point": point,
                })

                state["event_emitted"] = True

        return events
