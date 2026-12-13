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

import pytest  # noqa: E402
from fastapi.testclient import TestClient  # noqa: E402

from app.core.config import get_settings  # noqa: E402
from app.database.connection import Base, SessionLocal, engine  # noqa: E402
from app.main import app  # noqa: E402
from app.services import ai_service  # noqa: E402
from app.workers import analysis_worker  # noqa: E402

FAKE_MP4 = b"\x00\x00\x00\x18ftypmp42\x00\x00\x00\x00mp42isom" + b"\x00" * 2048
GOOD_CONFIG = {
    "restricted_zone": [[0.1, 0.1], [0.6, 0.1], [0.6, 0.9], [0.1, 0.9]],
    "frame_stride": 5,
    "confidence_threshold": 0.4,
}


@pytest.fixture(autouse=True)
def fresh_db():
    Base.metadata.drop_all(engine)
    Base.metadata.create_all(engine)
    yield
    Base.metadata.drop_all(engine)


@pytest.fixture
def client():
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
    """Test double that follows the contract expected from ai_engine's pipeline."""

    events = [
        {
            "event_id": "EVT-000001",
            "event_type": "restricted_zone_intrusion",
            "track_id": 3,
            "class_name": "person",
            "confidence": 0.81,
            "timestamp_seconds": 1.33,
            "frame_index": 40,
            "reference_point": [120.5, 300.0],
            "evidence_path": "evidence/EVT-000001.jpg",
        },
        {
            "event_id": "EVT-000002",
            "event_type": "restricted_zone_intrusion",
            "track_id": 5,
            "timestamp_seconds": 4.0,
            "frame_index": 120,
            "details": {"note": "x"},
            "evidence_path": "evidence/EVT-000002.jpg",
        },
    ]

    def __init__(self, config):
        self.config = config

    def run(self, video_path, output_dir):
        assert Path(video_path).is_file()
        out = Path(output_dir)
        (out / "evidence").mkdir(parents=True, exist_ok=True)
        for e in self.events:
            (out / e["evidence_path"]).write_bytes(b"\xff\xd8\xff\xe0JPEG-" + e["event_id"].encode())
        (out / "unified_analysis.mp4").write_bytes(b"VIDEO" * 1000)
        (out / "unified_events.json").write_text(
            json.dumps({"video": {"fps": 25.0, "width": 854, "height": 480}, "events": self.events})
        )


@pytest.fixture
def fake_ai(monkeypatch):
    monkeypatch.setattr(ai_service, "_load_pipeline_class", lambda: FakePipeline)
    return FakePipeline


def upload(client, config=None, content=FAKE_MP4, filename="cctv.mp4", mime="video/mp4"):
    return client.post(
        "/api/v1/analyses",
        files={"video": (filename, content, mime)},
        data={"config": json.dumps(GOOD_CONFIG if config is None else config)},
    )
