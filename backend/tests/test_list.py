from datetime import datetime, timedelta, timezone

from app.database.models import Analysis
from tests.conftest import upload


def _ids(body):
    return [i["analysis_id"] for i in body["items"]]


def test_empty_list(client):
    r = client.get("/api/v1/analyses")
    assert r.status_code == 200
    assert r.json() == {"items": [], "total": 0, "limit": 20, "offset": 0}


def test_list_is_newest_first(client, no_worker, db):
    ids = [upload(client).json()["analysis_id"] for _ in range(3)]
    base = datetime(2026, 1, 1, tzinfo=timezone.utc)
    for n, aid in enumerate(ids):  # force distinct, known timestamps
        db.get(Analysis, aid).created_at = base + timedelta(hours=n)
    db.commit()
    body = client.get("/api/v1/analyses").json()
    assert _ids(body) == list(reversed(ids))
    assert body["total"] == 3


def test_pagination(client, no_worker, db):
    ids = [upload(client).json()["analysis_id"] for _ in range(5)]
    base = datetime(2026, 1, 1, tzinfo=timezone.utc)
    for n, aid in enumerate(ids):
        db.get(Analysis, aid).created_at = base + timedelta(hours=n)
    db.commit()
    newest_first = list(reversed(ids))

    page1 = client.get("/api/v1/analyses?limit=2&offset=0").json()
    page2 = client.get("/api/v1/analyses?limit=2&offset=2").json()
    page3 = client.get("/api/v1/analyses?limit=2&offset=4").json()
    assert _ids(page1) == newest_first[0:2]
    assert _ids(page2) == newest_first[2:4]
    assert _ids(page3) == newest_first[4:5]
    assert page1["total"] == page2["total"] == page3["total"] == 5
    assert client.get("/api/v1/analyses?offset=50").json()["items"] == []


def test_status_filter_and_total(client, no_worker, db):
    a = upload(client).json()["analysis_id"]
    b = upload(client).json()["analysis_id"]
    db.get(Analysis, b).status = "failed"
    db.commit()
    queued = client.get("/api/v1/analyses?status=queued").json()
    failed = client.get("/api/v1/analyses?status=failed").json()
    assert _ids(queued) == [a] and queued["total"] == 1
    assert _ids(failed) == [b] and failed["total"] == 1


def test_event_counts_only_for_completed(client, inline_worker, fake_ai):
    done = upload(client).json()["analysis_id"]  # runs inline with the fake AI -> 2 events
    items = {i["analysis_id"]: i for i in client.get("/api/v1/analyses").json()["items"]}
    assert items[done]["status"] == "completed"
    assert items[done]["total_events"] == 2
    assert items[done]["error_message"] is None


def test_failed_item_shows_reason_and_no_count(client, inline_worker):
    failed = upload(client).json()["analysis_id"]  # no fake AI -> pipeline not installed
    item = client.get("/api/v1/analyses").json()["items"][0]
    assert item["analysis_id"] == failed
    assert item["status"] == "failed"
    assert item["total_events"] is None
    assert "not installed" in item["error_message"]


def test_invalid_query_params(client):
    for q in ("limit=0", "limit=101", "limit=abc", "offset=-1", "status=bogus"):
        r = client.get(f"/api/v1/analyses?{q}")
        assert r.status_code == 422, q
        assert r.json()["error"]["code"] == "validation_error"


def test_list_does_not_expose_server_paths(client, no_worker, settings):
    upload(client)
    text = client.get("/api/v1/analyses").text
    assert str(settings.storage_root) not in text and "video_path" not in text
