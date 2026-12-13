import json

import pytest
from sqlalchemy import select, text

from app.database.connection import engine
from app.database.models import AuditLog
from tests.conftest import PASSWORD, upload

LOGIN = "/api/v1/auth/login"


def _rows(db, **filters):
    db.expire_all()
    q = select(AuditLog).order_by(AuditLog.id)
    for k, v in filters.items():
        q = q.where(getattr(AuditLog, k) == v)
    return db.scalars(q).all()


# ---------- what gets recorded ----------

def test_login_success_and_failure_are_recorded(make_client, anon_client, db):
    c = make_client("operator", "ORG-A")
    anon_client.post(LOGIN, json={"email": c.user.email, "password": PASSWORD, "role": "operator", "organization_id": "ORG-A"})
    anon_client.post(LOGIN, json={"email": c.user.email, "password": "WRONG-pw-123", "role": "operator", "organization_id": "ORG-A"})
    ok = _rows(db, action="auth.login_success")[0]
    bad = _rows(db, action="auth.login_failed")[0]
    assert ok.result == "Success" and ok.actor_email == c.user.email and ok.organization_id == "ORG-A"
    assert bad.result == "Failed" and bad.details["reason"] == "wrong_password"
    assert bad.ip_address  # client IP captured


def test_credentials_never_reach_the_log(make_client, anon_client, db):
    c = make_client("operator")
    anon_client.post(LOGIN, json={"email": c.user.email, "password": "TopSecret-9999", "role": "operator", "organization_id": "ORG-TEST"})
    blob = json.dumps([[r.description, r.details, r.actor_email] for r in _rows(db)])
    assert "TopSecret-9999" not in blob and "scrypt$" not in blob


def test_sensitive_keys_are_scrubbed():
    from app.services.audit_service import _clean

    cleaned = _clean({"ok": 1, "password": "x", "Authorization": "y", "nested": {"api_token": "z", "keep": 2}})
    assert cleaned == {"ok": 1, "nested": {"keep": 2}}


def test_upload_is_recorded_with_actor_org_and_resource(make_client, no_worker, db):
    c = make_client("analyst", "ORG-A")
    aid = upload(c).json()["analysis_id"]
    row = _rows(db, action="analysis.created")[0]
    assert (row.actor_email, row.actor_role, row.organization_id) == (c.user.email, "analyst", "ORG-A")
    assert row.resource_type == "analysis" and row.resource_id == aid
    assert row.details["filename"] == "cctv.mp4"


def test_worker_outcomes_are_recorded_as_system(make_client, inline_worker, fake_ai, db):
    c = make_client("operator", "ORG-A")
    upload(c)
    done = _rows(db, action="analysis.completed")[0]
    assert done.actor_email == "system" and done.organization_id == "ORG-A"
    assert done.details["total_events"] == 2


def test_failed_analysis_is_recorded(make_client, inline_worker, db):
    c = make_client("operator", "ORG-A")
    upload(c)  # no fake AI -> fails
    failed = _rows(db, action="analysis.failed")[0]
    assert failed.result == "Failed" and "not installed" in failed.details["reason"]


def test_viewing_footage_is_recorded(make_client, inline_worker, fake_ai, db):
    c = make_client("operator", "ORG-A")
    aid = upload(c).json()["analysis_id"]
    c.get(f"/api/v1/analyses/{aid}/results")
    c.get(f"/api/v1/analyses/{aid}/evidence/EVT-000001")
    c.get(f"/api/v1/analyses/{aid}/video")
    c.get(f"/api/v1/analyses/{aid}/video", headers={"Range": "bytes=0-"})
    c.get(f"/api/v1/analyses/{aid}/video", headers={"Range": "bytes=2000-"})  # seeking: not logged
    actions = [r.action for r in _rows(db) if r.action.endswith(".viewed")]
    assert actions == ["results.viewed", "evidence.viewed", "video.viewed", "video.viewed"]
    ev = _rows(db, action="evidence.viewed")[0]
    assert ev.details == {"event_id": "EVT-000001"} and ev.resource_id == aid


def test_failed_view_attempts_are_not_logged_as_views(make_client, db):
    c = make_client("operator")
    c.get("/api/v1/analyses/analysis_000000000000/results")
    assert not [r for r in _rows(db) if r.action.endswith(".viewed")]


# ---------- the audit API ----------

def _seed(make_client, no_worker):
    a = make_client("organization_admin", "ORG-A")
    b = make_client("organization_admin", "ORG-B")
    upload(a), upload(b)
    return a, b


def test_audit_api_requires_audit_view_permission(make_client, anon_client):
    assert anon_client.get("/api/v1/audit-logs").status_code == 401
    for role in ("viewer", "operator"):
        assert make_client(role).get("/api/v1/audit-logs").status_code == 403
    for role in ("analyst", "organization_admin", "super_admin"):
        assert make_client(role).get("/api/v1/audit-logs").status_code == 200


def test_audit_api_is_scoped_to_own_organization(make_client, no_worker):
    a, b = _seed(make_client, no_worker)
    items_a = a.get("/api/v1/audit-logs").json()["items"]
    assert items_a and {i["organization_id"] for i in items_a} == {"ORG-A"}
    # an org admin cannot widen the scope with the organization_id parameter
    sneaky = a.get("/api/v1/audit-logs?organization_id=ORG-B").json()["items"]
    assert {i["organization_id"] for i in sneaky} == {"ORG-A"}


def test_super_admin_sees_all_and_can_filter_by_org(make_client, no_worker):
    _seed(make_client, no_worker)
    root = make_client("super_admin")
    orgs = {i["organization_id"] for i in root.get("/api/v1/audit-logs?limit=200").json()["items"]}
    assert {"ORG-A", "ORG-B"} <= orgs
    only_b = root.get("/api/v1/audit-logs?organization_id=org-b").json()["items"]
    assert only_b and {i["organization_id"] for i in only_b} == {"ORG-B"}


def test_audit_filters(make_client, no_worker, anon_client):
    a, _ = _seed(make_client, no_worker)
    anon_client.post(LOGIN, json={"email": a.user.email, "password": "bad-pass-1", "role": "organization_admin", "organization_id": "ORG-A"})

    def q(**params):
        return a.get("/api/v1/audit-logs", params=params).json()

    assert {i["action"] for i in q(action="analysis.created")["items"]} == {"analysis.created"}
    assert all(i["result"] == "Failed" for i in q(result="Failed")["items"]) and q(result="Failed")["total"] == 1
    assert all(i["module"] == "auth" for i in q(module="auth")["items"])
    assert q(actor=a.user.email.split("@")[0].upper())["total"] >= 1  # case-insensitive contains
    assert q(q="cctv.mp4")["total"] == 1
    assert q(date_from="2999-01-01T00:00:00Z")["total"] == 0
    assert q(date_to="2000-01-01T00:00:00Z")["total"] == 0
    assert q(actor="%")["total"] == 0  # LIKE wildcards are escaped, not interpreted
    assert a.get("/api/v1/audit-logs?result=Maybe").status_code == 422
    assert a.get("/api/v1/audit-logs?limit=1000").status_code == 422


def test_audit_pagination_and_order(make_client, no_worker):
    a, _ = _seed(make_client, no_worker)
    for _ in range(4):
        upload(a)
    full = a.get("/api/v1/audit-logs?limit=200").json()
    ids = [i["id"] for i in full["items"]]
    assert ids == sorted(ids, reverse=True)  # newest first
    p1 = a.get("/api/v1/audit-logs?limit=2").json()
    p2 = a.get("/api/v1/audit-logs?limit=2&offset=2").json()
    assert [i["id"] for i in p1["items"] + p2["items"]] == ids[:4]
    assert p1["total"] == full["total"]


def test_audit_log_is_read_only_through_the_api(make_client):
    c = make_client("super_admin")
    for method in ("post", "put", "patch", "delete"):
        assert getattr(c, method)("/api/v1/audit-logs").status_code == 405
        assert getattr(c, method)("/api/v1/audit-logs/1").status_code in (404, 405)


@pytest.mark.skipif(engine.dialect.name != "postgresql", reason="trigger is PostgreSQL-only")
def test_database_blocks_editing_or_deleting_audit_rows(make_client, no_worker, db):
    from app.database.audit_triggers import CREATE_APPEND_ONLY, DROP_APPEND_ONLY

    with engine.begin() as conn:  # tests build tables with create_all, so install the trigger
        for stmt in DROP_APPEND_ONLY + CREATE_APPEND_ONLY:
            conn.execute(text(stmt))
    try:
        upload(make_client())
        with pytest.raises(Exception, match="append-only"):
            with engine.begin() as conn:
                conn.execute(text("UPDATE audit_logs SET action = 'tampered'"))
        with pytest.raises(Exception, match="append-only"):
            with engine.begin() as conn:
                conn.execute(text("DELETE FROM audit_logs"))
        assert _rows(db)  # still there
    finally:
        db.rollback()  # release the read lock our `db` session holds on audit_logs, or DROP blocks
        with engine.begin() as conn:
            for stmt in DROP_APPEND_ONLY:
                conn.execute(text(stmt))
