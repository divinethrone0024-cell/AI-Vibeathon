
class LineCrossingDetector:

    def __init__(
        self,
        line_start,
        line_end,
        track_timeout_seconds=5.0
    ):
        self.line_start = line_start
        self.line_end = line_end
        self.track_timeout_seconds = track_timeout_seconds

        self.track_sides = {}
        self.previous_points = {}
        self.last_seen = {}

    def get_side(self, point):
        ax, ay = self.line_start
        bx, by = self.line_end
        px, py = point

        cross_product = (
            (bx - ax) * (py - ay)
            - (by - ay) * (px - ax)
        )

        if cross_product > 0:
            return 1
        elif cross_product < 0:
            return -1

        return 0

    @staticmethod
    def orientation(p, q, r):
        value = (
            (q[1] - p[1]) * (r[0] - q[0])
            - (q[0] - p[0]) * (r[1] - q[1])
        )

        if value == 0:
            return 0

        return 1 if value > 0 else 2

    @classmethod
    def segments_intersect(cls, p1, p2, q1, q2):

        def on_segment(p, q, r):
            return (
                min(p[0], r[0]) <= q[0] <= max(p[0], r[0])
                and min(p[1], r[1]) <= q[1] <= max(p[1], r[1])
            )

        o1 = cls.orientation(p1, p2, q1)
        o2 = cls.orientation(p1, p2, q2)
        o3 = cls.orientation(q1, q2, p1)
        o4 = cls.orientation(q1, q2, p2)

        if o1 != o2 and o3 != o4:
            return True

        if o1 == 0 and on_segment(p1, q1, p2):
            return True
        if o2 == 0 and on_segment(p1, q2, p2):
            return True
        if o3 == 0 and on_segment(q1, p1, q2):
            return True
        if o4 == 0 and on_segment(q1, p2, q2):
            return True

        return False

    def cleanup_expired_tracks(self, timestamp_seconds):

        expired_ids = [
            track_id
            for track_id, last_time in self.last_seen.items()
            if timestamp_seconds - last_time > self.track_timeout_seconds
        ]

        for track_id in expired_ids:
            self.track_sides.pop(track_id, None)
            self.previous_points.pop(track_id, None)
            self.last_seen.pop(track_id, None)

    def process(self, tracks, timestamp_seconds):

        events = []

        for obj in tracks:

            if obj["class_name"] != "person":
                continue

            track_id = obj["track_id"]

            x1, y1, x2, y2 = obj["bbox"]

            current_point = (
                (x1 + x2) / 2,
                y2
            )

            current_side = self.get_side(current_point)

            previous_point = self.previous_points.get(track_id)
            previous_side = self.track_sides.get(track_id)

            if (
                previous_point is not None
                and previous_side is not None
                and current_side != 0
                and previous_side != current_side
            ):

                crossed = self.segments_intersect(
                    previous_point,
                    current_point,
                    self.line_start,
                    self.line_end
                )

                if crossed:
                    direction = (
                        "A_to_B"
                        if previous_side == 1
                        else "B_to_A"
                    )

                    events.append({
                        "event_type": "line_crossing",
                        "track_id": track_id,
                        "direction": direction,
                        "timestamp_seconds": timestamp_seconds,
                        "reference_point": current_point
                    })

            self.previous_points[track_id] = current_point

            if current_side != 0:
                self.track_sides[track_id] = current_side

            self.last_seen[track_id] = timestamp_seconds

        self.cleanup_expired_tracks(timestamp_seconds)

        return events
