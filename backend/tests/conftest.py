"""Test setup. Uses SQLite in a temp dir by default; set TEST_DATABASE_URL to use Postgres.

The environment must be configured BEFORE the app is imported (engine is built at import).
"""
import json
import os
import tempfile
from pathlib import Path

_TMP = Path(tempfile.mkdtemp(prefix="nexusvision_tests_"))
os.environ["DATABASE_URL"] = os.environ.get("TEST_DATABASE_URL", f"sqlite:///{_TMP / 'test.db'}")
os.environ["STORAGE_DIR"] = str(_TMP / "storage")
os.environ["AI_ENGINE_PATH"] = ""
os.environ["JWT_SECRET"] = "test-secret-" + "x" * 40
os.environ["LOGIN_MAX_ATTEMPTS"] = "5"

import pytest  # noqa: E402
from fastapi.testclient import TestClient  # noqa: E402

from app.core.config import get_settings  # noqa: E402
from app.core.security import create_access_token, hash_password  # noqa: E402
from app.database.connection import Base, SessionLocal, engine  # noqa: E402
from app.database.models import User  # noqa: E402
from app.main import app  # noqa: E402
from app.services import ai_service  # noqa: E402
from app.workers import analysis_worker  # noqa: E402

REAL_PIPELINE_MODULE = ai_service.PIPELINE_MODULE
FAKE_MP4 = b"\x00\x00\x00\x18ftypmp42\x00\x00\x00\x00mp42isom" + b"\x00" * 2048
GOOD_CONFIG = {
    "restricted_zone": [[0.1, 0.1], [0.6, 0.1], [0.6, 0.9], [0.1, 0.9]],
    "virtual_line": [[0.1, 0.5], [0.9, 0.5]],
    "frame_stride": 5,
    "confidence_threshold": 0.4,
}


@pytest.fixture(autouse=True)
def ai_engine_not_importable(monkeypatch):
    """Default: the AI engine is "not installed", whatever is on this machine, so tests behave
    the same on a laptop that has ai_engine + ultralytics. Tests that need it opt in."""
    monkeypatch.setattr(ai_service, "PIPELINE_MODULE", "nexusvision_missing_ai_engine.pipeline")


@pytest.fixture(autouse=True)
def fresh_db():
    Base.metadata.drop_all(engine)
    Base.metadata.create_all(engine)
    yield
    Base.metadata.drop_all(engine)


PASSWORD = "Passw0rd!x"
_PASSWORD_HASH = hash_password(PASSWORD)  # hash once; scrypt is deliberately slow
_counter = iter(range(1, 10_000))


def make_user(role="organization_admin", org="ORG-TEST", email=None, active=True) -> User:
    n = next(_counter)
    user = User(
        id=f"USR-T{n:04d}",
        email=email or f"{role}{n}@example.com",
        name=f"Test {role}",
        role=role,
        organization_id=None if role == "super_admin" else org,
        organization_name=None if role == "super_admin" else f"{org} name",
        password_hash=_PASSWORD_HASH,
        is_active=active,
    )
    with SessionLocal() as session:
        session.add(user)
        session.commit()
        session.refresh(user)
    return user


def auth_headers(user: User) -> dict:
    return {"Authorization": f"Bearer {create_access_token(user.id)[0]}"}


@pytest.fixture
def make_client():
    """Factory: make_client(role, org) -> TestClient signed in as a new user (.user attached)."""
    opened = []

    def factory(role="organization_admin", org="ORG-TEST", **kw):
        user = make_user(role, org, **kw)
        c = TestClient(app, headers=auth_headers(user))
        c.__enter__()
        c.user = user
        opened.append(c)
        return c

    yield factory
    for c in opened:
        c.__exit__(None, None, None)


@pytest.fixture
def client(make_client):
    """Default client: an organization admin of ORG-TEST (has every permission tests need)."""
    return make_client()


@pytest.fixture
def anon_client():
    with TestClient(app) as c:
        yield c


@pytest.fixture
def inline_worker(monkeypatch):
    """Run jobs synchronously (right after the response) instead of on the worker thread."""
    monkeypatch.setattr(analysis_worker, "submit", analysis_worker.run_analysis)


@pytest.fixture
def no_worker(monkeypatch):
    """Leave jobs in 'queued'."""
    monkeypatch.setattr(analysis_worker, "submit", lambda analysis_id: None)


@pytest.fixture
def db():
    with SessionLocal() as session:
        yield session


@pytest.fixture
def settings():
    return get_settings()


class FakePipeline:
    """Test double with the REAL VideoAnalysisPipeline constructor and output format."""

    events = [
        {
            "event_id": "EVT-000001",
            "event_type": "restricted_zone_intrusion",
            "track_id": 3,
            "timestamp_seconds": 1.33,
            "detected_at_utc": "2026-12-13T10:00:00+00:00",
            "details": {},
            "evidence": {"frame_index": 40, "reference_point": [120.5, 300.0],
                         "image_path": "evidence/EVT-000001.jpg"},
        },
        {
            "event_id": "EVT-000002",
            "event_type": "line_crossing",
            "track_id": 5,
            "timestamp_seconds": 4.0,
            "detected_at_utc": "2026-12-13T10:00:03+00:00",
            "details": {"direction": "left_to_right"},
            "evidence": {"frame_index": 120, "reference_point": [10, 20],
                         "image_path": "evidence/EVT-000002.jpg"},
        },
    ]
    last_kwargs: dict = {}
    instances: list = []  # every pipeline object ever built: proves a fresh one per analysis
    FEATURES = ("intrusion", "line_crossing", "unattended_object", "loitering", "wrong_way", "crowd")

    def __init__(self, normalized_zone=None, normalized_line=None, model_path="yolo11n.pt",
                 frame_stride=5, target_width=854, target_height=480,
                 confidence_threshold=0.1, loitering=None, wrong_way=None, crowd=None,
                 enabled_features=None):
        # Same fail-fast rules as the real constructor.
        overrides = dict(enabled_features or {})
        unknown = set(overrides) - set(self.FEATURES)
        if unknown:
            raise ValueError(f"Unknown features: {sorted(unknown)}")
        enabled = {"intrusion": True, "line_crossing": True, "unattended_object": True,
                   "loitering": loitering is not None, "wrong_way": wrong_way is not None,
                   "crowd": crowd is not None, **overrides}
        for feature, value in {"intrusion": normalized_zone, "line_crossing": normalized_line,
                               "loitering": loitering, "wrong_way": wrong_way,
                               "crowd": crowd}.items():
            if enabled[feature] and value is None:
                raise ValueError(f"Feature '{feature}' is enabled but not configured")
        FakePipeline.last_kwargs = dict(
            normalized_zone=normalized_zone, normalized_line=normalized_line,
            model_path=model_path, frame_stride=frame_stride, target_width=target_width,
            target_height=target_height, confidence_threshold=confidence_threshold,
            loitering=loitering, wrong_way=wrong_way, crowd=crowd,
            enabled_features=enabled_features,
        )
        FakePipeline.instances.append(self)

    def run(self, video_path, output_dir="outputs"):
        assert Path(video_path).is_file()
        out = Path(output_dir)
        (out / "evidence").mkdir(parents=True, exist_ok=True)
        for e in self.events:
            (out / e["evidence"]["image_path"]).write_bytes(b"\xff\xd8\xff\xe0JPEG-" + e["event_id"].encode())
        (out / "unified_analysis.mp4").write_bytes(b"VIDEO" * 1000)
        counts: dict = {}
        for e in self.events:
            counts[e["event_type"]] = counts.get(e["event_type"], 0) + 1
        summary = {
            "source_video": str(video_path),  # the real pipeline includes this server path
            "video_metadata": {"source": str(video_path), "fps": 25.0, "total_frames": 750,
                               "width": 854, "height": 480, "duration_seconds": 30.0},
            "processing": {"processed_frames": 150, "frame_stride": 5},
            "total_events": len(self.events),
            "event_counts": counts,
            "events": self.events,
        }
        (out / "unified_events.json").write_text(json.dumps(summary))
        return summary


@pytest.fixture
def fake_ai(monkeypatch):
    monkeypatch.setattr(ai_service, "_load_pipeline_class", lambda: FakePipeline)
    monkeypatch.setattr(ai_service, "make_browser_playable", lambda path: True)
    return FakePipeline


def upload(client, config=None, content=FAKE_MP4, filename="cctv.mp4", mime="video/mp4"):
    return client.post(
        "/api/v1/analyses",
        files={"video": (filename, content, mime)},
        data={"config": json.dumps(GOOD_CONFIG if config is None else config)},
    )
