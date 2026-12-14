"""Runs the REAL ai_engine VideoAnalysisPipeline (reader, rules, event manager, evidence,
video writer) through our adapter and API.

Only YOLO is replaced: a scripted tracker "sees" a person walk into the restricted zone and
across the virtual line while a backpack is left alone. Skipped when ai_engine/ is not next
to backend/, or OpenCV / ffmpeg are missing. (YOLO inference itself is NOT covered here.)
"""
import subprocess
import sys
import types
from pathlib import Path

import pytest

from app.services import ai_service
from tests.conftest import GOOD_CONFIG, REAL_PIPELINE_MODULE

AI_ROOT = Path(__file__).resolve().parents[2]
cv2 = pytest.importorskip("cv2")
np = pytest.importorskip("numpy")
pytestmark = [
    pytest.mark.skipif(not (AI_ROOT / "ai_engine").is_dir(), reason="ai_engine/ not found"),
    pytest.mark.skipif(ai_service.find_ffmpeg() is None, reason="ffmpeg not available"),
]

FPS, FRAMES, W, H = 10, 160, 854, 480


class ScriptedTracker:
    """Stands in for ObjectTracker (YOLO). Same constructor and track() output format."""

    def __init__(self, model_path="yolo11n.pt", confidence_threshold=0.1, image_size=640):
        self.calls = 0

    def reset(self):  # the real ObjectTracker.reset(): forget tracks before each new video
        self.calls = 0

    def track(self, frame):
        i, self.calls = self.calls, self.calls + 1
        if i < 10:  # walk right along y=300: from outside the zone into it
            cx, y2 = 100 + i * 39, 300
        elif i < 16:  # then walk down, across the virtual line at y~335
            cx, y2 = 450, 300 + (i - 10) * 14
        else:
            cx, y2 = 450, 384
        person = {"track_id": 1, "class_id": 0, "class_name": "person", "confidence": 0.9,
                  "bbox": [cx - 20.0, y2 - 100.0, cx + 20.0, float(y2)]}
        bag = {"track_id": 2, "class_id": 24, "class_name": "backpack", "confidence": 0.8,
               "bbox": [700.0, 400.0, 740.0, 440.0]}
        return [person, bag]


@pytest.fixture
def real_pipeline(monkeypatch, settings):
    monkeypatch.setattr(ai_service, "PIPELINE_MODULE", REAL_PIPELINE_MODULE)
    monkeypatch.setattr(sys, "path", list(sys.path))  # undo the sys.path insert afterwards
    before = set(sys.modules)
    try:
        import ultralytics  # noqa: F401
    except ImportError:  # the tracker module imports it at load time; YOLO is replaced anyway
        stub = types.ModuleType("ultralytics")
        stub.YOLO = object
        monkeypatch.setitem(sys.modules, "ultralytics", stub)
    monkeypatch.setattr(settings, "ai_engine_path", str(AI_ROOT))
    cls = ai_service._load_pipeline_class()
    monkeypatch.setattr(sys.modules[cls.__module__], "ObjectTracker", ScriptedTracker)
    yield cls
    for name in set(sys.modules) - before:  # leave no ai_engine modules behind for other tests
        if name.startswith("ai_engine"):
            del sys.modules[name]


@pytest.fixture
def sample_video(tmp_path):
    path = tmp_path / "scene.mp4"
    writer = cv2.VideoWriter(str(path), cv2.VideoWriter_fourcc(*"mp4v"), FPS, (W, H))
    for n in range(FRAMES):
        frame = np.full((H, W, 3), 60, dtype=np.uint8)
        cv2.putText(frame, f"frame {n}", (20, 460), cv2.FONT_HERSHEY_SIMPLEX, 0.6, (255, 255, 255), 1)
        writer.write(frame)
    writer.release()
    return path


FFMPEG = ai_service.find_ffmpeg()


def _codec(video: Path) -> str:
    out = subprocess.run([FFMPEG, "-hide_banner", "-i", str(video)],
                         capture_output=True, text=True).stderr
    return next(line for line in out.splitlines() if "Video:" in line)


CONFIG = {
    **GOOD_CONFIG,
    "restricted_zone": [[0.39, 0.35], [0.61, 0.35], [0.89, 0.98], [0.15, 0.98]],
    "virtual_line": [[0.28, 0.70], [0.78, 0.70]],
}


def test_adapter_runs_the_real_pipeline(real_pipeline, sample_video, tmp_path):
    out = tmp_path / "out"
    cfg = {"frame_stride": 5, "confidence_threshold": 0.1, "target_width": 854,
           "target_height": 480, **{k: CONFIG[k] for k in ("restricted_zone", "virtual_line")}}
    result = ai_service.run_pipeline(sample_video, out, cfg)

    types_found = {e.event_type for e in result.events}
    assert {"restricted_zone_intrusion", "line_crossing"} <= types_found, types_found
    assert "unattended_object_candidate" in types_found, types_found

    first = next(e for e in result.events if e.event_type == "restricted_zone_intrusion")
    assert first.track_id == 1 and first.frame_index is not None and first.timestamp_seconds > 0
    assert first.details["reference_point"]
    for e in result.events:  # every event has a real evidence image
        assert e.evidence_file and e.evidence_file.is_file()
        assert e.evidence_file.read_bytes()[:2] == b"\xff\xd8"  # JPEG
        assert out.resolve() in e.evidence_file.parents

    # the server path in the pipeline's metadata must not survive
    assert set(result.video_metadata) <= set(ai_service.PUBLIC_VIDEO_FIELDS)
    assert str(sample_video) not in str(result.video_metadata)
    assert result.video_metadata["width"] == W and result.video_metadata["fps"] == FPS


def test_annotated_video_is_re_encoded_for_browsers(real_pipeline, sample_video, tmp_path):
    out = tmp_path / "out"
    result = ai_service.run_pipeline(sample_video, out, CONFIG)
    assert "h264" in _codec(result.annotated_video) and "yuv420p" in _codec(result.annotated_video)
    assert not list(out.glob("*.h264.mp4"))  # temp file cleaned up


def test_missing_ffmpeg_does_not_fail_the_analysis(real_pipeline, sample_video, tmp_path, monkeypatch):
    monkeypatch.setattr(ai_service, "find_ffmpeg", lambda: None)
    result = ai_service.run_pipeline(sample_video, tmp_path / "out", CONFIG)
    assert result.events and "mpeg4" in _codec(result.annotated_video)  # stays mp4v, warned


def test_unreadable_video_fails_cleanly_without_leaking_paths(real_pipeline, tmp_path):
    bad = tmp_path / "broken.mp4"
    bad.write_bytes(b"\x00\x00\x00\x18ftypmp42" + b"\x00" * 500)
    with pytest.raises(ai_service.AIPipelineError) as exc:
        ai_service.run_pipeline(bad, tmp_path / "out", CONFIG)
    assert "Unable to open video" in str(exc.value) or "frames" in str(exc.value)
    assert str(tmp_path) not in str(exc.value)


def test_two_runs_do_not_share_state(real_pipeline, sample_video, tmp_path):
    a = ai_service.run_pipeline(sample_video, tmp_path / "a", CONFIG)
    b = ai_service.run_pipeline(sample_video, tmp_path / "b", CONFIG)
    assert [e.event_id for e in a.events] == [e.event_id for e in b.events]  # ids restart per run
    assert [e.event_type for e in a.events] == [e.event_type for e in b.events]


def test_full_api_flow_with_the_real_pipeline(make_client, anon_client, inline_worker,
                                              real_pipeline, sample_video):
    c = make_client()
    r = c.post(
        "/api/v1/analyses",
        files={"video": ("scene.mp4", sample_video.read_bytes(), "video/mp4")},
        data={"config": __import__("json").dumps(CONFIG)},
    )
    assert r.status_code == 202
    aid = r.json()["analysis_id"]
    assert c.get(f"/api/v1/analyses/{aid}").json()["status"] == "completed"

    body = c.get(f"/api/v1/analyses/{aid}/results").json()
    assert body["total_events"] >= 3
    assert {"restricted_zone_intrusion", "line_crossing"} <= set(body["event_counts"])
    assert "source" not in body["video_info"] and "/" not in str(body["video_info"])

    token = c.post(f"/api/v1/analyses/{aid}/media-token").json()["token"]
    for ev in body["events"]:
        img = anon_client.get(f"{ev['evidence_url']}?token={token}")
        assert img.status_code == 200 and img.content[:2] == b"\xff\xd8"
    vid = anon_client.get(f"{body['annotated_video_url']}?token={token}")
    assert vid.status_code == 200 and vid.content[4:8] == b"ftyp"
    assert anon_client.get(f"{body['annotated_video_url']}?token={token}",
                           headers={"Range": "bytes=0-99"}).status_code == 206


# ---------------- six features through the REAL pipeline ----------------

class SixFeatureTracker:
    """Scripted scene (one sample = 0.5 s): people arrive one by one and then stay put (crowd,
    rapid gathering, loitering), a car drives UP the frame (wrong way when "down" is allowed),
    and a backpack is left alone. Only YOLO is replaced; every rule is the real one."""

    def __init__(self, model_path="yolo11n.pt", confidence_threshold=0.1, image_size=640):
        self.calls = 0

    def reset(self):
        self.calls = 0

    def track(self, frame):
        i, self.calls = self.calls, self.calls + 1
        # A walker (same path as ScriptedTracker's): enters the restricted zone, crosses the line.
        if i < 10:
            cx, y2 = 100 + i * 39, 300
        elif i < 16:
            cx, y2 = 450, 300 + (i - 10) * 14
        else:
            cx, y2 = 450, 384
        tracks = [{"track_id": 1, "class_id": 0, "class_name": "person", "confidence": 0.9,
                   "bbox": [cx - 20.0, y2 - 100.0, cx + 20.0, float(y2)]}]
        for n, arrives in enumerate((0, 4, 8, 12)):  # four people, spread across the frame
            if i >= arrives:
                cx = 150 + n * 110
                tracks.append({"track_id": 10 + n, "class_id": 0, "class_name": "person",
                               "confidence": 0.9,
                               "bbox": [cx - 20.0, 300.0, cx + 20.0, 400.0]})
        car_y2 = max(120.0, 440.0 - i * 20.0)  # moving up, 20 px per sample
        tracks.append({"track_id": 20, "class_id": 2, "class_name": "car", "confidence": 0.9,
                       "bbox": [680.0, car_y2 - 60.0, 780.0, car_y2]})
        tracks.append({"track_id": 30, "class_id": 24, "class_name": "backpack",
                       "confidence": 0.8, "bbox": [700.0, 420.0, 740.0, 460.0]})
        return tracks


FULL_FRAME = [[0.0, 0.0], [1.0, 0.0], [1.0, 1.0], [0.0, 1.0]]
SIX_CONFIG = {
    "restricted_zone": CONFIG["restricted_zone"],
    "virtual_line": CONFIG["virtual_line"],
    "frame_stride": 5,
    "confidence_threshold": 0.1,
    "loitering": {"zone": FULL_FRAME, "duration_seconds": 3.0},
    "wrong_way": {"allowed_direction": [0.0, 1.0], "zone": FULL_FRAME},
    "crowd": {"zone": FULL_FRAME, "occupancy_threshold": 3, "rapid_increase_count": 3},
}


@pytest.fixture
def six_feature_scene(real_pipeline, monkeypatch):
    monkeypatch.setattr(sys.modules[real_pipeline.__module__], "ObjectTracker", SixFeatureTracker)
    return real_pipeline


def test_real_pipeline_runs_all_six_features(six_feature_scene, sample_video, tmp_path):
    result = ai_service.run_pipeline(sample_video, tmp_path / "out", SIX_CONFIG)
    types_found = {e.event_type for e in result.events}
    assert {"restricted_zone_intrusion", "line_crossing", "unattended_object_candidate",
            "loitering", "wrong_way_vehicle", "crowd_density_exceeded",
            "rapid_gathering"} <= types_found, types_found
    wrong_way = next(e for e in result.events if e.event_type == "wrong_way_vehicle")
    assert wrong_way.track_id == 20 and wrong_way.details["class_name"] == "car"
    assert wrong_way.details["deviation_degrees"] >= 120
    crowd = next(e for e in result.events if e.event_type == "crowd_density_exceeded")
    assert crowd.details["person_count"] > 3
    for e in result.events:
        assert e.evidence_file and e.evidence_file.is_file()


def test_disabling_features_really_switches_them_off(six_feature_scene, sample_video, tmp_path):
    cfg = {**SIX_CONFIG, "enabled_features": {
        "intrusion": False, "line_crossing": False, "unattended_object": False,
        "loitering": False, "wrong_way": False}}
    result = ai_service.run_pipeline(sample_video, tmp_path / "out", cfg)
    assert {e.event_type for e in result.events} <= {"crowd_density_exceeded", "rapid_gathering"}
    assert result.events


def test_six_feature_runs_do_not_share_state(six_feature_scene, sample_video, tmp_path):
    a = ai_service.run_pipeline(sample_video, tmp_path / "a", SIX_CONFIG)
    b = ai_service.run_pipeline(sample_video, tmp_path / "b", SIX_CONFIG)
    assert [(e.event_id, e.event_type, e.track_id) for e in a.events] == \
           [(e.event_id, e.event_type, e.track_id) for e in b.events]


def test_full_api_flow_with_six_features(make_client, anon_client, inline_worker,
                                         six_feature_scene, sample_video):
    c = make_client()
    r = c.post(
        "/api/v1/analyses",
        files={"video": ("scene.mp4", sample_video.read_bytes(), "video/mp4")},
        data={"config": __import__("json").dumps(SIX_CONFIG)},
    )
    assert r.status_code == 202, r.text
    aid = r.json()["analysis_id"]
    assert c.get(f"/api/v1/analyses/{aid}").json()["status"] == "completed"

    body = c.get(f"/api/v1/analyses/{aid}/results").json()
    assert {"restricted_zone_intrusion", "line_crossing", "loitering", "wrong_way_vehicle",
            "crowd_density_exceeded", "rapid_gathering"} <= set(body["event_counts"])
    assert body["enabled_features"] == {name: True for name in (
        "intrusion", "line_crossing", "unattended_object", "loitering", "wrong_way", "crowd")}
    assert sum(body["event_counts"].values()) == body["total_events"]

    token = c.post(f"/api/v1/analyses/{aid}/media-token").json()["token"]
    for ev in body["events"]:
        img = anon_client.get(f"{ev['evidence_url']}?token={token}")
        assert img.status_code == 200 and img.content[:2] == b"\xff\xd8"
    wrong_way = next(e for e in body["events"] if e["event_type"] == "wrong_way_vehicle")
    reviewed = c.patch(f"/api/v1/analyses/{aid}/events/{wrong_way['event_id']}/review",
                       json={"status": "confirmed", "note": "car against traffic"})
    assert reviewed.status_code == 200 and reviewed.json()["review_status"] == "confirmed"
