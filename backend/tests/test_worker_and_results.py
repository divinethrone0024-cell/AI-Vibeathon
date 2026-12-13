import json
from pathlib import Path

import pytest

from sqlalchemy import select

from app.database.models import Analysis, Event
from app.services import ai_service
from app.workers import analysis_worker
from tests.conftest import GOOD_CONFIG, FakePipeline, upload


def _status(client, analysis_id):
    return client.get(f"/api/v1/analyses/{analysis_id}").json()


# ---------- status ----------

def test_status_queued_has_null_progress(client, no_worker):
    aid = upload(client).json()["analysis_id"]
    s = _status(client, aid)
    assert s["status"] == "queued"
    assert s["progress"] is None


def test_status_unknown_and_malformed_ids(client):
    assert client.get("/api/v1/analyses/analysis_000000000000").status_code == 404
    r = client.get("/api/v1/analyses/..%2F..%2Fetc")
    assert r.status_code == 404
    assert r.json()["error"]["code"] in ("analysis_not_found", "http_error")


# ---------- successful processing ----------

def test_successful_analysis_end_to_end(client, inline_worker, fake_ai, db, settings):
    r = upload(client)
    assert r.status_code == 202 and r.json()["status"] == "queued"
    aid = r.json()["analysis_id"]

    s = _status(client, aid)
    assert s["status"] == "completed"
    assert s["started_at"] and s["completed_at"]

    res = client.get(f"/api/v1/analyses/{aid}/results")
    assert res.status_code == 200
    body = res.json()
    assert body["total_events"] == 2
    assert body["event_counts"] == {"restricted_zone_intrusion": 1, "line_crossing": 1}
    first = body["events"][0]
    assert first["event_id"] == "EVT-000001"
    assert first["track_id"] == 3
    assert first["timestamp_seconds"] == 1.33
    assert first["frame_index"] == 40
    assert first["details"]["reference_point"] == [120.5, 300.0]
    assert body["events"][1]["details"]["direction"] == "left_to_right"
    assert first["evidence_url"] == f"/api/v1/analyses/{aid}/evidence/EVT-000001"
    assert body["annotated_video_url"] == f"/api/v1/analyses/{aid}/video"
    assert body["video_info"] == {"fps": 25.0, "total_frames": 750, "width": 854,
                                  "height": 480, "duration_seconds": 30.0}  # no server "source" path
    assert "/home" not in json.dumps(body) and str(settings.storage_root) not in json.dumps(body)

    # DB persistence: relative paths, events linked to the analysis
    row = db.get(Analysis, aid)
    assert not row.output_video_path.startswith("/")
    rows = db.scalars(select(Event).where(Event.analysis_id == aid)).all()
    assert len(rows) == 2 and all(not e.evidence_path.startswith("/") for e in rows)

    # evidence image + annotated video resolve to the right files
    ev = client.get(first["evidence_url"])
    assert ev.status_code == 200 and ev.headers["content-type"] == "image/jpeg"
    assert ev.content.endswith(b"EVT-000001")
    ev2 = client.get(body["events"][1]["evidence_url"])
    assert ev2.content.endswith(b"EVT-000002")

    vid = client.get(body["annotated_video_url"])
    assert vid.status_code == 200 and vid.headers["content-type"] == "video/mp4"
    assert len(vid.content) == 5000


def test_video_supports_range_requests(client, inline_worker, fake_ai):
    aid = upload(client).json()["analysis_id"]
    r = client.get(f"/api/v1/analyses/{aid}/video", headers={"Range": "bytes=0-99"})
    assert r.status_code == 206
    assert len(r.content) == 100


def test_two_analyses_do_not_share_outputs(client, inline_worker, fake_ai, db):
    a = upload(client).json()["analysis_id"]
    b = upload(client).json()["analysis_id"]
    ra, rb = db.get(Analysis, a), db.get(Analysis, b)
    assert Path(ra.output_video_path).parent != Path(rb.output_video_path).parent
    # same event ids in both analyses are fine and resolve to their own files
    assert client.get(f"/api/v1/analyses/{a}/evidence/EVT-000001").status_code == 200
    assert client.get(f"/api/v1/analyses/{b}/evidence/EVT-000001").status_code == 200


def test_zero_events_is_a_valid_completed_result(client, inline_worker, monkeypatch):
    class Quiet(FakePipeline):
        events = []

    monkeypatch.setattr(ai_service, "_load_pipeline_class", lambda: Quiet)
    monkeypatch.setattr(ai_service, "make_browser_playable", lambda path: True)
    aid = upload(client).json()["analysis_id"]
    body = client.get(f"/api/v1/analyses/{aid}/results").json()
    assert body["total_events"] == 0 and body["events"] == [] and body["event_counts"] == {}


# ---------- failures ----------

def test_results_conflict_while_queued(client, no_worker):
    aid = upload(client).json()["analysis_id"]
    r = client.get(f"/api/v1/analyses/{aid}/results")
    assert r.status_code == 409
    assert r.json()["error"]["status"] == "queued"
    assert client.get(f"/api/v1/analyses/{aid}/video").status_code == 409


def test_ai_pipeline_not_installed_marks_failed(client, inline_worker):
    aid = upload(client).json()["analysis_id"]  # no fake_ai: real import fails
    s = _status(client, aid)
    assert s["status"] == "failed"
    assert "not installed" in s["error_message"]
    r = client.get(f"/api/v1/analyses/{aid}/results")
    assert r.status_code == 409 and r.json()["error"]["code"] == "analysis_failed"


def test_pipeline_crash_marks_failed_without_leaking_paths(client, inline_worker, monkeypatch, caplog):
    class Crash(FakePipeline):
        def run(self, video_path, output_dir):
            raise RuntimeError(f"Video not found: {video_path} (cuda exploded)")

    monkeypatch.setattr(ai_service, "_load_pipeline_class", lambda: Crash)
    aid = upload(client).json()["analysis_id"]
    s = _status(client, aid)
    assert s["status"] == "failed"
    assert "RuntimeError" in s["error_message"] and "cuda exploded" in s["error_message"]
    assert "/input.mp4" not in s["error_message"] and "analyses/" not in s["error_message"]  # no server paths
    assert "AI pipeline crashed" in caplog.text  # logged with traceback
    assert client.get(f"/api/v1/analyses/{aid}/results").json()["error"]["code"] == "analysis_failed"


def test_unexpected_bug_hides_internal_details(client, inline_worker, monkeypatch):
    def boom(*a, **k):
        raise ValueError("db password is hunter2")

    monkeypatch.setattr(ai_service, "run_pipeline", boom)
    aid = upload(client).json()["analysis_id"]
    s = _status(client, aid)
    assert s["status"] == "failed"
    assert "hunter2" not in s["error_message"]


def test_missing_output_files_marks_failed(client, inline_worker, monkeypatch):
    class NoOutput(FakePipeline):
        def run(self, video_path, output_dir):
            pass

    monkeypatch.setattr(ai_service, "_load_pipeline_class", lambda: NoOutput)
    aid = upload(client).json()["analysis_id"]
    s = _status(client, aid)
    assert s["status"] == "failed" and "unified_events.json" in s["error_message"]


def test_failed_analysis_stores_no_partial_events(client, inline_worker, monkeypatch, db):
    class DupIds(FakePipeline):
        events = [dict(FakePipeline.events[0]), dict(FakePipeline.events[0])]

    monkeypatch.setattr(ai_service, "_load_pipeline_class", lambda: DupIds)
    monkeypatch.setattr(ai_service, "make_browser_playable", lambda path: True)
    aid = upload(client).json()["analysis_id"]
    assert _status(client, aid)["status"] == "failed"
    assert db.scalar(select(Event).where(Event.analysis_id == aid)) is None


def test_worker_skips_jobs_that_are_not_queued(client, no_worker, fake_ai, db):
    aid = upload(client).json()["analysis_id"]
    analysis_worker.run_analysis(aid)
    analysis_worker.run_analysis(aid)  # second call must be a no-op
    assert len(db.scalars(select(Event).where(Event.analysis_id == aid)).all()) == 2


def test_startup_recovery(client, no_worker, db, monkeypatch):
    stuck = upload(client).json()["analysis_id"]
    waiting = upload(client).json()["analysis_id"]
    db.get(Analysis, stuck).status = "processing"
    db.commit()

    submitted = []
    monkeypatch.setattr(analysis_worker, "submit", submitted.append)
    analysis_worker.recover_jobs()

    db.expire_all()
    assert db.get(Analysis, stuck).status == "failed"
    assert "restart" in db.get(Analysis, stuck).error_message
    assert submitted == [waiting]


# ---------- evidence / video access ----------

def test_evidence_not_found_cases(client, inline_worker, fake_ai):
    aid = upload(client).json()["analysis_id"]
    r = client.get(f"/api/v1/analyses/{aid}/evidence/EVT-999999")
    assert r.status_code == 404 and r.json()["error"]["code"] == "event_not_found"
    assert client.get("/api/v1/analyses/analysis_000000000000/evidence/EVT-000001").status_code == 404


def test_evidence_file_deleted_from_disk(client, inline_worker, fake_ai, db, settings):
    aid = upload(client).json()["analysis_id"]
    ev = db.scalar(select(Event).where(Event.analysis_id == aid, Event.event_id == "EVT-000001"))
    (settings.storage_root / ev.evidence_path).unlink()
    r = client.get(f"/api/v1/analyses/{aid}/evidence/EVT-000001")
    assert r.status_code == 404 and r.json()["error"]["code"] == "evidence_not_found"


def test_path_traversal_in_stored_path_is_blocked(client, inline_worker, fake_ai, db):
    aid = upload(client).json()["analysis_id"]
    ev = db.scalar(select(Event).where(Event.analysis_id == aid, Event.event_id == "EVT-000001"))
    ev.evidence_path = "../../../../etc/passwd"
    db.commit()
    r = client.get(f"/api/v1/analyses/{aid}/evidence/EVT-000001")
    assert r.status_code == 404
    assert b"root:" not in r.content


def test_evidence_outside_output_dir_is_ignored_by_adapter(tmp_path):
    (tmp_path / "unified_analysis.mp4").write_bytes(b"v")
    event = dict(FakePipeline.events[0])
    event["evidence"] = {"frame_index": 1, "image_path": "../../etc/passwd"}
    (tmp_path / "unified_events.json").write_text(json.dumps({"events": [event]}))
    assert ai_service.parse_outputs(tmp_path).events[0].evidence_file is None


def test_pipeline_receives_the_configuration(client, inline_worker, fake_ai, settings):
    upload(client)
    kw = FakePipeline.last_kwargs
    assert kw["normalized_zone"] == [(0.1, 0.1), (0.6, 0.1), (0.6, 0.9), (0.1, 0.9)]
    assert kw["normalized_line"] == [(0.1, 0.5), (0.9, 0.5)]
    assert kw["frame_stride"] == 5 and kw["confidence_threshold"] == 0.4
    assert (kw["target_width"], kw["target_height"]) == (854, 480)
    assert kw["model_path"] == settings.ai_model_file and kw["model_path"].endswith("yolo11n.pt")


def test_stored_config_missing_defaults_or_invalid(tmp_path):
    kw = ai_service.build_pipeline_kwargs(
        {"restricted_zone": [[0.1, 0.1], [0.6, 0.1], [0.6, 0.9]], "virtual_line": [[0, 0.5], [1, 0.5]]}
    )
    assert kw["frame_stride"] == 5 and kw["target_width"] == 854  # defaults filled in
    with pytest.raises(ai_service.AIPipelineError, match="configuration is invalid"):
        ai_service.build_pipeline_kwargs({"restricted_zone": [[0, 0], [1, 1]]})
    with pytest.raises(ai_service.AIPipelineError, match="image_size"):  # field from an old API version
        ai_service.build_pipeline_kwargs({**GOOD_CONFIG, "image_size": 640})
