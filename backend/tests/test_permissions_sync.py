"""Fails if the backend's permission table drifts from the frontend's ROLE_PERMISSIONS."""
import re
from pathlib import Path

import pytest

from app.core.permissions import ROLE_PERMISSIONS

FRONTEND_AUTH = Path(__file__).resolve().parents[2] / "frontend" / "src" / "auth" / "auth.ts"


@pytest.mark.skipif(not FRONTEND_AUTH.is_file(), reason="frontend/ not next to backend/")
def test_permissions_match_frontend():
    source = FRONTEND_AUTH.read_text(encoding="utf-8")
    block = source[source.index("const ROLE_PERMISSIONS") : source.index("function notifyAuthChange")]
    block = re.sub(r"/\*.*?\*/", "", block, flags=re.S)
    frontend = {
        m.group(1): set(re.findall(r'"([\w.]+)"', m.group(2)))
        for m in re.finditer(r"(\w+):\s*\[(.*?)\]", block, flags=re.S)
    }
    assert frontend, "could not parse frontend permissions"
    assert {r: set(p) for r, p in ROLE_PERMISSIONS.items()} == frontend


def test_least_privilege_sanity():
    assert "video.analyze" not in ROLE_PERMISSIONS["viewer"]
    assert "audit.view" not in ROLE_PERMISSIONS["operator"]
    assert "platform.manage" not in ROLE_PERMISSIONS["organization_admin"]
