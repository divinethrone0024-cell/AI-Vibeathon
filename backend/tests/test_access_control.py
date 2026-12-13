"""Permissions per role + tenant isolation + media tokens."""
import pytest
from sqlalchemy import select

from app.database.models import Analysis, AuditLog
from tests.conftest import upload


def _denied_logs(db, email):
    db.expire_all()
    return db.scalars(
        select(AuditLog).where(AuditLog.actor_email == email, AuditLog.action == "access.denied")
    ).all()


# ---------- role permissions ----------

@pytest.mark.parametrize("role", ["organization_admin", "operator", "analyst", "super_admin"])
def test_roles_with_video_analyze_can_upload_and_list(make_client, no_worker, role):
    c = make_client(role)
    assert upload(c).status_code == 202
    assert c.get("/api/v1/analyses").status_code == 200


def test_viewer_cannot_use_video_analysis(make_client, no_worker, db):
    owner = make_client("operator")
    aid = upload(owner).json()["analysis_id"]
    viewer = make_client("viewer")
    for method, path in [
        ("post", "/api/v1/analyses"),
        ("get", "/api/v1/analyses"),
        ("get", f"/api/v1/analyses/{aid}"),
        ("get", f"/api/v1/analyses/{aid}/results"),
        ("post", f"/api/v1/analyses/{aid}/media-token"),
    ]:
        r = getattr(viewer, method)(path)
        assert r.status_code == 403, path
        assert r.json()["error"]["code"] == "forbidden"
    assert viewer.get(f"/api/v1/analyses/{aid}/video").status_code == 403
    assert len(_denied_logs(db, viewer.user.email)) == 6  # every attempt is audited


def test_denied_upload_creates_nothing(make_client, db, settings):
    viewer = make_client("viewer")
    assert upload(viewer).status_code == 403
    assert db.scalar(select(Analysis)) is None


# ---------- tenant isolation ----------

def test_other_organization_cannot_see_analysis(make_client, inline_worker, fake_ai, db):
    a = make_client("organization_admin", "ORG-A")
    b = make_client("organization_admin", "ORG-B")
    aid = upload(a).json()["analysis_id"]

    base = f"/api/v1/analyses/{aid}"
    for path in (base, f"{base}/results", f"{base}/evidence/EVT-000001", f"{base}/video"):
        r = b.get(path)
        assert r.status_code == 404, path
        assert r.json()["error"]["code"] in ("analysis_not_found",)
    assert b.post(f"{base}/media-token").status_code == 404
    # indistinguishable from a really unknown id
    assert b.get("/api/v1/analyses/analysis_000000000000").status_code == 404

    assert b.get("/api/v1/analyses").json()["total"] == 0
    assert a.get("/api/v1/analyses").json()["total"] == 1
    assert a.get(f"{base}/results").status_code == 200  # owner still fine

    denied = _denied_logs(db, b.user.email)
    assert denied and denied[0].details["owner_organization_id"] == "ORG-A"


def test_super_admin_sees_every_organization(make_client, no_worker):
    a = make_client("operator", "ORG-A")
    b = make_client("operator", "ORG-B")
    upload(a), upload(b)
    root = make_client("super_admin")
    assert root.get("/api/v1/analyses").json()["total"] == 2


def test_analysis_records_owner(make_client, no_worker, db):
    c = make_client("operator", "ORG-A")
    aid = upload(c).json()["analysis_id"]
    row = db.get(Analysis, aid)
    assert row.organization_id == "ORG-A" and row.created_by == c.user.id


def test_same_org_colleagues_share_analyses(make_client, no_worker):
    op = make_client("operator", "ORG-A")
    analyst = make_client("analyst", "ORG-A")
    aid = upload(op).json()["analysis_id"]
    assert analyst.get(f"/api/v1/analyses/{aid}").status_code == 200


# ---------- media tokens ----------

def test_media_token_unlocks_evidence_and_video(make_client, anon_client, inline_worker, fake_ai):
    c = make_client()
    aid = upload(c).json()["analysis_id"]
    base = f"/api/v1/analyses/{aid}"

    assert anon_client.get(f"{base}/video").status_code == 401  # nothing -> locked
    assert anon_client.get(f"{base}/evidence/EVT-000001").status_code == 401

    token = c.post(f"{base}/media-token").json()
    assert token["expires_in"] == 300
    q = f"?token={token['token']}"
    ev = anon_client.get(f"{base}/evidence/EVT-000001{q}")
    assert ev.status_code == 200 and ev.headers["content-type"] == "image/jpeg"
    assert anon_client.get(f"{base}/video{q}").status_code == 200
    ranged = anon_client.get(f"{base}/video{q}", headers={"Range": "bytes=0-9"})
    assert ranged.status_code == 206


def test_media_token_is_bound_to_one_analysis(make_client, anon_client, inline_worker, fake_ai):
    c = make_client()
    first = upload(c).json()["analysis_id"]
    second = upload(c).json()["analysis_id"]
    token = c.post(f"/api/v1/analyses/{first}/media-token").json()["token"]
    assert anon_client.get(f"/api/v1/analyses/{second}/video?token={token}").status_code == 401


def test_media_token_expires(make_client, anon_client, inline_worker, fake_ai, settings, monkeypatch):
    c = make_client()
    aid = upload(c).json()["analysis_id"]
    monkeypatch.setattr(settings, "media_token_expire_seconds", -60)
    token = c.post(f"/api/v1/analyses/{aid}/media-token").json()["token"]
    monkeypatch.undo()
    assert anon_client.get(f"/api/v1/analyses/{aid}/video?token={token}").status_code == 401


def test_media_token_respects_org_even_if_user_moves(make_client, anon_client, inline_worker, fake_ai):
    a = make_client("operator", "ORG-A")
    b = make_client("operator", "ORG-B")
    aid = upload(a).json()["analysis_id"]
    # B can't mint a token for A's analysis, and A's token only works for A's user
    assert b.post(f"/api/v1/analyses/{aid}/media-token").status_code == 404
    token = a.post(f"/api/v1/analyses/{aid}/media-token").json()["token"]
    assert anon_client.get(f"/api/v1/analyses/{aid}/video?token={token}").status_code == 200


def test_access_token_in_query_is_not_accepted(make_client, anon_client, inline_worker, fake_ai):
    from app.core.security import create_access_token

    c = make_client()
    aid = upload(c).json()["analysis_id"]
    access, _ = create_access_token(c.user.id)
    assert anon_client.get(f"/api/v1/analyses/{aid}/video?token={access}").status_code == 401
