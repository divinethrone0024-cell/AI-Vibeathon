import json

from sqlalchemy import select

from app.database.models import Analysis
from tests.conftest import FAKE_MP4, GOOD_CONFIG, upload


def test_upload_creates_queued_analysis(client, no_worker, db, settings):
    r = upload(client)
    assert r.status_code == 202
    body = r.json()
    assert body["status"] == "queued"
    assert body["message"] == "Video submitted for analysis"
    assert body["analysis_id"].startswith("analysis_")

    row = db.scalar(select(Analysis).where(Analysis.id == body["analysis_id"]))
    assert row.status == "queued"
    assert row.original_filename == "cctv.mp4"
    assert row.configuration["frame_stride"] == 5
    assert not row.video_path.startswith("/")  # relative path only
    assert (settings.storage_root / row.video_path).is_file()


def test_each_upload_gets_its_own_directory(client, no_worker, db):
    a = upload(client).json()["analysis_id"]
    b = upload(client).json()["analysis_id"]
    paths = {r.video_path for r in db.scalars(select(Analysis))}
    assert a != b and len(paths) == 2


def test_bad_extension_rejected(client, no_worker):
    r = upload(client, filename="evil.exe", mime="video/mp4")
    assert r.status_code == 415
    assert r.json()["error"]["code"] == "unsupported_file_type"


def test_bad_mime_rejected(client, no_worker):
    r = upload(client, mime="text/plain")
    assert r.status_code == 415
    assert r.json()["error"]["code"] == "unsupported_media_type"


def test_content_not_a_video_rejected(client, no_worker):
    r = upload(client, content=b"this is not a video at all")
    assert r.status_code == 415
    assert r.json()["error"]["code"] == "invalid_video_content"


def test_rejected_upload_leaves_no_files_or_rows(client, no_worker, db, settings):
    before = set((settings.storage_root / "analyses").glob("*")) if (settings.storage_root / "analyses").exists() else set()
    upload(client, content=b"garbage garbage garbage")
    after = set((settings.storage_root / "analyses").glob("*")) if (settings.storage_root / "analyses").exists() else set()
    assert before == after
    assert db.scalar(select(Analysis)) is None


def test_file_too_large_rejected(client, no_worker, monkeypatch, settings):
    monkeypatch.setattr(settings, "max_upload_mb", 1)
    r = upload(client, content=FAKE_MP4 + b"\0" * (2 * 1024 * 1024))
    assert r.status_code == 413
    assert r.json()["error"]["code"] == "file_too_large"


def test_empty_file_rejected(client, no_worker):
    r = upload(client, content=b"")
    assert r.status_code in (400, 415)


def test_config_not_json(client, no_worker):
    r = client.post(
        "/api/v1/analyses",
        files={"video": ("a.mp4", FAKE_MP4, "video/mp4")},
        data={"config": "{nope"},
    )
    assert r.status_code == 422
    assert r.json()["error"]["code"] == "invalid_config"


def test_zone_and_line_are_both_required(client, no_worker):
    # The AI pipeline cannot run without both, so reject early with a clear message.
    for missing, cfg in (
        ("virtual_line", {"restricted_zone": GOOD_CONFIG["restricted_zone"]}),
        ("restricted_zone", {"virtual_line": GOOD_CONFIG["virtual_line"]}),
        ("restricted_zone", {"frame_stride": 5}),
    ):
        r = upload(client, config=cfg)
        assert r.status_code == 422, cfg
        assert r.json()["error"]["code"] == "invalid_config"
        assert any(d["field"] == missing for d in r.json()["error"]["details"])


def test_config_out_of_range_coordinates(client, no_worker):
    r = upload(client, config={**GOOD_CONFIG, "virtual_line": [[0, 0], [1.5, 1]]})
    assert r.status_code == 422
    details = r.json()["error"]["details"]
    assert "between 0 and 1" in details[0]["message"]


def test_config_self_intersecting_polygon(client, no_worker):
    # edge (0.9,0.9)->(0.5,0.0) crosses edge (0.2,0.9)->(0.1,0.1)? no: use a clear pentagram-like shape
    crossing = [[0.1, 0.1], [0.9, 0.1], [0.1, 0.6], [0.9, 0.6], [0.5, 0.95]]
    r = upload(client, config={**GOOD_CONFIG, "restricted_zone": crossing})
    assert r.status_code == 422
    assert "must not cross" in r.json()["error"]["details"][0]["message"]


def test_config_bad_stride_and_confidence(client, no_worker):
    for bad in ({"frame_stride": 0}, {"confidence_threshold": 0}, {"confidence_threshold": 1.5}):
        r = upload(client, config={**GOOD_CONFIG, **bad})
        assert r.status_code == 422, bad


def test_unsupported_fields_are_rejected_not_ignored(client, no_worker):
    # These were never supported by the AI engine; silently ignoring them would mislead users.
    for extra in ({"surprise": 1}, {"image_size": 640}, {"detect_unattended": True},
                  {"track_timeout_seconds": 5}):
        r = upload(client, config={**GOOD_CONFIG, **extra})
        assert r.status_code == 422, extra


def test_missing_video_or_config(client, no_worker):
    assert client.post("/api/v1/analyses", data={"config": json.dumps(GOOD_CONFIG)}).status_code == 422
    r = client.post("/api/v1/analyses", files={"video": ("a.mp4", FAKE_MP4, "video/mp4")})
    assert r.status_code == 422
    assert r.json()["error"]["code"] == "validation_error"


def test_defaults_match_the_pipeline(client, no_worker, db):
    from app.database.models import Analysis
    from sqlalchemy import select

    cfg = {"restricted_zone": GOOD_CONFIG["restricted_zone"], "virtual_line": GOOD_CONFIG["virtual_line"]}
    assert upload(client, config=cfg).status_code == 202
    saved = db.scalar(select(Analysis)).configuration
    assert (saved["frame_stride"], saved["confidence_threshold"]) == (5, 0.1)
    assert (saved["target_width"], saved["target_height"]) == (854, 480)
