"""Human review of AI-detected events: confirm / dismiss / escalate / reopen."""
import pytest
from sqlalchemy import select

from app.core.permissions import ROLE_PERMISSIONS
from app.database.models import AuditLog, Event
from app.services.review_service import REVIEW_PERMISSIONS
from tests.conftest import upload

E1, E2 = "EVT-000001", "EVT-000002"


@pytest.fixture
def done(make_client, inline_worker, fake_ai):
    """(client, analysis_id): a completed analysis with 2 events, owned by an org admin of ORG-A."""
    c = make_client("organization_admin", "ORG-A")
    return c, upload(c).json()["analysis_id"]


def review(client, aid, event_id, status, note=None):
    body = {"status": status}
    if note is not None:
        body["note"] = note
    return client.patch(f"/api/v1/analyses/{aid}/events/{event_id}/review", json=body)


def _event(client, aid, event_id):
    events = client.get(f"/api/v1/analyses/{aid}/results").json()["events"]
    return next(e for e in events if e["event_id"] == event_id)


# ---------- defaults: nothing is confirmed automatically ----------

def test_new_events_are_pending_and_unreviewed(done):
    c, aid = done
    body = c.get(f"/api/v1/analyses/{aid}/results").json()
    assert body["review_counts"] == {"pending": 2, "confirmed": 0, "dismissed": 0, "escalated": 0}
    for e in body["events"]:
        assert e["review_status"] == "pending"
        assert e["reviewed_by"] is None and e["reviewed_at"] is None and e["review_note"] is None


# ---------- the decision itself ----------

@pytest.mark.parametrize("status", ["confirmed", "dismissed", "escalated"])
def test_review_records_who_when_and_why(done, status):
    c, aid = done
    r = review(c, aid, E1, status, note="  Saw the person climb the fence  ")
    assert r.status_code == 200
    body = r.json()
    assert body["event_id"] == E1 and body["review_status"] == status
    assert body["reviewed_by"] == c.user.email
    assert body["reviewed_at"] is not None
    assert body["review_note"] == "Saw the person climb the fence"  # trimmed
    assert body["evidence_url"] == f"/api/v1/analyses/{aid}/evidence/{E1}"  # still a full event
    assert _event(c, aid, E1)["review_status"] == status  # persisted, visible in results


def test_review_changes_only_the_review_fields(done, db):
    c, aid = done
    before = _event(c, aid, E1)
    review(c, aid, E1, "confirmed")
    after = _event(c, aid, E1)
    for field in ("event_type", "track_id", "timestamp_seconds", "frame_index", "details", "evidence_url"):
        assert after[field] == before[field]  # AI output is never edited by a reviewer
    assert _event(c, aid, E2)["review_status"] == "pending"  # other events untouched


def test_review_counts_follow_decisions(done):
    c, aid = done
    review(c, aid, E1, "confirmed")
    review(c, aid, E2, "dismissed")
    assert c.get(f"/api/v1/analyses/{aid}/results").json()["review_counts"] == {
        "pending": 0, "confirmed": 1, "dismissed": 1, "escalated": 0,
    }


def test_decisions_can_be_changed_and_reopened(done):
    c, aid = done
    review(c, aid, E1, "confirmed")
    assert review(c, aid, E1, "escalated", note="needs supervisor").json()["review_status"] == "escalated"
    r = review(c, aid, E1, "pending", note="reopened for re-check")
    assert r.status_code == 200 and r.json()["review_status"] == "pending"
    assert r.json()["review_note"] == "reopened for re-check"


def test_setting_the_same_status_is_a_conflict(done):
    c, aid = done
    review(c, aid, E1, "confirmed", note="first")
    r = review(c, aid, E1, "confirmed", note="again")
    assert r.status_code == 409
    err = r.json()["error"]
    assert err["code"] == "review_unchanged" and err["review_status"] == "confirmed"
    assert err["reviewed_by"] == c.user.email
    assert _event(c, aid, E1)["review_note"] == "first"  # not overwritten
    assert review(c, aid, E2, "pending").status_code == 409  # pending -> pending too


def test_note_is_optional_and_empty_note_means_none(done):
    c, aid = done
    assert review(c, aid, E1, "confirmed").json()["review_note"] is None
    assert review(c, aid, E2, "dismissed", note="   ").json()["review_note"] is None


# ---------- validation ----------

@pytest.mark.parametrize(
    "body",
    [{}, {"status": "approved"}, {"status": "Confirmed"}, {"status": "confirmed", "note": "x" * 1001},
     {"status": "confirmed", "reviewed_by": "someone-else"}, {"status": 5}],
)
def test_bad_review_requests_are_rejected(done, body):
    c, aid = done
    r = c.patch(f"/api/v1/analyses/{aid}/events/{E1}/review", json=body)
    assert r.status_code == 422 and r.json()["error"]["code"] == "validation_error"
    assert _event(c, aid, E1)["review_status"] == "pending"


def test_unknown_event_or_analysis(done):
    c, aid = done
    r = review(c, aid, "EVT-999999", "confirmed")
    assert r.status_code == 404 and r.json()["error"]["code"] == "event_not_found"
    assert review(c, "analysis_000000000000", E1, "confirmed").status_code == 404
    assert review(c, "not-an-id", E1, "confirmed").status_code == 404


# ---------- who may decide what ----------

def test_permission_table_matches_the_real_roles():
    for permission in REVIEW_PERMISSIONS.values():  # typo guard: must be a real frontend permission
        assert any(permission in perms for perms in ROLE_PERMISSIONS.values()), permission


@pytest.mark.parametrize("role", sorted(ROLE_PERMISSIONS))
@pytest.mark.parametrize("status", sorted(REVIEW_PERMISSIONS))
def test_every_role_can_do_exactly_what_its_permissions_allow(make_client, inline_worker, fake_ai, role, status):
    owner = make_client("organization_admin", "ORG-A")
    aid = upload(owner).json()["analysis_id"]
    org = None if role == "super_admin" else "ORG-A"
    reviewer = make_client(role, org or "ORG-A")
    allowed = REVIEW_PERMISSIONS[status] in ROLE_PERMISSIONS[role]
    # 'pending' is the starting state, so reopen needs an already-decided event
    if status == "pending":
        review(owner, aid, E1, "confirmed")
    r = review(reviewer, aid, E1, status)
    if role == "viewer":
        # viewers lack video.analyze too: they are refused before anything else
        assert r.status_code == 403
    elif allowed:
        assert r.status_code == 200, (role, status, r.text)
    else:
        assert r.status_code == 403 and r.json()["error"]["code"] == "forbidden"


def test_analyst_can_confirm_but_not_dismiss_or_escalate(make_client, inline_worker, fake_ai):
    owner = make_client("operator", "ORG-A")
    aid = upload(owner).json()["analysis_id"]
    analyst = make_client("analyst", "ORG-A")
    assert review(analyst, aid, E1, "dismissed").status_code == 403
    assert review(analyst, aid, E1, "escalated").status_code == 403
    assert review(analyst, aid, E1, "confirmed").status_code == 200


def test_viewer_cannot_review_and_nothing_changes(done, make_client):
    c, aid = done
    viewer = make_client("viewer", "ORG-A")
    assert review(viewer, aid, E1, "confirmed").status_code == 403
    assert _event(c, aid, E1)["review_status"] == "pending"


def test_unauthenticated_is_401(done, anon_client):
    _, aid = done
    assert review(anon_client, aid, E1, "confirmed").status_code == 401


# ---------- tenant isolation ----------

def test_other_organization_cannot_review(done, make_client, db):
    c, aid = done
    outsider = make_client("organization_admin", "ORG-B")
    r = review(outsider, aid, E1, "confirmed")
    assert r.status_code == 404 and r.json()["error"]["code"] == "analysis_not_found"
    assert _event(c, aid, E1)["review_status"] == "pending"
    db.expire_all()
    denied = db.scalars(select(AuditLog).where(AuditLog.action == "access.denied")).all()
    assert any(d.actor_email == outsider.user.email and d.resource_id == aid for d in denied)


def test_super_admin_can_review_any_organization(done, make_client):
    _, aid = done
    root = make_client("super_admin")
    assert review(root, aid, E1, "escalated").status_code == 200


def test_colleague_in_same_org_can_review(done, make_client):
    c, aid = done
    op = make_client("operator", "ORG-A")
    r = review(op, aid, E1, "confirmed")
    assert r.status_code == 200 and r.json()["reviewed_by"] == op.user.email


# ---------- audit trail ----------

def test_every_decision_is_audited_with_before_and_after(done, db):
    c, aid = done
    review(c, aid, E1, "confirmed", note="clear footage")
    review(c, aid, E1, "escalated", note="send to supervisor")
    review(c, aid, E1, "escalated")  # rejected (409): must NOT be logged as a decision
    db.expire_all()
    logs = db.scalars(select(AuditLog).where(AuditLog.action == "event.reviewed").order_by(AuditLog.id)).all()
    assert len(logs) == 2
    first, second = logs
    assert (first.actor_email, first.organization_id, first.resource_id) == (c.user.email, "ORG-A", aid)
    assert first.details == {"event_id": E1, "from": "pending", "to": "confirmed", "note": "clear footage"}
    assert second.details["from"] == "confirmed" and second.details["to"] == "escalated"
    assert first.result == "Success"


def test_review_history_visible_through_the_audit_api(done):
    c, aid = done
    review(c, aid, E1, "confirmed")
    items = c.get("/api/v1/audit-logs", params={"action": "event.reviewed"}).json()["items"]
    assert len(items) == 1 and items[0]["details"]["event_id"] == E1 and items[0]["resource_id"] == aid


def test_denied_review_is_audited(done, make_client, db):
    _, aid = done
    analyst = make_client("analyst", "ORG-A")
    review(analyst, aid, E1, "dismissed")
    db.expire_all()
    denied = db.scalars(select(AuditLog).where(AuditLog.action == "access.denied")).all()
    assert denied and denied[-1].details["permission"] == "alerts.resolve"
    assert not db.scalars(select(AuditLog).where(AuditLog.action == "event.reviewed")).all()


# ---------- analysis list ----------

def test_history_list_shows_pending_review_count(done):
    c, aid = done
    item = c.get("/api/v1/analyses").json()["items"][0]
    assert item["total_events"] == 2 and item["pending_review"] == 2
    review(c, aid, E1, "dismissed")
    assert c.get("/api/v1/analyses").json()["items"][0]["pending_review"] == 1
    review(c, aid, E2, "confirmed")
    assert c.get("/api/v1/analyses").json()["items"][0]["pending_review"] == 0


def test_pending_review_is_null_until_completed(make_client, no_worker):
    c = make_client("operator", "ORG-A")
    upload(c)
    item = c.get("/api/v1/analyses").json()["items"][0]
    assert item["status"] == "queued" and item["pending_review"] is None


# ---------- reviewer deleted later ----------

def test_review_survives_deleting_the_reviewer(done, make_client, db):
    from app.database.models import User

    c, aid = done
    op = make_client("operator", "ORG-A")
    review(op, aid, E1, "confirmed", note="ok")
    db.delete(db.get(User, op.user.id))
    db.commit()
    event = _event(c, aid, E1)
    assert event["review_status"] == "confirmed" and event["reviewed_by"] == op.user.email
    row = db.scalar(select(Event).where(Event.analysis_id == aid, Event.event_id == E1))
    assert row.reviewed_by is None  # FK set to NULL, email kept for the record
