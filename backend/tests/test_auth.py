from datetime import timedelta

import pytest
from sqlalchemy import select

from app.core import security
from app.database.models import AuditLog, User
from tests.conftest import PASSWORD, auth_headers, make_user

LOGIN = "/api/v1/auth/login"


def _body(user, **override):
    body = {
        "email": user.email,
        "password": PASSWORD,
        "role": user.role,
        "organization_id": user.organization_id,
    }
    body.update(override)
    return body


# ---------- hashing ----------

def test_password_hashing():
    h1, h2 = security.hash_password("Secret#123"), security.hash_password("Secret#123")
    assert h1 != h2  # unique salts
    assert security.verify_password("Secret#123", h1)
    assert not security.verify_password("secret#123", h1)
    assert "Secret#123" not in h1
    for junk in ("", "garbage", "scrypt$1$2$3$x$y", "md5$a$b"):
        assert security.verify_password("x", junk) is False


def test_weak_password_rejected():
    with pytest.raises(ValueError):
        security.check_password_strength("short")


# ---------- login ----------

def test_login_success_returns_token_user_and_permissions(anon_client):
    user = make_user("operator")
    r = anon_client.post(LOGIN, json=_body(user))
    assert r.status_code == 200
    body = r.json()
    assert body["token_type"] == "bearer" and body["expires_in"] == 3600
    assert body["user"]["role"] == "operator"
    assert body["user"]["organization_id"] == "ORG-TEST"
    assert "video.analyze" in body["user"]["permissions"]
    assert "users.delete" not in body["user"]["permissions"]
    assert "password" not in str(body).lower().replace("password", "", 0) or "hash" not in str(body)

    me = anon_client.get("/api/v1/auth/me", headers={"Authorization": f"Bearer {body['access_token']}"})
    assert me.status_code == 200 and me.json()["email"] == user.email


def test_email_is_case_and_space_insensitive_and_org_case_insensitive(anon_client):
    user = make_user("analyst")
    r = anon_client.post(LOGIN, json=_body(user, email=f"  {user.email.upper()} ", organization_id="org-test"))
    assert r.status_code == 200


def test_super_admin_logs_in_without_org(anon_client):
    user = make_user("super_admin")
    assert anon_client.post(LOGIN, json=_body(user, organization_id=None)).status_code == 200


@pytest.mark.parametrize(
    "role,override",
    [
        ("operator", {"password": "wrong-password"}),
        ("operator", {"email": "nobody@example.com"}),
        ("operator", {"role": "viewer"}),  # right account, wrong portal role
        ("operator", {"organization_id": "ORG-OTHER"}),
        ("operator", {"organization_id": None}),
        ("super_admin", {"organization_id": "ORG-TEST"}),  # super admin must not give an org
    ],
)
def test_bad_credentials_all_look_identical(anon_client, role, override):
    user = make_user(role)
    r = anon_client.post(LOGIN, json=_body(user, **override))
    assert r.status_code == 401
    assert r.json()["error"] == {
        "code": "invalid_credentials",
        "message": "Invalid email, password, role or organization",
    }


def test_inactive_user_cannot_log_in(anon_client):
    user = make_user("operator", active=False)
    assert anon_client.post(LOGIN, json=_body(user)).status_code == 401


def test_login_validation_errors(anon_client):
    assert anon_client.post(LOGIN, json={"email": "a@b.com"}).status_code == 422
    assert anon_client.post(LOGIN, json={"email": "a@b.com", "password": "x", "role": "root"}).status_code == 422
    assert anon_client.post(LOGIN, json={"email": "notanemail", "password": "x", "role": "viewer"}).status_code == 422


def test_lockout_after_repeated_failures(anon_client):
    user = make_user("operator")
    other = make_user("operator")
    for _ in range(5):
        assert anon_client.post(LOGIN, json=_body(user, password="bad")).status_code == 401
    # now locked, even with the CORRECT password
    r = anon_client.post(LOGIN, json=_body(user))
    assert r.status_code == 429 and r.json()["error"]["code"] == "too_many_attempts"
    assert "Retry-After" in r.headers
    # other accounts are unaffected
    assert anon_client.post(LOGIN, json=_body(other)).status_code == 200


def test_successful_login_resets_failure_count(anon_client):
    user = make_user("operator")
    for _ in range(4):
        anon_client.post(LOGIN, json=_body(user, password="bad"))
    assert anon_client.post(LOGIN, json=_body(user)).status_code == 200
    for _ in range(4):  # 4 more failures must NOT lock (counter restarted at the success)
        assert anon_client.post(LOGIN, json=_body(user, password="bad")).status_code == 401
    assert anon_client.post(LOGIN, json=_body(user)).status_code == 200


def test_login_updates_last_login(anon_client, db):
    user = make_user("operator")
    anon_client.post(LOGIN, json=_body(user))
    db.expire_all()
    assert db.get(User, user.id).last_login_at is not None


# ---------- tokens ----------

def test_missing_or_garbage_token_is_401(anon_client):
    r = anon_client.get("/api/v1/analyses")
    assert r.status_code == 401
    assert r.headers["www-authenticate"] == "Bearer"
    assert r.json()["error"]["code"] == "not_authenticated"
    for bad in ("Bearer nonsense", "Bearer a.b.c", "Basic abc"):
        assert anon_client.get("/api/v1/analyses", headers={"Authorization": bad}).status_code == 401


def test_expired_token_rejected(anon_client, settings, monkeypatch):
    user = make_user("operator")
    monkeypatch.setattr(settings, "jwt_expire_minutes", -5)
    r = anon_client.get("/api/v1/auth/me", headers=auth_headers(user))
    assert r.status_code == 401 and "expired" in r.json()["error"]["message"]


def test_token_signed_with_other_secret_rejected(anon_client, settings, monkeypatch):
    user = make_user("operator")
    monkeypatch.setattr(settings, "jwt_secret", "a-completely-different-secret-" + "y" * 20)
    headers = auth_headers(user)
    monkeypatch.undo()
    assert anon_client.get("/api/v1/auth/me", headers=headers).status_code == 401


def test_token_of_deactivated_or_deleted_user_stops_working(anon_client, db):
    user = make_user("operator")
    headers = auth_headers(user)
    assert anon_client.get("/api/v1/auth/me", headers=headers).status_code == 200
    db.get(User, user.id).is_active = False
    db.commit()
    assert anon_client.get("/api/v1/auth/me", headers=headers).status_code == 401
    db.delete(db.get(User, user.id))
    db.commit()
    assert anon_client.get("/api/v1/auth/me", headers=headers).status_code == 401


def test_media_token_cannot_be_used_as_access_token(anon_client):
    user = make_user("operator")
    token, _ = security.create_media_token(user.id, "analysis_000000000000")
    assert anon_client.get("/api/v1/auth/me", headers={"Authorization": f"Bearer {token}"}).status_code == 401


def test_refuses_to_run_without_secret(settings, monkeypatch):
    monkeypatch.setattr(settings, "jwt_secret", "too-short")
    with pytest.raises(RuntimeError, match="JWT_SECRET"):
        security.ensure_secret_configured()


def test_health_stays_public(anon_client):
    assert anon_client.get("/health").status_code == 200
