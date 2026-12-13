
import { getOrganizations } from "./organizations";

export type UserRole =
  | "super_admin"
  | "organization_admin"
  | "operator"
  | "analyst"
  | "viewer";

export type DemoUser = {
  id: string;
  email: string;
  password: string;
  name: string;
  role: UserRole;
  organization: string;
  organizationId?: string;
};

export type AuthUser = Omit<DemoUser, "password">;

export type UserPermission =
  | "platform.manage"
  | "organizations.view"
  | "organizations.manage"
  | "users.view"
  | "users.create"
  | "users.update"
  | "users.delete"
  | "users.manage_roles"
  | "cameras.view"
  | "cameras.create"
  | "cameras.update"
  | "cameras.delete"
  | "monitoring.view"
  | "monitoring.control"
  | "video.analyze"
  | "audio.analyze"
  | "events.investigate"
  | "workflows.view"
  | "workflows.create"
  | "workflows.update"
  | "workflows.delete"
  | "workflows.duplicate"
  | "workflows.validate"
  | "workflows.execute"
  | "workflows.history.view"
  | "alerts.view"
  | "alerts.acknowledge"
  | "alerts.update"
  | "alerts.resolve"
  | "alerts.delete"
  | "analytics.view"
  | "audit.view"
  | "settings.view"
  | "settings.update";

const STORAGE_KEY = "nexus_demo_session";
const AUTH_EVENT = "nexus-auth-change";

export const DEMO_PASSWORD = "Nexus@123";

/**
 * Demo credentials are intentionally kept in the frontend only for local
 * development. Replace this list with server-issued sessions before release.
 */
export const demoAccounts: DemoUser[] = [
  {
    id: "USR-001",
    email: "superadmin@nexus.com",
    password: DEMO_PASSWORD,
    name: "Super Admin",
    role: "super_admin",
    organization: "NEXUS Platform",
  },
  {
    id: "USR-002",
    email: "admin@police.com",
    password: DEMO_PASSWORD,
    name: "Organization Admin",
    role: "organization_admin",
    organization: "Police Operations",
    organizationId: "ORG-2026-001",
  },
  {
    id: "USR-003",
    email: "operator@police.com",
    password: DEMO_PASSWORD,
    name: "Operator",
    role: "operator",
    organization: "Police Operations",
    organizationId: "ORG-2026-001",
  },
  {
    id: "USR-004",
    email: "analyst@police.com",
    password: DEMO_PASSWORD,
    name: "Security Manager",
    role: "analyst",
    organization: "Police Operations",
    organizationId: "ORG-2026-001",
  },
  {
    id: "USR-005",
    email: "viewer@police.com",
    password: DEMO_PASSWORD,
    name: "Viewer",
    role: "viewer",
    organization: "Police Operations",
    organizationId: "ORG-2026-001",
  },
];

/**
 * Central role-to-action permission map.
 *
 * Page access controls which modules a user can open.
 * Action permissions control what a user can do inside those modules.
 *
 * These are frontend permissions for the demo. The backend must enforce
 * the same permissions before production deployment.
 */
const ROLE_PERMISSIONS: Record<UserRole, readonly UserPermission[]> = {
  /**
   * SUPER ADMIN
   * Full platform-level access.
   * Organization-specific pages are still handled by the separate
   * Super Admin portal.
   */
  super_admin: [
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
  ],

  /**
   * ORGANIZATION ADMIN
   * Full management access within their own organization.
   * Does not receive platform-level organization management.
   */
  organization_admin: [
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
  ],

  /**
   * OPERATOR
   * Handles live monitoring and incident response.
   * Cannot manage users, cameras, or workflows.
   */
  operator: [
    "cameras.view",

    "monitoring.view",
    "monitoring.control",

    "video.analyze",

    "alerts.view",
    "alerts.acknowledge",
    "alerts.update",
    "alerts.resolve",
  ],

  /**
   * SECURITY MANAGER / ANALYST
   * Investigates events, analyzes video/audio and manages workflows.
   * Can validate and execute workflows, but cannot delete them.
   */
  analyst: [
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
  ],

  /**
   * VIEWER
   * Read-only access to permitted operational information.
   */
  viewer: [
    "monitoring.view",
    "cameras.view",
    "alerts.view",
    "analytics.view",
  ],
};

function notifyAuthChange(): void {
  if (typeof window !== "undefined") {
    window.dispatchEvent(new Event(AUTH_EVENT));
  }
}

function getCanonicalUser(
  email: string,
  role: UserRole
): AuthUser | null {
  const account = demoAccounts.find(
    (item) =>
      item.email.toLowerCase() === email.toLowerCase() &&
      item.role === role
  );

  if (!account) return null;

  const { password: _password, ...safeUser } = account;

  return safeUser;
}

function hasOrganizationAccess(user: AuthUser): boolean {
  if (user.role === "super_admin") {
    return !user.organizationId;
  }

  if (!user.organizationId) return false;

  const organization = getOrganizations().find(
    (item) => item.id === user.organizationId
  );

  return Boolean(
    organization &&
      organization.status === "active" &&
      organization.name.trim().toLowerCase() ===
        user.organization.trim().toLowerCase()
  );
}

/**
 * Authenticate against the local demo account list.
 * The selected portal role is checked against the account's assigned role.
 */
export function login(
  email: string,
  password: string,
  expectedRole: UserRole,
  organizationId?: string
): AuthUser | null {
  const normalizedEmail = email.trim().toLowerCase();

  const account = demoAccounts.find(
    (item) =>
      item.email.toLowerCase() === normalizedEmail &&
      item.password === password &&
      item.role === expectedRole
  );

  if (!account) return null;

  if (account.role === "super_admin") {
    if (organizationId?.trim()) return null;
  } else {
    const enteredOrganizationId = organizationId
      ?.trim()
      .toUpperCase();

    if (
      !enteredOrganizationId ||
      enteredOrganizationId !== account.organizationId?.toUpperCase()
    ) {
      return null;
    }
  }

  const safeUser = getCanonicalUser(
    account.email,
    account.role
  );

  if (!safeUser || !hasOrganizationAccess(safeUser)) {
    return null;
  }

  localStorage.setItem(STORAGE_KEY, JSON.stringify(safeUser));
  notifyAuthChange();

  return safeUser;
}

/**
 * Always reconstruct the session from the canonical account list.
 * Changes to role/name/organization fields in localStorage cannot grant access.
 */
export function getCurrentUser(): AuthUser | null {
  try {
    const stored = localStorage.getItem(STORAGE_KEY);

    if (!stored) return null;

    const parsed: unknown = JSON.parse(stored);

    if (!parsed || typeof parsed !== "object") {
      localStorage.removeItem(STORAGE_KEY);
      return null;
    }

    const session = parsed as Partial<AuthUser>;

    if (
      typeof session.email !== "string" ||
      typeof session.role !== "string" ||
      !isUserRole(session.role)
    ) {
      localStorage.removeItem(STORAGE_KEY);
      return null;
    }

    const canonicalUser = getCanonicalUser(
      session.email,
      session.role
    );

    if (
      !canonicalUser ||
      !hasOrganizationAccess(canonicalUser)
    ) {
      localStorage.removeItem(STORAGE_KEY);
      return null;
    }

    if (
      session.organizationId !== canonicalUser.organizationId ||
      session.organization !== canonicalUser.organization
    ) {
      localStorage.removeItem(STORAGE_KEY);
      return null;
    }

    return canonicalUser;
  } catch {
    localStorage.removeItem(STORAGE_KEY);
    return null;
  }
}

/**
 * Pages each role is allowed to open.
 *
 * These names must match the page names used by the dashboard navigation.
 */
const ROLE_PAGE_ACCESS: Record<UserRole, readonly string[]> = {
  // Super Admin uses the separate platform portal.
  super_admin: [],

  organization_admin: [
    "Overview",
    "Live Monitoring",
    "Video Sources",
    "Video Intelligence",
    "Audio Intelligence",
    "Event Radar",
    "Workflow Studio",
    "Workflow History",
    "Alerts & Incidents",
    "User Management",
    "Analytics",
    "Audit Logs",
    "Settings",
    "Organization",
    "Organization Settings",
  ],

  operator: [
    "Overview",
    "Live Monitoring",
    "Video Sources",
    "Video Intelligence",
    "Alerts & Incidents",
  ],

  analyst: [
    "Overview",
    "Live Monitoring",
    "Video Sources",
    "Video Intelligence",
    "Audio Intelligence",
    "Event Radar",
    "Workflow Studio",
    "Workflow History",
    "Alerts & Incidents",
    "Analytics",
    "Audit Logs",
  ],

  viewer: [
    "Overview",
    "Live Monitoring",
    "Alerts & Incidents",
  ],
};

/**
 * Returns the pages accessible to a role.
 */
export function getAllowedPagesForRole(
  role: UserRole
): string[] {
  return [...ROLE_PAGE_ACCESS[role]];
}

/**
 * Checks whether a role can open a page.
 */
export function canAccessPage(
  role: UserRole,
  page: string
): boolean {
  return ROLE_PAGE_ACCESS[role].includes(page);
}

/**
 * Returns every action permission assigned to a role.
 */
export function getPermissionsForRole(
  role: UserRole
): UserPermission[] {
  return [...ROLE_PERMISSIONS[role]];
}

/**
 * Checks whether a role has a particular action permission.
 */
export function hasPermission(
  role: UserRole,
  permission: UserPermission
): boolean {
  return ROLE_PERMISSIONS[role].includes(permission);
}

/**
 * Checks whether a role has at least one of the supplied permissions.
 */
export function hasAnyPermission(
  role: UserRole,
  permissions: UserPermission[]
): boolean {
  return permissions.some((permission) =>
    hasPermission(role, permission)
  );
}

/**
 * Checks whether a role has every supplied permission.
 */
export function hasAllPermissions(
  role: UserRole,
  permissions: UserPermission[]
): boolean {
  return permissions.every((permission) =>
    hasPermission(role, permission)
  );
}

export function isUserRole(value: string): value is UserRole {
  return [
    "super_admin",
    "organization_admin",
    "operator",
    "analyst",
    "viewer",
  ].includes(value);
}

export function getHomeRoute(role: UserRole): string {
  if (role === "super_admin") return "/super-admin";
  if (role === "organization_admin") return "/organization";

  return "/app";
}

export function logout(): void {
  localStorage.removeItem(STORAGE_KEY);
  notifyAuthChange();
}

export function subscribeToAuthChanges(
  callback: () => void
): () => void {
  if (typeof window === "undefined") {
    return () => undefined;
  }

  const handleStorage = (event: StorageEvent) => {
    if (event.key === STORAGE_KEY || event.key === null) {
      callback();
    }
  };

  window.addEventListener(AUTH_EVENT, callback);
  window.addEventListener("storage", handleStorage);

  return () => {
    window.removeEventListener(AUTH_EVENT, callback);
    window.removeEventListener("storage", handleStorage);
  };
}

export function getRoleLabel(role: UserRole): string {
  const labels: Record<UserRole, string> = {
    super_admin: "Super Administrator",
    organization_admin: "Organization Administrator",
    operator: "Operator",
    analyst: "Security Manager",
    viewer: "Viewer",
  };

  return labels[role];
}
