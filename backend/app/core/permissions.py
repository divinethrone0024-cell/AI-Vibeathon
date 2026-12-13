"""Role -> permission map.

GENERATED from frontend/src/auth/auth.ts (ROLE_PERMISSIONS). The frontend only hides UI;
this is the copy the backend ENFORCES. tests/test_permissions_sync.py fails if they drift.
"""

ROLE_PERMISSIONS: dict[str, frozenset[str]] = {
    "super_admin": frozenset(
        {
            "platform.manage",
            "organizations.view",
            "organizations.manage",
            "users.view",
            "users.create",
            "users.update",
            "users.delete",
            "users.manage_roles",
            "cameras.view",
            "cameras.create",
            "cameras.update",
            "cameras.delete",
            "monitoring.view",
            "monitoring.control",
            "video.analyze",
            "audio.analyze",
            "events.investigate",
            "workflows.view",
            "workflows.create",
            "workflows.update",
            "workflows.delete",
            "workflows.duplicate",
            "workflows.validate",
            "workflows.execute",
            "workflows.history.view",
            "alerts.view",
            "alerts.acknowledge",
            "alerts.update",
            "alerts.resolve",
            "alerts.delete",
            "analytics.view",
            "audit.view",
            "settings.view",
            "settings.update",
        }
    ),
    "organization_admin": frozenset(
        {
            "users.view",
            "users.create",
            "users.update",
            "users.delete",
            "users.manage_roles",
            "cameras.view",
            "cameras.create",
            "cameras.update",
            "cameras.delete",
            "monitoring.view",
            "monitoring.control",
            "video.analyze",
            "audio.analyze",
            "events.investigate",
            "workflows.view",
            "workflows.create",
            "workflows.update",
            "workflows.delete",
            "workflows.duplicate",
            "workflows.validate",
            "workflows.execute",
            "workflows.history.view",
            "alerts.view",
            "alerts.acknowledge",
            "alerts.update",
            "alerts.resolve",
            "alerts.delete",
            "analytics.view",
            "audit.view",
            "settings.view",
            "settings.update",
        }
    ),
    "operator": frozenset(
        {
            "cameras.view",
            "monitoring.view",
            "monitoring.control",
            "video.analyze",
            "alerts.view",
            "alerts.acknowledge",
            "alerts.update",
            "alerts.resolve",
        }
    ),
    "analyst": frozenset(
        {
            "cameras.view",
            "monitoring.view",
            "video.analyze",
            "audio.analyze",
            "events.investigate",
            "workflows.view",
            "workflows.create",
            "workflows.update",
            "workflows.duplicate",
            "workflows.validate",
            "workflows.execute",
            "workflows.history.view",
            "alerts.view",
            "alerts.acknowledge",
            "analytics.view",
            "audit.view",
        }
    ),
    "viewer": frozenset(
        {
            "monitoring.view",
            "cameras.view",
            "alerts.view",
            "analytics.view",
        }
    ),
}

ROLES = tuple(ROLE_PERMISSIONS)


def has_permission(role: str, permission: str) -> bool:
    return permission in ROLE_PERMISSIONS.get(role, frozenset())


def permissions_for(role: str) -> list[str]:
    return sorted(ROLE_PERMISSIONS.get(role, frozenset()))
