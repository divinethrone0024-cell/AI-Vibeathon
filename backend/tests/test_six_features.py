"""Six-feature AI integration: feature-based config, pipeline kwargs, generic event types."""
import json

import pytest
from pydantic import ValidationError
from sqlalchemy import select

from app.database.models import Analysis, Event
from app.schemas.analysis import FEATURES, AnalysisConfig
from app.services import ai_service
from tests.conftest import GOOD_CONFIG, FakePipeline, upload

ZONE = [[0.1, 0.1], [0.6, 0.1], [0.6, 0.9], [0.1, 0.9]]
LINE = [[0.1, 0.5], [0.9, 0.5]]

# Same shape as ai_engine/pipeline_config.example.json (zone/line keep the API's names).
SIX = {
    "restricted_zone": [[0.39, 0.35], [0.61, 0.35], [0.89, 0.98], [0.15, 0.98]],
    "virtual_line": [[0.28, 0.70], [0.78, 0.70]],
    "frame_stride": 5,
    "confidence_threshold": 0.1,
    "enabled_features": {
        "intrusion": True, "line_crossing": True, "unattended_object": True,
        "loitering": True, "wrong_way": True, "crowd": True,
    },
    "loitering": {
        "zone": [[0.20, 0.30], [0.80, 0.30], [0.95, 0.98], [0.05, 0.98]],
        "duration_seconds": 10.0, "exit_grace_seconds": 1.0, "track_timeout_seconds": 5.0,
    },
    "wrong_way": {
        "allowed_direction": [0.0, 1.0],
        "zone": [[0.0, 0.0], [1.0, 0.0], [1.0, 1.0], [0.0, 1.0]],
        "history_seconds": 2.0, "min_observations": 4, "min_displacement": 0.03,
        "angle_threshold_degrees": 120.0, "confirm_observations": 3,
        "track_timeout_seconds": 5.0,
    },
    "crowd": {
        "zone": [[0.10, 0.20], [0.90, 0.20], [0.98, 0.98], [0.02, 0.98]],
        "occupancy_threshold": 10, "rapid_increase_count": 5, "rapid_window_seconds": 10.0,
        "confirm_seconds": 1.0, "occlusion_grace_seconds": 1.0, "clear_seconds": 3.0,
    },
}


def _fields(response):
    return {d["field"] for d in response.json()["error"]["details"]}


# ---------------- schema ----------------

def test_old_three_feature_payload_still_valid_and_resolves_defaults():
    cfg = AnalysisConfig.model_validate(GOOD_CONFIG)
    assert cfg.enabled_features == {
        "intrusion": True, "line_crossing": True, "unattended_object": True,
        "loitering": False, "wrong_way": False, "crowd": False,
    }
    stored = cfg.to_storage()
    assert stored["enabled_features"] == cfg.enabled_features
    assert "loitering" not in stored  # no nulls stored
    assert AnalysisConfig.model_validate(stored).to_storage() == stored  # idempotent


def test_full_six_feature_payload_is_valid():
    cfg = AnalysisConfig.model_validate(SIX)
    assert all(cfg.enabled_features[name] for name in FEATURES)
    assert AnalysisConfig.model_validate(cfg.to_storage()).to_storage() == cfg.to_storage()


def test_a_supplied_block_switches_its_feature_on_with_engine_defaults():
    cfg = AnalysisConfig.model_validate({**GOOD_CONFIG, "loitering": {"zone": ZONE}})
    assert cfg.enabled_features["loitering"] is True
    assert (cfg.loitering.duration_seconds, cfg.loitering.exit_grace_seconds,
            cfg.loitering.track_timeout_seconds) == (10.0, 1.0, 5.0)
    cfg = AnalysisConfig.model_validate({**GOOD_CONFIG, "wrong_way": {"allowed_direction": [1, 0]}})
    assert cfg.wrong_way.zone is None and cfg.wrong_way.angle_threshold_degrees == 120.0
    assert cfg.wrong_way.min_observations == 4 and cfg.wrong_way.confirm_observations == 3
    cfg = AnalysisConfig.model_validate({**GOOD_CONFIG, "crowd": {"zone": ZONE}})
    assert cfg.crowd.occupancy_threshold == 10 and cfg.crowd.rapid_increase_count == 5


def test_features_can_be_disabled_and_then_need_no_zone_or_line():
    cfg = AnalysisConfig.model_validate({
        "enabled_features": {"intrusion": False, "line_crossing": False,
                             "unattended_object": False},
        "crowd": {"zone": ZONE},
    })
    assert cfg.restricted_zone is None and cfg.virtual_line is None
    assert [n for n, on in cfg.enabled_features.items() if on] == ["crowd"]
    assert "restricted_zone" not in cfg.to_storage()


def test_explicit_false_beats_a_supplied_block():
    cfg = AnalysisConfig.model_validate(
        {**GOOD_CONFIG, "crowd": {"zone": ZONE}, "enabled_features": {"crowd": False}}
    )
    assert cfg.enabled_features["crowd"] is False


@pytest.mark.parametrize("payload, field", [
    ({"virtual_line": LINE}, "restricted_zone"),
    ({"restricted_zone": ZONE}, "virtual_line"),
    ({**GOOD_CONFIG, "enabled_features": {"loitering": True}}, "enabled_features"),
    ({**GOOD_CONFIG, "enabled_features": {"wrong_way": True}}, "enabled_features"),
    ({**GOOD_CONFIG, "enabled_features": {"crowd": True}}, "enabled_features"),
    ({**GOOD_CONFIG, "enabled_features": {"teleport": True}}, "enabled_features"),
    ({**GOOD_CONFIG, "enabled_features": {"crowd": "yes"}}, "enabled_features.crowd"),
    ({"enabled_features": {"intrusion": False, "line_crossing": False,
                           "unattended_object": False}}, "enabled_features"),
])
def test_conditional_requirements_and_feature_names(client, no_worker, payload, field):
    r = upload(client, config=payload)
    assert r.status_code == 422
    assert r.json()["error"]["code"] == "invalid_config"
    assert field in _fields(r)


@pytest.mark.parametrize("block, bad, field", [
    ("loitering", {"zone": ZONE, "duration_seconds": 0}, "loitering.duration_seconds"),
    ("loitering", {"zone": ZONE, "exit_grace_seconds": -1}, "loitering.exit_grace_seconds"),
    ("loitering", {"zone": ZONE[:2]}, "loitering.zone"),
    ("loitering", {"zone": [[0, 0], [2, 0], [1, 1]]}, "loitering.zone"),
    ("loitering", {}, "loitering.zone"),
    ("wrong_way", {"allowed_direction": [0, 0]}, "wrong_way.allowed_direction"),
    ("wrong_way", {"allowed_direction": [1, 0], "angle_threshold_degrees": 181},
     "wrong_way.angle_threshold_degrees"),
    ("wrong_way", {"allowed_direction": [1, 0], "min_observations": 1},
     "wrong_way.min_observations"),
    ("wrong_way", {"allowed_direction": [1, 0], "confirm_observations": 0},
     "wrong_way.confirm_observations"),
    ("wrong_way", {"allowed_direction": [1, 0], "min_displacement": 0},
     "wrong_way.min_displacement"),
    ("wrong_way", {"allowed_direction": [1, 0], "zone": [[0, 0], [1, 1]]}, "wrong_way.zone"),
    ("wrong_way", {}, "wrong_way.allowed_direction"),
    ("crowd", {"zone": ZONE, "occupancy_threshold": -1}, "crowd.occupancy_threshold"),
    ("crowd", {"zone": ZONE, "rapid_increase_count": 0}, "crowd.rapid_increase_count"),
    ("crowd", {"zone": ZONE, "rapid_window_seconds": 0}, "crowd.rapid_window_seconds"),
    ("crowd", {"zone": ZONE, "clear_seconds": -0.5}, "crowd.clear_seconds"),
])
def test_feature_parameters_are_validated_before_processing(client, no_worker, block, bad, field):
    r = upload(client, config={**GOOD_CONFIG, block: bad})
    assert r.status_code == 422, bad
    assert field in _fields(r)


def test_self_crossing_feature_zone_is_rejected(client, no_worker):
    bow_tie = [[0.1, 0.1], [0.9, 0.1], [0.1, 0.6], [0.9, 0.6], [0.5, 0.95]]
    r = upload(client, config={**GOOD_CONFIG, "crowd": {"zone": bow_tie}})
    assert r.status_code == 422
    assert "must not cross" in r.json()["error"]["details"][0]["message"]


def test_model_path_and_unknown_feature_settings_are_not_accepted(client, no_worker):
    for extra in ({"model_path": "/etc/passwd"}, {"model_path": "yolo11n.pt"},
                  {"loitering": {"zone": ZONE, "surprise": 1}},
                  {"crowd": {"zone": ZONE, "model_path": "x"}}):
        r = upload(client, config={**GOOD_CONFIG, **extra})
        assert r.status_code == 422, extra


def test_upload_stores_the_resolved_six_feature_configuration(client, no_worker, db):
    r = upload(client, config=SIX)
    assert r.status_code == 202
    saved = db.scalar(select(Analysis)).configuration
    assert saved["enabled_features"] == {name: True for name in FEATURES}
    assert saved["crowd"]["occupancy_threshold"] == 10
    assert saved["wrong_way"]["allowed_direction"] == [0.0, 1.0]


# ---------------- ai_service: configuration -> pipeline ----------------

def test_six_feature_kwargs_match_the_engine_constructor(settings):
    kw = ai_service.build_pipeline_kwargs(SIX)
    assert kw["enabled_features"] == {name: True for name in FEATURES}
    assert kw["normalized_zone"] == [tuple(p) for p in SIX["restricted_zone"]]
    assert kw["normalized_line"] == [tuple(p) for p in SIX["virtual_line"]]
    assert kw["loitering"] == SIX["loitering"]
    assert kw["wrong_way"] == SIX["wrong_way"]
    assert kw["crowd"] == SIX["crowd"]
    assert kw["model_path"] == settings.ai_model_file
    assert set(kw) <= {
        "normalized_zone", "normalized_line", "model_path", "frame_stride", "target_width",
        "target_height", "confidence_threshold", "loitering", "wrong_way", "crowd",
        "enabled_features",
    }
    for block in (kw["loitering"], kw["wrong_way"], kw["crowd"]):
        assert type(block) is dict  # plain data, not Pydantic objects
    json.dumps(kw["loitering"])


def test_disabled_features_are_not_passed_to_the_engine():
    kw = ai_service.build_pipeline_kwargs({
        **SIX, "enabled_features": {"crowd": False, "intrusion": False, "wrong_way": False},
    })
    assert kw["enabled_features"]["crowd"] is False
    assert "crowd" not in kw and "wrong_way" not in kw and "normalized_zone" not in kw
    assert "loitering" in kw and "normalized_line" in kw


def test_wrong_way_optional_zone_is_omitted_not_null():
    kw = ai_service.build_pipeline_kwargs(
        {**GOOD_CONFIG, "wrong_way": {"allowed_direction": [1, 0]}}
    )
    assert "zone" not in kw["wrong_way"]
    assert kw["wrong_way"]["allowed_direction"] == [1.0, 0.0]


def test_configuration_saved_by_the_old_api_still_runs_three_features():
    kw = ai_service.build_pipeline_kwargs(
        {"restricted_zone": ZONE, "virtual_line": LINE, "frame_stride": 5}
    )
    assert kw["enabled_features"] == {
        "intrusion": True, "line_crossing": True, "unattended_object": True,
        "loitering": False, "wrong_way": False, "crowd": False,
    }
    assert "loitering" not in kw and "crowd" not in kw


def test_pipeline_receives_the_six_feature_configuration(client, inline_worker, fake_ai):
    assert upload(client, config=SIX).status_code == 202
    kw = FakePipeline.last_kwargs
    assert kw["enabled_features"] == {name: True for name in FEATURES}
    assert kw["crowd"]["occupancy_threshold"] == 10
    assert kw["wrong_way"]["allowed_direction"] == [0.0, 1.0]


def test_every_analysis_gets_a_fresh_pipeline(client, inline_worker, fake_ai):
    FakePipeline.instances.clear()
    first = upload(client, config=SIX).json()["analysis_id"]
    second = upload(client).json()["analysis_id"]
    assert len(FakePipeline.instances) == 2
    assert FakePipeline.instances[0] is not FakePipeline.instances[1]
    assert client.get(f"/api/v1/analyses/{first}").json()["status"] == "completed"
    assert client.get(f"/api/v1/analyses/{second}").json()["status"] == "completed"


def test_engine_rejecting_the_configuration_fails_safely(client, inline_worker, fake_ai,
                                                         monkeypatch, settings):
    secret = str(settings.storage_root / "analyses" / "x")

    def boom(self, **kwargs):
        raise ValueError(f"angle_threshold_degrees must be in (0, 180] ({secret})")

    monkeypatch.setattr(FakePipeline, "__init__", boom)
    aid = upload(client, config=SIX).json()["analysis_id"]
    status = client.get(f"/api/v1/analyses/{aid}").json()
    assert status["status"] == "failed"
    assert "rejected the analysis configuration" in status["error_message"]
    assert "angle_threshold_degrees" in status["error_message"]
    assert str(settings.storage_root) not in status["error_message"]


# ---------------- events of every type ----------------

def _event(n, event_type, details, **extra):
    return {
        "event_id": f"EVT-{n:06d}", "event_type": event_type, "track_id": n,
        "timestamp_seconds": float(n), "detected_at_utc": "2026-12-14T10:00:00+00:00",
        "details": details,
        "evidence": {"frame_index": n * 10, "reference_point": [10.5, 20.5],
                     "image_path": f"evidence/EVT-{n:06d}.jpg"},
        **extra,
    }


@pytest.fixture
def all_types(monkeypatch, settings):
    leak = str(settings.storage_root / "analyses" / "secret" / "input.mp4")
    events = [
        _event(1, "restricted_zone_intrusion", {}),
        _event(2, "line_crossing", {"direction": "left_to_right"}),
        _event(3, "unattended_object_candidate",
               {"class_name": "backpack", "stationary_duration_seconds": 12.5}),
        _event(4, "loitering", {"dwell_duration_seconds": 11.2}),
        _event(5, "wrong_way_vehicle", {"class_name": "car", "deviation_degrees": 171.3}),
        _event(6, "crowd_density_exceeded", {"person_count": 14, "occupancy_threshold": 10}),
        _event(7, "rapid_gathering", {"person_count": 9, "baseline_count": 3, "increase": 6,
                                      "window_seconds": 10.0}),
        # A future detector: unknown type, extra top-level fields, extra evidence fields.
        _event(8, "weapon_like_object", {"class_name": "knife", "source_file": leak},
               confidence=0.87, severity="high", bbox=[1, 2, 3, 4]),
    ]
    events[7]["evidence"]["extra_images"] = ["evidence/EVT-000008-b.jpg"]
    monkeypatch.setattr(FakePipeline, "events", events)
    return events


def test_all_event_types_are_stored_counted_and_served(client, inline_worker, fake_ai, all_types):
    aid = upload(client, config=SIX).json()["analysis_id"]
    body = client.get(f"/api/v1/analyses/{aid}/results").json()

    assert body["total_events"] == 8
    assert body["event_counts"] == {
        "restricted_zone_intrusion": 1, "line_crossing": 1, "unattended_object_candidate": 1,
        "loitering": 1, "wrong_way_vehicle": 1, "crowd_density_exceeded": 1,
        "rapid_gathering": 1, "weapon_like_object": 1,
    }
    assert body["enabled_features"] == {name: True for name in FEATURES}
    by_id = {e["event_id"]: e for e in body["events"]}
    assert by_id["EVT-000004"]["details"]["dwell_duration_seconds"] == 11.2
    assert by_id["EVT-000005"]["details"]["deviation_degrees"] == 171.3
    assert by_id["EVT-000007"]["details"]["increase"] == 6
    assert by_id["EVT-000006"]["details"]["reference_point"] == [10.5, 20.5]
    assert all(e["review_status"] == "pending" for e in body["events"])
    for e in body["events"]:  # every evidence URL resolves
        assert client.get(e["evidence_url"]).status_code == 200


def test_future_event_data_is_preserved_and_server_paths_are_scrubbed(
    client, inline_worker, fake_ai, all_types, settings
):
    aid = upload(client, config=SIX).json()["analysis_id"]
    event = next(e for e in client.get(f"/api/v1/analyses/{aid}/results").json()["events"]
                 if e["event_type"] == "weapon_like_object")
    d = event["details"]
    assert d["confidence"] == 0.87 and d["severity"] == "high" and d["bbox"] == [1, 2, 3, 4]
    assert d["extra_images"] == ["evidence/EVT-000008-b.jpg"]
    assert d["class_name"] == "knife"
    assert str(settings.storage_root) not in json.dumps(event)
    assert "<storage>" in d["source_file"]


def test_new_event_types_can_be_reviewed(client, inline_worker, fake_ai, all_types):
    aid = upload(client, config=SIX).json()["analysis_id"]
    for event_id, status in (("EVT-000005", "confirmed"), ("EVT-000007", "escalated"),
                             ("EVT-000008", "dismissed")):
        r = client.patch(f"/api/v1/analyses/{aid}/events/{event_id}/review",
                         json={"status": status})
        assert r.status_code == 200, r.text
        assert r.json()["review_status"] == status
    counts = client.get(f"/api/v1/analyses/{aid}/results").json()["review_counts"]
    assert counts == {"pending": 5, "confirmed": 1, "dismissed": 1, "escalated": 1}


def test_results_for_an_old_row_report_the_three_original_features(
    client, inline_worker, fake_ai, db
):
    aid = upload(client).json()["analysis_id"]
    row = db.get(Analysis, aid)
    row.configuration = {"restricted_zone": ZONE, "virtual_line": LINE, "frame_stride": 5}
    db.commit()
    body = client.get(f"/api/v1/analyses/{aid}/results").json()
    assert body["enabled_features"] == {
        "intrusion": True, "line_crossing": True, "unattended_object": True,
        "loitering": False, "wrong_way": False, "crowd": False,
    }
    assert db.scalar(select(Event).where(Event.analysis_id == aid)) is not None
