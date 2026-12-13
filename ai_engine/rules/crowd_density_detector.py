from collections import deque

from ai_engine.rules.zone import is_inside_zone
from ai_engine.rules.zone_config import normalized_to_pixel_polygon


class CrowdDensityDetector:
    """
    Count tracked people inside a polygon and raise two kinds of alert:

    - crowd_density_exceeded: occupancy is above occupancy_threshold.
    - rapid_gathering: occupancy rose by at least rapid_increase_count
      within rapid_window_seconds.

    Both use the "sustained" count (the lowest count over the last
    confirm_seconds), so short flickers do not raise alerts. A missing
    person stays counted for occlusion_grace_seconds, but only if they
    had already been seen inside for at least confirm_seconds.
    """

    def __init__(
        self,
        zone,
        occupancy_threshold=10,
        rapid_increase_count=5,
        rapid_window_seconds=10.0,
        confirm_seconds=1.0,
        occlusion_grace_seconds=1.0,
        clear_seconds=3.0,
    ):
        if occupancy_threshold < 0:
            raise ValueError("occupancy_threshold cannot be negative")

        if rapid_increase_count < 1:
            raise ValueError("rapid_increase_count must be at least 1")

        if rapid_window_seconds <= 0:
            raise ValueError("rapid_window_seconds must be positive")

        if min(confirm_seconds, occlusion_grace_seconds, clear_seconds) < 0:
            raise ValueError("Time settings cannot be negative")

        self.zone = zone
        self.occupancy_threshold = occupancy_threshold
        self.rapid_increase_count = rapid_increase_count
        self.rapid_window_seconds = rapid_window_seconds
        self.confirm_seconds = confirm_seconds
        self.occlusion_grace_seconds = occlusion_grace_seconds
        self.clear_seconds = clear_seconds

        centroid_x = sum(x for x, _ in zone) / len(zone)
        centroid_y = sum(y for _, y in zone) / len(zone)
        self.reference_point = (centroid_x, centroid_y)

        self.current_count = 0
        self.track_first_inside = {}
        self.track_last_inside = {}
        self.count_samples = deque()
        self.sustained_history = deque()

        self.density_active = False
        self.density_below_since = None
        self.rapid_active = False
        self.rapid_below_since = None

    @classmethod
    def from_normalized_zone(
        cls, normalized_zone, frame_width, frame_height, **settings
    ):
        pixel_zone = normalized_to_pixel_polygon(
            normalized_zone, frame_width, frame_height
        )

        return cls(zone=pixel_zone, **settings)

    def _is_held(self, track_id, last_seen, timestamp_seconds):
        """Should this track still be counted?"""
        missing = timestamp_seconds - last_seen

        if missing == 0:
            return True

        established = (
            last_seen - self.track_first_inside[track_id]
            >= self.confirm_seconds - 1e-9
        )

        return established and missing <= self.occlusion_grace_seconds

    def _update_count(self, tracks, timestamp_seconds):
        for obj in tracks:

            if obj["class_name"] != "person":
                continue

            x1, y1, x2, y2 = obj["bbox"]

            if is_inside_zone(((x1 + x2) / 2, y2), self.zone):
                self.track_first_inside.setdefault(
                    obj["track_id"], timestamp_seconds
                )
                self.track_last_inside[obj["track_id"]] = timestamp_seconds
            else:
                # Visibly left the zone: stop counting immediately.
                self.track_last_inside.pop(obj["track_id"], None)

        # Briefly occluded people stay counted during the grace period.
        self.track_last_inside = {
            track_id: seen
            for track_id, seen in self.track_last_inside.items()
            if self._is_held(track_id, seen, timestamp_seconds)
        }
        self.track_first_inside = {
            track_id: self.track_first_inside[track_id]
            for track_id in self.track_last_inside
        }

        self.current_count = len(self.track_last_inside)

    def _sustained_count(self, timestamp_seconds):
        """Lowest count over the confirmation period, or None if too early."""
        samples = self.count_samples
        samples.append((timestamp_seconds, self.current_count))
        cutoff = timestamp_seconds - self.confirm_seconds + 1e-9

        # Keep one sample at or before the cutoff to cover the whole period.
        while len(samples) > 1 and samples[1][0] <= cutoff:
            samples.popleft()

        if samples[0][0] > cutoff:
            return None

        return min(count for _, count in samples)

    def _rearm(self, below, below_since, timestamp_seconds):
        """Return (still_active, below_since) for an active alert."""
        if not below:
            return True, None

        if below_since is None:
            below_since = timestamp_seconds

        if timestamp_seconds - below_since >= self.clear_seconds:
            return False, None

        return True, below_since

    def _event(self, event_type, timestamp_seconds, **details):
        return {
            "event_type": event_type,
            "timestamp_seconds": timestamp_seconds,
            "reference_point": self.reference_point,
            **details,
        }

    def process(self, tracks, timestamp_seconds):
        events = []

        self._update_count(tracks, timestamp_seconds)
        sustained = self._sustained_count(timestamp_seconds)

        if sustained is None:
            return events

        # Occupancy threshold.
        exceeded = sustained > self.occupancy_threshold

        if self.density_active:
            self.density_active, self.density_below_since = self._rearm(
                self.current_count <= self.occupancy_threshold,
                self.density_below_since,
                timestamp_seconds,
            )
        elif exceeded:
            self.density_active = True
            events.append(self._event(
                "crowd_density_exceeded",
                timestamp_seconds,
                person_count=sustained,
                occupancy_threshold=self.occupancy_threshold,
            ))

        # Rapid increase.
        history = self.sustained_history
        history.append((timestamp_seconds, sustained))

        while timestamp_seconds - history[0][0] > self.rapid_window_seconds:
            history.popleft()

        baseline = min(count for _, count in history)
        increase = sustained - baseline
        rapid = increase >= self.rapid_increase_count

        if self.rapid_active:
            self.rapid_active, self.rapid_below_since = self._rearm(
                not rapid,
                self.rapid_below_since,
                timestamp_seconds,
            )
        elif rapid:
            self.rapid_active = True
            events.append(self._event(
                "rapid_gathering",
                timestamp_seconds,
                person_count=sustained,
                baseline_count=baseline,
                increase=increase,
                window_seconds=self.rapid_window_seconds,
            ))

        return events
