import cv2
import numpy as np

from pathlib import Path

from ai_engine.video.video_reader import VideoReader
from ai_engine.tracking.tracker import ObjectTracker

from ai_engine.rules.intrusion_detector import IntrusionDetector
from ai_engine.rules.line_crossing_detector import LineCrossingDetector
from ai_engine.rules.unattended_object_detector import UnattendedObjectDetector

from ai_engine.events.event_manager import EventManager


class VideoAnalysisPipeline:
    """
    Orchestrates video reading, object tracking, rule detection,
    event management and annotated video generation.

    Assumes one stable camera view per processing session.
    """

    def __init__(
        self,
        normalized_zone,
        normalized_line,
        model_path="yolo11n.pt",
        frame_stride=5,
        target_width=854,
        target_height=480,
        confidence_threshold=0.1,
    ):
        if len(normalized_line) != 2:
            raise ValueError("normalized_line must contain two points")

        self.normalized_zone = normalized_zone
        self.normalized_line = normalized_line

        self.model_path = model_path
        self.frame_stride = frame_stride
        self.target_width = target_width
        self.target_height = target_height
        self.confidence_threshold = confidence_threshold

        self.tracker = ObjectTracker(
            model_path=model_path,
            confidence_threshold=confidence_threshold,
        )

        self.event_manager = EventManager()

        self.intrusion_detector = None
        self.line_detector = None
        self.unattended_detector = None

    @staticmethod
    def normalized_point_to_pixel(point, width, height):
        x, y = point

        return (
            round(x * (width - 1)),
            round(y * (height - 1)),
        )

    def initialize_rules(self, width, height):
        """Convert normalized configuration into frame coordinates."""

        self.intrusion_detector = IntrusionDetector.from_normalized_zone(
            normalized_zone=self.normalized_zone,
            frame_width=width,
            frame_height=height,
        )

        line_start = self.normalized_point_to_pixel(
            self.normalized_line[0], width, height
        )

        line_end = self.normalized_point_to_pixel(
            self.normalized_line[1], width, height
        )

        self.line_detector = LineCrossingDetector(
            line_start=line_start,
            line_end=line_end,
        )

        self.unattended_detector = UnattendedObjectDetector()

    def draw_configuration(self, frame):
        """Draw the configured zone and virtual line."""

        zone = np.array(
            self.intrusion_detector.restricted_zone,
            dtype=np.int32,
        )

        cv2.polylines(
            frame,
            [zone],
            True,
            (0, 255, 0),
            2,
        )

        zone_label_position = tuple(zone[0])

        cv2.putText(
            frame,
            "RESTRICTED ZONE",
            zone_label_position,
            cv2.FONT_HERSHEY_SIMPLEX,
            0.5,
            (0, 255, 0),
            2,
        )

        start = self.line_detector.line_start
        end = self.line_detector.line_end

        cv2.line(
            frame,
            start,
            end,
            (255, 0, 0),
            2,
        )

        cv2.putText(
            frame,
            "VIRTUAL LINE",
            (start[0], max(20, start[1] - 10)),
            cv2.FONT_HERSHEY_SIMPLEX,
            0.5,
            (255, 0, 0),
            2,
        )

    @staticmethod
    def draw_tracks(frame, tracks):
        """Draw bounding boxes and tracker IDs."""

        for obj in tracks:
            x1, y1, x2, y2 = map(int, obj["bbox"])

            label = (
                f'{obj["class_name"]} '
                f'ID:{obj["track_id"]} '
                f'{obj["confidence"]:.2f}'
            )

            cv2.rectangle(
                frame,
                (x1, y1),
                (x2, y2),
                (0, 255, 255),
                2,
            )

            cv2.putText(
                frame,
                label,
                (x1, max(20, y1 - 8)),
                cv2.FONT_HERSHEY_SIMPLEX,
                0.45,
                (0, 255, 255),
                2,
            )

    @staticmethod
    def draw_alerts(frame, events):
        """Display alerts generated on the current frame."""

        if not events:
            return

        alert_text = " | ".join(
            event["event_type"].upper()
            for event in events
        )

        cv2.rectangle(
            frame,
            (0, 0),
            (frame.shape[1], 45),
            (0, 0, 180),
            -1,
        )

        cv2.putText(
            frame,
            alert_text[:100],
            (10, 30),
            cv2.FONT_HERSHEY_SIMPLEX,
            0.55,
            (255, 255, 255),
            2,
        )

    @staticmethod
    def save_event_evidence(frame, frame_events, evidence_dir):
        """
        Save one annotated JPEG snapshot for every event
        generated on the current frame.
        """

        evidence_dir.mkdir(parents=True, exist_ok=True)

        for event in frame_events:

            event_id = event["event_id"]
            evidence_path = evidence_dir / f"{event_id}.jpg"

            evidence_frame = frame.copy()

            # Highlight the event's reference point.
            reference_point = event["evidence"].get(
                "reference_point"
            )

            if reference_point is not None:
                point = tuple(
                    int(value) for value in reference_point
                )

                cv2.circle(
                    evidence_frame,
                    point,
                    8,
                    (0, 0, 255),
                    -1,
                )

            success = cv2.imwrite(
                str(evidence_path),
                evidence_frame,
            )

            if not success:
                raise RuntimeError(
                    f"Failed to save evidence: {evidence_path}"
                )

            # Store a relative path in the event record.
            event["evidence"]["image_path"] = (
                f"evidence/{event_id}.jpg"
            )

    def process_frame(self, frame, timestamp_seconds):
        """
        Run tracking and all rule detectors on one frame.

        Returns:
            tracks: tracked objects
            events: standardized events generated on this frame
        """

        tracks = self.tracker.track(frame)

        raw_events = []

        raw_events.extend(
            self.intrusion_detector.process(
                tracks,
                timestamp_seconds,
            )
        )

        raw_events.extend(
            self.line_detector.process(
                tracks,
                timestamp_seconds,
            )
        )

        raw_events.extend(
            self.unattended_detector.process(
                tracks,
                timestamp_seconds,
            )
        )

        return tracks, raw_events

    def run(self, video_path, output_dir="outputs"):
        """Process the complete video and export results."""

        video_path = Path(video_path)
        output_dir = Path(output_dir)

        output_dir.mkdir(parents=True, exist_ok=True)

        evidence_dir = output_dir / "evidence"
        evidence_dir.mkdir(parents=True, exist_ok=True)

        video_output = output_dir / "unified_analysis.mp4"
        json_output = output_dir / "unified_events.json"

        # Reset event history for each run.
        self.event_manager = EventManager()

        # Reset rule states for each run.
        self.intrusion_detector = None
        self.line_detector = None
        self.unattended_detector = None

        writer = None
        processed_frames = 0
        frame_size = None

        try:
            with VideoReader(
                video_path=str(video_path),
                target_width=self.target_width,
                target_height=self.target_height,
                frame_stride=self.frame_stride,
            ) as reader:

                metadata = reader.get_metadata()

                source_fps = metadata["fps"]

                if source_fps <= 0:
                    raise RuntimeError("Invalid source video FPS")

                output_fps = source_fps / self.frame_stride

                for frame_data in reader.frames():

                    frame = frame_data["frame"].copy()

                    frame_index = frame_data["frame_index"]
                    timestamp = frame_data["timestamp_seconds"]

                    height, width = frame.shape[:2]
                    current_size = (width, height)

                    if frame_size is None:
                        frame_size = current_size

                        self.initialize_rules(
                            width,
                            height,
                        )

                        fourcc = cv2.VideoWriter_fourcc(
                            *"mp4v"
                        )

                        writer = cv2.VideoWriter(
                            str(video_output),
                            fourcc,
                            output_fps,
                            frame_size,
                        )

                        if not writer.isOpened():
                            raise RuntimeError(
                                "Could not initialize output video writer"
                            )

                    elif current_size != frame_size:
                        raise RuntimeError(
                            "Frame dimensions changed during processing. "
                            "A single output video requires consistent dimensions."
                        )

                    # 1. Tracking and rule detection.
                    tracks, raw_events = self.process_frame(
                        frame,
                        timestamp,
                    )

                    # 2. Centralized event management.
                    frame_events = self.event_manager.add_events(
                        events=raw_events,
                        frame_index=frame_index,
                        timestamp_seconds=timestamp,
                    )

                    # 3. Draw the analysis results.
                    self.draw_configuration(frame)
                    self.draw_tracks(frame, tracks)
                    self.draw_alerts(frame, frame_events)

                    # Save evidence snapshots for generated events.
                    self.save_event_evidence(
                        frame,
                        frame_events,
                        evidence_dir,
                    )

                    # 4. Save annotated frame.
                    writer.write(frame)

                    processed_frames += 1

                    if processed_frames % 10 == 0:
                        print(
                            f"Processed: {processed_frames} frames | "
                            f"Events: {len(self.event_manager.events)}"
                        )

                if processed_frames == 0:
                    raise RuntimeError(
                        "No frames were extracted from the video"
                    )

        finally:
            if writer is not None:
                writer.release()

        # 5. Generate and save final event report.
        summary = self.event_manager.get_summary(
            source_video=video_path,
            video_metadata=metadata,
            processed_frames=processed_frames,
            frame_stride=self.frame_stride,
        )

        self.event_manager.save_json(
            json_output,
            summary,
        )

        print("\n========== PIPELINE COMPLETE ==========")
        print("Frames processed:", processed_frames)
        print("Total events:", summary["total_events"])
        print("Event counts:", summary["event_counts"])
        print("Annotated video:", video_output)
        print("Events JSON:", json_output)

        return summary
