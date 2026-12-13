
import { useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import {
  Activity,
  AlertTriangle,
  Bell,
  Building2,
  Camera,
  ChevronRight,
  Clock3,
  FileText,
  HardDrive,
  LayoutDashboard,
  LogOut,
  Menu,
  PanelLeftClose,
  PanelLeftOpen,
  Settings,
  ShieldCheck,
  Users,
  Video,
  Workflow,
  Zap,
  X,
} from "lucide-react";

import {
  getCurrentUser,
  getRoleLabel,
  logout,
  canAccessPage,
  hasPermission,
  type UserPermission,
} from "../auth/auth";
import { getOrganizations } from "../auth/organizations";

import UserManagement from "../features/users/UserManagement";
import VideoSources from "../features/video/VideoSources";
import WorkflowStudio from "../features/workflows/WorkflowStudio";
import AlertsCenter from "../features/alerts/AlertsCenter";
import AuditLogs from "../features/audit/AuditLogs";
import AnalyticsDashboard from "../features/analytics/AnalyticsDashboard";
import OrganizationSettings from "../features/organization/OrganizationSettings";

type StoredAlert = {
  id?: string;
  organizationId?: string;
  title?: string;
  description?: string;
  severity?: string;
  status?: string;
  source?: string;
  location?: string;
  timestamp?: string;
};

type ManagedUser = {
  id?: string;
  organizationId?: string;
  name?: string;
  email?: string;
  role?: string;
  status?: string;
};

type WorkflowRecord = {
  id?: string;
  organizationId?: string;
  name?: string;
  status?: string;
};

type VideoRecord = {
  id: string;
  organizationId: string;
  size: number;
};

type VideoStats = {
  count: number;
  storage: number;
};

type NavigationItem = {
  label: string;
  icon: typeof Users;
  page: string;
  permission?: UserPermission;
};

const VIDEO_DATABASE_NAME = "nexus-video-library";
const VIDEO_STORE_NAME = "videos";

function readArray<T,>(key: string): T[] {
  try {
    const value = localStorage.getItem(key);

    if (!value) return [];

    const parsed: unknown = JSON.parse(value);

    return Array.isArray(parsed) ? (parsed as T[]) : [];
  } catch {
    return [];
  }
}

function getOrganizationRecords<T extends { organizationId?: string }>(
  records: T[],
  organizationId?: string
): T[] {
  if (!organizationId) return [];

  return records.filter(
    (record) => record.organizationId === organizationId
  );
}

function formatSize(bytes: number) {
  if (bytes < 1024 * 1024) {
    return `${(bytes / 1024).toFixed(1)} KB`;
  }

  if (bytes < 1024 * 1024 * 1024) {
    return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  }

  return `${(bytes / (1024 * 1024 * 1024)).toFixed(2)} GB`;
}

function formatTime(value?: string) {
  if (!value) return "Time unavailable";

  const date = new Date(value);

  if (Number.isNaN(date.getTime())) {
    return "Time unavailable";
  }

  const elapsed = Math.max(0, Date.now() - date.getTime());
  const minutes = Math.floor(elapsed / 60000);

  if (minutes < 1) return "Just now";
  if (minutes < 60) return `${minutes} min ago`;

  const hours = Math.floor(minutes / 60);

  if (hours < 24) return `${hours} hr ago`;

  return date.toLocaleDateString(undefined, {
    day: "numeric",
    month: "short",
  });
}

function severityClass(severity?: string) {
  switch ((severity ?? "").toLowerCase()) {
    case "critical":
      return "border-red-500/20 bg-red-500/10 text-red-300";
    case "high":
      return "border-orange-500/20 bg-orange-500/10 text-orange-300";
    case "medium":
      return "border-amber-500/20 bg-amber-500/10 text-amber-300";
    default:
      return "border-slate-500/20 bg-slate-500/10 text-slate-300";
  }
}

function loadOrganizationVideoStats(
  organizationId: string
): Promise<VideoStats> {
  return new Promise((resolve) => {
    if (typeof indexedDB === "undefined") {
      resolve({ count: 0, storage: 0 });
      return;
    }

    const request = indexedDB.open(VIDEO_DATABASE_NAME, 1);

    request.onerror = () => {
      resolve({ count: 0, storage: 0 });
    };

    request.onupgradeneeded = () => {
      request.transaction?.abort();
    };

    request.onsuccess = () => {
      const database = request.result;

      if (!database.objectStoreNames.contains(VIDEO_STORE_NAME)) {
        database.close();
        resolve({ count: 0, storage: 0 });
        return;
      }

      try {
        const transaction = database.transaction(
          VIDEO_STORE_NAME,
          "readonly"
        );

        const store = transaction.objectStore(VIDEO_STORE_NAME);

        if (!store.indexNames.contains("organizationId")) {
          database.close();
          resolve({ count: 0, storage: 0 });
          return;
        }

        const index = store.index("organizationId");

        const recordsRequest = index.getAll(
          IDBKeyRange.only(organizationId)
        );

        recordsRequest.onsuccess = () => {
          const records = recordsRequest.result as VideoRecord[];

          resolve({
            count: records.length,
            storage: records.reduce(
              (total, record) => total + (record.size || 0),
              0
            ),
          });
        };

        recordsRequest.onerror = () => {
          resolve({ count: 0, storage: 0 });
        };

        transaction.oncomplete = () => database.close();

        transaction.onerror = () => {
          database.close();
          resolve({ count: 0, storage: 0 });
        };
      } catch {
        database.close();
        resolve({ count: 0, storage: 0 });
      }
    };
  });
}

function StatCard({
  label,
  value,
  detail,
  icon: Icon,
  accent,
}: {
  label: string;
  value: string | number;
  detail: string;
  icon: typeof Users;
  accent: string;
}) {
  return (
    <div className="rounded-2xl border border-white/[0.07] bg-[#0D1521] p-5 transition hover:border-white/[0.13]">
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className="text-xs font-medium text-slate-400">
            {label}
          </p>

          <p className="mt-3 text-3xl font-semibold tracking-tight text-white">
            {value}
          </p>
        </div>

        <div
          className={`flex h-10 w-10 items-center justify-center rounded-xl ${accent}`}
        >
          <Icon size={19} />
        </div>
      </div>

      <p className="mt-4 text-[11px] leading-5 text-slate-500">
        {detail}
      </p>
    </div>
  );
}

export default function OrganizationAdminPage() {
  const navigate = useNavigate();

  const user = getCurrentUser();
  const organizationId = user?.organizationId;
  const role = user?.role;

  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [mobileSidebarOpen, setMobileSidebarOpen] = useState(false);
  const [activeSection, setActiveSection] = useState("Overview");

  const can = (permission: UserPermission) =>
    Boolean(role && hasPermission(role, permission));

  const canOpenPage = (page: string) =>
    Boolean(role && canAccessPage(role, page));

  const organization = useMemo(() => {
    const organizations = getOrganizations();

    return (
      organizations.find((item) => item.id === organizationId) ??
      organizations.find(
        (item) =>
          item.name.toLowerCase() ===
          (user?.organization ?? "").toLowerCase()
      )
    );
  }, [organizationId, user?.organization]);

  const [teamMembers, setTeamMembers] = useState<ManagedUser[]>([]);
  const [workflows, setWorkflows] = useState<WorkflowRecord[]>([]);
  const [alerts, setAlerts] = useState<StoredAlert[]>([]);

  const [videoStats, setVideoStats] = useState<VideoStats>({
    count: 0,
    storage: 0,
  });

  const [videoStatsLoading, setVideoStatsLoading] = useState(true);

  useEffect(() => {
    if (!organizationId) {
      setTeamMembers([]);
      setWorkflows([]);
      setAlerts([]);
      setVideoStats({ count: 0, storage: 0 });
      setVideoStatsLoading(false);
      return;
    }

    const loadDashboardData = () => {
      setTeamMembers(
        getOrganizationRecords(
          readArray<ManagedUser>("nexus-managed-users"),
          organizationId
        )
      );

      setWorkflows(
        getOrganizationRecords(
          readArray<WorkflowRecord>("nexus-workflows-v1"),
          organizationId
        )
      );

      setAlerts(
        readArray<StoredAlert>(
          `nexus-alerts-v2:${organizationId}`
        )
      );
    };

    const loadVideos = async () => {
      setVideoStatsLoading(true);

      const result = await loadOrganizationVideoStats(organizationId);

      setVideoStats(result);
      setVideoStatsLoading(false);
    };

    loadDashboardData();
    void loadVideos();

    const handleStorageChange = (event: StorageEvent) => {
      if (
        !event.key ||
        [
          "nexus-managed-users",
          "nexus-workflows-v1",
          `nexus-alerts-v2:${organizationId}`,
          "nexus-alerts-v1",
        ].includes(event.key)
      ) {
        loadDashboardData();
      }
    };

    const handleWorkflowsChange = () => {
      loadDashboardData();
    };

    const handleAlertsChange = () => {
      loadDashboardData();
    };

    const handleVideoLibraryChange = () => {
      void loadVideos();
    };

    window.addEventListener("storage", handleStorageChange);

    window.addEventListener(
      "nexus-workflows-change",
      handleWorkflowsChange
    );

    window.addEventListener(
      "nexus-alerts-change",
      handleAlertsChange
    );

    window.addEventListener(
      "nexus-video-library-change",
      handleVideoLibraryChange
    );

    return () => {
      window.removeEventListener("storage", handleStorageChange);

      window.removeEventListener(
        "nexus-workflows-change",
        handleWorkflowsChange
      );

      window.removeEventListener(
        "nexus-alerts-change",
        handleAlertsChange
      );

      window.removeEventListener(
        "nexus-video-library-change",
        handleVideoLibraryChange
      );
    };
  }, [organizationId]);

  useEffect(() => {
    const handleResize = () => {
      if (window.innerWidth >= 1024) {
        setMobileSidebarOpen(false);
      }
    };

    window.addEventListener("resize", handleResize);

    return () => window.removeEventListener("resize", handleResize);
  }, []);

  const activeMembers = teamMembers.filter(
    (member) =>
      (member.status ?? "Active").toLowerCase() === "active"
  ).length;

  const activeAlerts = alerts.filter(
    (alert) =>
      !["resolved", "dismissed"].includes(
        (alert.status ?? "").toLowerCase()
      )
  ).length;

  const activeWorkflows = workflows.filter(
    (workflow) =>
      !["disabled", "inactive", "archived"].includes(
        (workflow.status ?? "").toLowerCase()
      )
  ).length;

  const recentAlerts = [...alerts]
    .sort((a, b) => {
      const aTime = a.timestamp
        ? new Date(a.timestamp).getTime()
        : 0;

      const bTime = b.timestamp
        ? new Date(b.timestamp).getTime()
        : 0;

      return bTime - aTime;
    })
    .slice(0, 4);

  const handleLogout = () => {
    logout();
    navigate("/login", { replace: true });
  };

  const navigationItems: NavigationItem[] = [
    {
      label: "Overview",
      icon: LayoutDashboard,
      page: "Overview",
    },
    {
      label: "Team Management",
      icon: Users,
      page: "User Management",
      permission: "users.view",
    },
    {
      label: "Video Sources",
      icon: Camera,
      page: "Video Sources",
      permission: "cameras.view",
    },
    {
      label: "Workflows",
      icon: Workflow,
      page: "Workflow Studio",
      permission: "workflows.view",
    },
    {
      label: "Alerts & Incidents",
      icon: Bell,
      page: "Alerts & Incidents",
      permission: "alerts.view",
    },
    {
      label: "Analytics",
      icon: Activity,
      page: "Analytics",
      permission: "analytics.view",
    },
    {
      label: "Audit Logs",
      icon: FileText,
      page: "Audit Logs",
      permission: "audit.view",
    },
    {
      label: "Organization Settings",
      icon: Settings,
      page: "Organization Settings",
      permission: "settings.view",
    },
  ];

  const visibleNavigationItems = navigationItems.filter((item) => {
    if (!role) return false;

    const pageAllowed = canAccessPage(role, item.page);

    const permissionAllowed =
      !item.permission || can(item.permission);

    return pageAllowed && permissionAllowed;
  });

  const canManageUsers =
    can("users.create") ||
    can("users.update") ||
    can("users.delete");

  const canManageCameras =
    can("cameras.create") ||
    can("cameras.update") ||
    can("cameras.delete");

  const canManageWorkflows =
    can("workflows.create") ||
    can("workflows.update") ||
    can("workflows.delete");

  const canManageAlerts =
    can("alerts.acknowledge") ||
    can("alerts.update") ||
    can("alerts.resolve");

  const modules = [
    {
      title: "User & Role Management",
      description: canManageUsers
        ? "Manage team members and assign role-based permissions."
        : "View organization team members and their assigned roles.",
      icon: Users,
      tag: "Available",
      visible: can("users.view"),
      permission: "users.view" as UserPermission,
      actionLabel: "Open team",
      section: "Team Management",
    },
    {
      title: "Camera & Video Sources",
      description: canManageCameras
        ? "Review footage and manage this organization's video sources."
        : "View uploaded footage and registered video sources.",
      icon: Video,
      tag: "Available",
      visible: can("cameras.view"),
      permission: "cameras.view" as UserPermission,
      actionLabel: "Open sources",
      section: "Video Sources",
    },
    {
      title: "Workflow Management",
      description: canManageWorkflows
        ? "Create, configure and manage organization detection workflows."
        : "Review available detection workflows.",
      icon: Workflow,
      tag: "In progress",
      visible: can("workflows.view"),
      permission: "workflows.view" as UserPermission,
      actionLabel: "Open workflows",
      section: "Workflows",
    },
    {
      title: "Alerts & Incidents",
      description: canManageAlerts
        ? "Review alerts and manage incident response and resolution."
        : "View alerts and incident information.",
      icon: Bell,
      tag: "In progress",
      visible: can("alerts.view"),
      permission: "alerts.view" as UserPermission,
      actionLabel: "Open alerts",
      section: "Alerts & Incidents",
    },
    {
      title: "Organization Analytics",
      description:
        "Explore organization activity, detection trends, alert patterns and workflow performance using clearly labelled demo data.",
      icon: Activity,
      tag: "Available",
      visible: can("analytics.view"),
      permission: "analytics.view" as UserPermission,
      actionLabel: "Open analytics",
      section: "Analytics",
    },
    {
      title: "Audit Logs",
      description:
        "Review administrative activity and organization-level access history.",
      icon: FileText,
      tag: "Available",
      visible: can("audit.view"),
      permission: "audit.view" as UserPermission,
      actionLabel: "Open audit logs",
      section: "Audit Logs",
    },
    {
      title: "Organization Settings",
      description:
        "Configure organization preferences, notifications, security and monitoring.",
      icon: Settings,
      tag: "Available",
      visible: can("settings.view"),
      permission: "settings.view" as UserPermission,
      actionLabel: "Open settings",
      section: "Organization Settings",
    },
  ].filter((module) => module.visible);

  const initials = (user?.name ?? "OA")
    .split(/\s+/)
    .slice(0, 2)
    .map((part) => part[0])
    .join("")
    .toUpperCase();

  // If a role changes or a page is no longer permitted,
  // return to Overview.
  useEffect(() => {
    if (!role) return;

    const currentItem = navigationItems.find(
      (item) => item.label === activeSection
    );

    if (
      activeSection !== "Overview" &&
      (!currentItem ||
        !canAccessPage(role, currentItem.page) ||
        (currentItem.permission &&
          !hasPermission(role, currentItem.permission)))
    ) {
      setActiveSection("Overview");
    }
  }, [activeSection, role]);

  if (!user || !organizationId || user.role === "super_admin") {
    return (
      <main className="flex min-h-screen items-center justify-center bg-[#080D16] px-5 text-slate-100">
        <div className="max-w-md rounded-2xl border border-white/[0.08] bg-[#0D1521] p-7 text-center">
          <ShieldCheck
            size={28}
            className="mx-auto text-blue-400"
          />

          <h1 className="mt-4 text-lg font-semibold text-white">
            Organization access unavailable
          </h1>

          <p className="mt-2 text-sm leading-6 text-slate-400">
            This console requires a valid organization account.
          </p>

          <button
            type="button"
            onClick={handleLogout}
            className="mt-5 rounded-lg border border-white/10 px-4 py-2 text-xs text-slate-200 hover:bg-white/[0.05]"
          >
            Return to login
          </button>
        </div>
      </main>
    );
  }

  return (
    <main className="min-h-screen bg-[#080D16] text-slate-100">
      <div className="flex min-h-screen">
        {mobileSidebarOpen && (
          <button
            type="button"
            aria-label="Close navigation"
            onClick={() => setMobileSidebarOpen(false)}
            className="fixed inset-0 z-40 bg-black/70 backdrop-blur-sm lg:hidden"
          />
        )}

        {/* SIDEBAR */}
        <aside
          className={`
            fixed inset-y-0 left-0 z-50 flex shrink-0 flex-col
            border-r border-white/[0.07] bg-[#0D131D]
            transition-all duration-300 ease-in-out
            lg:sticky lg:top-0 lg:h-screen lg:translate-x-0
            ${sidebarCollapsed ? "lg:w-[76px]" : "lg:w-[250px]"}
            ${mobileSidebarOpen ? "translate-x-0 w-[270px]" : "-translate-x-full w-[270px]"}
          `}
        >
          <div
            className={`flex h-[76px] shrink-0 items-center border-b border-white/[0.07] ${
              sidebarCollapsed
                ? "justify-center px-2"
                : "gap-3 px-5"
            }`}
          >
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-blue-400/20 bg-blue-500/10 text-blue-400">
              <ShieldCheck size={22} />
            </div>

            {!sidebarCollapsed && (
              <div className="min-w-0">
                <p className="whitespace-nowrap text-base font-bold">
                  NEXUS <span className="text-blue-400">Vision</span>
                </p>

                <p className="mt-0.5 whitespace-nowrap text-[9px] tracking-[2px] text-slate-500">
                  ORGANIZATION CONSOLE
                </p>
              </div>
            )}

            <button
              type="button"
              onClick={() => setMobileSidebarOpen(false)}
              className="ml-auto rounded-lg p-2 text-slate-400 hover:bg-white/[0.06] lg:hidden"
              aria-label="Close sidebar"
            >
              <X size={18} />
            </button>
          </div>

          <div className="border-b border-white/[0.06] p-3">
            <div
              className={`flex items-center rounded-xl border border-white/[0.07] bg-white/[0.025] ${
                sidebarCollapsed
                  ? "justify-center p-2"
                  : "gap-3 p-3"
              }`}
              title={user?.organization ?? "Organization"}
            >
              <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-indigo-500/10 text-indigo-300">
                <Building2 size={18} />
              </div>

              {!sidebarCollapsed && (
                <div className="min-w-0">
                  <p className="truncate text-xs font-semibold text-slate-200">
                    {user?.organization ?? "Organization"}
                  </p>

                  <p className="mt-1 text-[10px] text-slate-500">
                    Current workspace
                  </p>
                </div>
              )}
            </div>
          </div>

          <nav className="flex-1 space-y-2 overflow-y-auto px-3 py-6">
            {!sidebarCollapsed && (
              <p className="mb-3 px-3 text-[9px] font-bold tracking-[1.8px] text-slate-600">
                ORGANIZATION
              </p>
            )}

            {visibleNavigationItems.map((item) => {
              const Icon = item.icon;
              const active = item.label === activeSection;

              return (
                <button
                  key={item.label}
                  type="button"
                  onClick={() => {
                    setActiveSection(item.label);
                    setMobileSidebarOpen(false);
                  }}
                  title={item.label}
                  aria-current={active ? "page" : undefined}
                  className={`
                    flex w-full items-center rounded-lg text-xs transition
                    ${
                      sidebarCollapsed
                        ? "justify-center px-2 py-3"
                        : "gap-3 px-3 py-3"
                    }
                    ${
                      active
                        ? "border border-blue-500/20 bg-blue-500/10 font-semibold text-blue-300"
                        : "text-slate-500 hover:bg-white/[0.04] hover:text-slate-200"
                    }
                  `}
                >
                  <Icon
                    size={17}
                    className="shrink-0"
                  />

                  {!sidebarCollapsed && (
                    <span className="whitespace-nowrap">
                      {item.label}
                    </span>
                  )}

                  {active && !sidebarCollapsed && (
                    <span className="ml-auto h-1.5 w-1.5 rounded-full bg-blue-400" />
                  )}
                </button>
              );
            })}
          </nav>

          <div
            className={`m-3 rounded-xl border border-emerald-500/15 bg-emerald-500/[0.05] ${
              sidebarCollapsed
                ? "flex justify-center p-3"
                : "p-3"
            }`}
            title="Workspace active"
          >
            <div className="flex items-center gap-2">
              <span className="h-2 w-2 shrink-0 rounded-full bg-emerald-400" />

              {!sidebarCollapsed && (
                <span className="text-[11px] font-medium text-emerald-300">
                  Workspace active
                </span>
              )}
            </div>

            {!sidebarCollapsed && (
              <p className="mt-2 text-[10px] leading-5 text-slate-500">
                Role-based organization access is enabled for this session.
              </p>
            )}
          </div>

          <div className="shrink-0 border-t border-white/[0.07] p-3">
            <div
              className={`flex items-center ${
                sidebarCollapsed
                  ? "justify-center"
                  : "gap-3"
              }`}
            >
              <div
                className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-blue-500 to-indigo-600 text-xs font-bold text-white"
                title={user?.name ?? "Organization Admin"}
              >
                {initials}
              </div>

              {!sidebarCollapsed && (
                <>
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-xs font-semibold text-slate-200">
                      {user?.name ?? "Organization Admin"}
                    </p>

                    <p className="mt-1 truncate text-[10px] text-slate-500">
                      {getRoleLabel(user.role)}
                    </p>
                  </div>

                  <button
                    type="button"
                    onClick={handleLogout}
                    title="Log out"
                    className="rounded-lg p-2 text-slate-500 transition hover:bg-red-500/10 hover:text-red-300"
                  >
                    <LogOut size={16} />
                  </button>
                </>
              )}
            </div>

            {sidebarCollapsed && (
              <button
                type="button"
                onClick={handleLogout}
                title="Log out"
                className="mt-3 flex w-full justify-center rounded-lg p-2 text-slate-500 transition hover:bg-red-500/10 hover:text-red-300"
              >
                <LogOut size={16} />
              </button>
            )}
          </div>
        </aside>

        {/* MAIN CONTENT */}
        <section className="min-w-0 flex-1">
          <header className="sticky top-0 z-30 flex min-h-[76px] items-center justify-between gap-4 border-b border-white/[0.07] bg-[#0D1521]/95 px-4 backdrop-blur-xl md:px-8">
            <div className="flex min-w-0 items-center gap-3">
              <button
                type="button"
                onClick={() =>
                  setSidebarCollapsed((previous) => !previous)
                }
                className="hidden h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-white/[0.08] text-slate-400 transition hover:border-blue-500/30 hover:bg-blue-500/10 hover:text-blue-300 lg:flex"
                title={
                  sidebarCollapsed
                    ? "Expand sidebar"
                    : "Collapse sidebar"
                }
                aria-label={
                  sidebarCollapsed
                    ? "Expand sidebar"
                    : "Collapse sidebar"
                }
              >
                {sidebarCollapsed ? (
                  <PanelLeftOpen size={18} />
                ) : (
                  <PanelLeftClose size={18} />
                )}
              </button>

              <button
                type="button"
                onClick={() => setMobileSidebarOpen(true)}
                className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-white/[0.08] text-slate-400 transition hover:bg-white/[0.05] lg:hidden"
                title="Open navigation"
                aria-label="Open navigation"
              >
                <Menu size={19} />
              </button>

              <div className="min-w-0">
                <p className="truncate text-[10px] text-slate-500">
                  NEXUS Vision
                  <span className="px-1.5 text-slate-700">/</span>
                  Organization
                  <span className="px-1.5 text-slate-700">/</span>
                  {activeSection}
                </p>

                <h1 className="mt-1 truncate text-sm font-semibold text-slate-100">
                  {activeSection === "Overview"
                    ? "Organization Overview"
                    : activeSection}
                </h1>
              </div>
            </div>

            <div className="flex shrink-0 items-center gap-3">
              <div className="hidden items-center gap-2 rounded-lg border border-emerald-500/15 bg-emerald-500/[0.05] px-3 py-2 sm:flex">
                <span className="h-1.5 w-1.5 rounded-full bg-emerald-400" />

                <span className="text-[10px] font-medium text-emerald-300">
                  Demo environment
                </span>
              </div>

              <button
                type="button"
                onClick={handleLogout}
                className="flex items-center gap-2 rounded-lg border border-white/10 px-3 py-2 text-[11px] font-medium text-slate-300 transition hover:border-red-500/30 hover:bg-red-500/10 hover:text-red-300"
              >
                <LogOut size={14} />
                <span className="hidden sm:inline">Logout</span>
              </button>
            </div>
          </header>

          {/* PAGE CONTENT */}
          {activeSection === "Team Management" && can("users.view") ? (
            <UserManagement />
          ) : activeSection === "Video Sources" && can("cameras.view") ? (
            <VideoSources />
          ) : activeSection === "Workflows" && can("workflows.view") ? (
            <WorkflowStudio
              key={organizationId}
              organizationId={organizationId}
            />
          ) : activeSection === "Audit Logs" && can("audit.view") ? (
            <AuditLogs
              key={organizationId}
              organizationId={organizationId}
            />
          ) : activeSection === "Alerts & Incidents" && can("alerts.view") ? (
            <AlertsCenter key={organizationId} />
          ) : activeSection === "Analytics" && can("analytics.view") ? (
            <AnalyticsDashboard />
          ) : activeSection === "Organization Settings" &&
            can("settings.view") ? (
            <OrganizationSettings />
          ) : activeSection === "Overview" ? (
            <div className="w-full space-y-7 p-4 md:p-8">
              {/* WELCOME */}
              <div className="flex flex-col justify-between gap-5 xl:flex-row xl:items-end">
                <div>
                  <div className="mb-3 inline-flex items-center gap-2 rounded-full border border-blue-500/20 bg-blue-500/10 px-3 py-1.5 text-[9px] font-bold tracking-[1.5px] text-blue-300">
                    <Building2 size={12} />
                    {getRoleLabel(user.role).toUpperCase()}
                  </div>

                  <h2 className="text-2xl font-semibold tracking-tight text-white md:text-3xl">
                    Welcome back, {user?.name?.split(" ")[0] ?? "Admin"}
                  </h2>

                  <p className="mt-2 max-w-2xl text-xs leading-6 text-slate-400 md:text-sm">
                    Monitor your organization's video intelligence
                    operations, team activity and incident overview from
                    one place.
                  </p>
                </div>

                <div className="flex items-center gap-3 rounded-xl border border-white/[0.07] bg-[#0D1521] px-4 py-3">
                  <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-indigo-500/10 text-indigo-300">
                    <Building2 size={19} />
                  </div>

                  <div>
                    <p className="text-[9px] font-semibold uppercase tracking-[1.4px] text-slate-500">
                      Active organization
                    </p>

                    <p className="mt-1 text-sm font-semibold text-slate-100">
                      {organization?.name ??
                        user?.organization ??
                        "Organization"}
                    </p>

                    <p className="mt-1 text-[10px] text-emerald-300">
                      {organization?.status === "active"
                        ? "Active workspace"
                        : "Demo workspace"}
                    </p>
                  </div>
                </div>
              </div>

              {/* METRICS */}
              <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-5">
                {can("users.view") && (
                  <StatCard
                    label="Team members"
                    value={teamMembers.length}
                    detail={`${activeMembers} active accounts in this organization's user directory`}
                    icon={Users}
                    accent="bg-blue-500/10 text-blue-300"
                  />
                )}

                {can("cameras.view") && (
                  <>
                    <StatCard
                      label="Uploaded videos"
                      value={
                        videoStatsLoading
                          ? "..."
                          : videoStats.count
                      }
                      detail="Video files stored for this organization"
                      icon={Video}
                      accent="bg-cyan-500/10 text-cyan-300"
                    />

                    <StatCard
                      label="Video storage"
                      value={
                        videoStatsLoading
                          ? "..."
                          : formatSize(videoStats.storage)
                      }
                      detail="Total size of uploaded organization footage"
                      icon={HardDrive}
                      accent="bg-sky-500/10 text-sky-300"
                    />
                  </>
                )}

                {can("workflows.view") && (
                  <StatCard
                    label="Configured workflows"
                    value={workflows.length}
                    detail={`${activeWorkflows} active workflows recorded for this organization`}
                    icon={Workflow}
                    accent="bg-violet-500/10 text-violet-300"
                  />
                )}

                {can("alerts.view") && (
                  <StatCard
                    label="Open alerts"
                    value={activeAlerts}
                    detail={`${alerts.length} organization-scoped alerts recorded`}
                    icon={Bell}
                    accent="bg-orange-500/10 text-orange-300"
                  />
                )}
              </div>

              {/* ACTIVITY + ALERTS */}
              <div className="grid gap-5 2xl:grid-cols-[1.45fr_1fr]">
                <section className="rounded-2xl border border-white/[0.07] bg-[#0D1521] p-5 md:p-6">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <h3 className="text-sm font-semibold text-white">
                        Organization activity
                      </h3>

                      <p className="mt-1 text-[11px] text-slate-500">
                        A quick view of the operational areas managed by
                        your organization.
                      </p>
                    </div>

                    <span className="rounded-lg border border-white/[0.07] px-3 py-1.5 text-[10px] text-slate-400">
                      Current workspace
                    </span>
                  </div>

                  <div className="mt-6 grid gap-3 sm:grid-cols-2">
                    {[
                      {
                        label: "Team administration",
                        description: `${teamMembers.length} registered members · ${activeMembers} active accounts.`,
                        icon: Users,
                        color: "text-blue-300",
                        bg: "bg-blue-500/10",
                        visible: can("users.view"),
                        section: "Team Management",
                      },
                      {
                        label: "Video infrastructure",
                        description: videoStatsLoading
                          ? "Loading organization video library..."
                          : `${videoStats.count} uploaded videos · ${formatSize(videoStats.storage)} stored.`,
                        icon: Video,
                        color: "text-cyan-300",
                        bg: "bg-cyan-500/10",
                        visible: can("cameras.view"),
                        section: "Video Sources",
                      },
                      {
                        label: "Detection workflows",
                        description: `${activeWorkflows} active workflows recorded for this organization.`,
                        icon: Workflow,
                        color: "text-violet-300",
                        bg: "bg-violet-500/10",
                        visible: can("workflows.view"),
                        section: "Workflows",
                      },
                      {
                        label: "Incident response",
                        description: `${activeAlerts} open alerts recorded for this organization.`,
                        icon: AlertTriangle,
                        color: "text-orange-300",
                        bg: "bg-orange-500/10",
                        visible: can("alerts.view"),
                        section: "Alerts & Incidents",
                      },
                    ]
                      .filter((item) => item.visible)
                      .map((item) => {
                        const Icon = item.icon;

                        return (
                          <button
                            type="button"
                            key={item.label}
                            onClick={() => {
                              const destination = navigationItems.find(
                                (nav) => nav.label === item.section
                              );

                              if (
                                destination &&
                                canAccessPage(user.role, destination.page) &&
                                (!destination.permission ||
                                  hasPermission(
                                    user.role,
                                    destination.permission
                                  ))
                              ) {
                                setActiveSection(item.section);
                              }
                            }}
                            className="rounded-xl border border-white/[0.06] bg-white/[0.02] p-4 text-left transition hover:border-blue-500/20 hover:bg-white/[0.04]"
                          >
                            <div
                              className={`flex h-9 w-9 items-center justify-center rounded-lg ${item.bg} ${item.color}`}
                            >
                              <Icon size={17} />
                            </div>

                            <p className="mt-4 text-xs font-semibold text-slate-200">
                              {item.label}
                            </p>

                            <p className="mt-1.5 text-[10px] leading-5 text-slate-500">
                              {item.description}
                            </p>
                          </button>
                        );
                      })}
                  </div>
                </section>

                {/* RECENT ALERTS */}
                {can("alerts.view") && (
                  <section className="rounded-2xl border border-white/[0.07] bg-[#0D1521] p-5 md:p-6">
                    <div className="flex items-center justify-between gap-3">
                      <div>
                        <h3 className="text-sm font-semibold text-white">
                          Recent alerts
                        </h3>

                        <p className="mt-1 text-[11px] text-slate-500">
                          Latest organization-scoped events.
                        </p>
                      </div>

                      <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-orange-500/10 text-orange-300">
                        <Bell size={17} />
                      </div>
                    </div>

                    {recentAlerts.length > 0 ? (
                      <div className="mt-5 divide-y divide-white/[0.06]">
                        {recentAlerts.map((alert, index) => (
                          <div
                            key={alert.id ?? `${alert.title}-${index}`}
                            className="flex items-start gap-3 py-3 first:pt-0 last:pb-0"
                          >
                            <span className="mt-1.5 h-2 w-2 shrink-0 rounded-full bg-orange-400" />

                            <div className="min-w-0 flex-1">
                              <p className="text-xs font-medium text-slate-200">
                                {alert.title ?? "Organization alert"}
                              </p>

                              <p className="mt-1 truncate text-[10px] text-slate-500">
                                {alert.source ??
                                  alert.location ??
                                  alert.description ??
                                  "Source not specified"}
                              </p>

                              <p className="mt-1.5 text-[9px] text-slate-600">
                                {formatTime(alert.timestamp)}
                              </p>
                            </div>

                            <span
                              className={`shrink-0 rounded-md border px-2 py-1 text-[9px] font-semibold ${severityClass(alert.severity)}`}
                            >
                              {alert.severity ?? "Info"}
                            </span>
                          </div>
                        ))}
                      </div>
                    ) : (
                      <div className="mt-5 rounded-xl border border-dashed border-white/[0.09] px-4 py-8 text-center">
                        <Bell
                          size={20}
                          className="mx-auto text-slate-600"
                        />

                        <p className="mt-3 text-xs font-medium text-slate-300">
                          No organization alert data available
                        </p>

                        <p className="mt-1 text-[10px] text-slate-500">
                          Alerts tagged with this organization's ID will
                          appear here.
                        </p>
                      </div>
                    )}
                  </section>
                )}
              </div>

              {/* ORGANIZATION MANAGEMENT */}
              <section className="rounded-2xl border border-white/[0.07] bg-[#0D1521] p-5 md:p-6">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <h3 className="text-sm font-semibold text-white">
                      Organization management
                    </h3>

                    <p className="mt-1 text-[11px] text-slate-500">
                      Modules available to your role and their current implementation status.
                    </p>
                  </div>

                  <span className="inline-flex items-center gap-2 rounded-lg border border-blue-500/20 bg-blue-500/[0.06] px-3 py-1.5 text-[10px] font-medium text-blue-300">
                    <Zap size={12} />
                    Development roadmap
                  </span>
                </div>

                <div className="mt-5 grid gap-3 md:grid-cols-2 xl:grid-cols-3">
                  {modules.map((module, index) => {
                    const Icon = module.icon;

                    return (
                      <div
                        key={module.title}
                        className="rounded-xl border border-white/[0.06] bg-white/[0.02] p-4"
                      >
                        <div className="flex items-start justify-between gap-3">
                          <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-blue-500/10 text-blue-300">
                            <Icon size={17} />
                          </div>

                          <span
                            className={`rounded-md border px-2 py-1 text-[9px] font-semibold ${
                              module.tag === "Available"
                                ? "border-emerald-500/20 bg-emerald-500/10 text-emerald-300"
                                : "border-white/[0.07] bg-white/[0.03] text-slate-500"
                            }`}
                          >
                            {module.tag}
                          </span>
                        </div>

                        <h4 className="mt-4 text-xs font-semibold text-slate-200">
                          {module.title}
                        </h4>

                        <p className="mt-2 min-h-10 text-[10px] leading-5 text-slate-500">
                          {module.description}
                        </p>

                        <button
                          type="button"
                          onClick={() => setActiveSection(module.section)}
                          disabled={
                            !canAccessPage(
                              user.role,
                              navigationItems.find(
                                (item) => item.label === module.section
                              )?.page ?? ""
                            )
                          }
                          className="mt-3 flex w-full items-center justify-between rounded-lg border border-white/[0.07] px-3 py-2 text-[10px] font-medium text-slate-300 transition hover:border-blue-500/30 hover:bg-blue-500/[0.06] disabled:cursor-not-allowed disabled:opacity-40"
                        >
                          {module.actionLabel}
                          <ChevronRight size={13} />
                        </button>

                        <div className="mt-3 flex items-center justify-between text-[9px] text-slate-600">
                          <span>Phase {index + 1}</span>

                          <span>
                            {canManageUsers &&
                            module.section === "Team Management"
                              ? "Management enabled"
                              : canManageCameras &&
                                  module.section === "Video Sources"
                                ? "Management enabled"
                                : canManageWorkflows &&
                                    module.section === "Workflows"
                                  ? "Management enabled"
                                  : canManageAlerts &&
                                      module.section === "Alerts & Incidents"
                                    ? "Management enabled"
                                    : "Role-based access"}
                          </span>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </section>

              {/* FOOTER */}
              <div className="flex flex-col justify-between gap-3 border-t border-white/[0.06] pt-5 text-[10px] text-slate-600 sm:flex-row">
                <span>
                  NEXUS Vision · Organization workspace
                </span>

                <span className="inline-flex items-center gap-1.5">
                  <Clock3 size={12} />
                  Metrics are loaded from organization-scoped browser data.
                </span>
              </div>
            </div>
          ) : (
            <div className="min-h-[calc(100vh-76px)] p-5 md:p-8">
              <div className="rounded-2xl border border-white/[0.07] bg-[#0D1521] p-6 md:p-8">
                <div className="flex h-12 w-12 items-center justify-center rounded-xl border border-blue-500/20 bg-blue-500/10 text-blue-300">
                  {(() => {
                    const selectedItem = navigationItems.find(
                      (item) => item.label === activeSection
                    );

                    const Icon = selectedItem?.icon ?? Settings;

                    return <Icon size={22} />;
                  })()}
                </div>

                <h2 className="mt-5 text-xl font-semibold text-white">
                  {activeSection}
                </h2>

                <p className="mt-2 max-w-xl text-sm leading-6 text-slate-400">
                  This organization module is not connected yet. Its
                  integration will be added while preserving the existing
                  organization workspace and data.
                </p>

                <button
                  type="button"
                  onClick={() => setActiveSection("Overview")}
                  className="mt-6 rounded-lg border border-white/[0.09] px-4 py-2.5 text-xs font-medium text-slate-300 transition hover:bg-white/[0.05]"
                >
                  Back to Overview
                </button>
              </div>
            </div>
          )}
        </section>
      </div>
    </main>
  );
}
