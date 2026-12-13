
import { useState } from "react";
import { useNavigate } from "react-router-dom";

import {
  Activity,
  AudioWaveform,
  Bell,
  Building2,
  ChevronDown,
  CircleHelp,
  ClipboardList,
  Clock3,
  LayoutDashboard,
  LogOut,
  Menu,
  Search,
  Settings as SettingsIcon,
  Shield,
  ShieldCheck,
  Workflow,
  X,
  Users,
  Video,
  Radar,
} from "lucide-react";

import Overview from "./features/overview/Overview";
import WorkflowHistory from "./features/history/WorkflowHistory";
import WorkflowStudio from "./features/workflows/WorkflowStudio";
import AlertsCenter from "./features/alerts/AlertsCenter";
import AudioAnalyzer from "./components/AudioAnalyzer";
import AudioRadar from "./components/AudioRadar";
import VideoSources from "./features/video/VideoSources";
import VideoIntelligence from "./features/video/VideoIntelligence";
import LiveMonitoring from "./features/video/monitoring/LiveMonitoring";
import AuditLogs from "./features/audit/AuditLogs";
import UserManagement from "./features/users/UserManagement";
import OrganizationSettings from "./features/organization/OrganizationSettings";

import OrganizationAdminPage from "./pages/OrganizationAdminPage";
import SuperAdminPage from "./pages/SuperAdminPage";

import {
  getCurrentUser,
  getRoleLabel,
  getAllowedPagesForRole,
  logout,
} from "./auth/auth";

type NavigationItem = {
  label: string;
  icon: typeof LayoutDashboard;
  badge?: string;
};

type NavigationGroup = {
  title: string;
  items: NavigationItem[];
};

const navigation: NavigationGroup[] = [
  {
    title: "WORKSPACE",
    items: [
      { label: "Overview", icon: LayoutDashboard },
    ],
  },
  {
    title: "OPERATIONS",
    items: [
      { label: "Live Monitoring", icon: Activity },
      { label: "Video Sources", icon: Video },
      { label: "Alerts & Incidents", icon: Bell, badge: "4" },
    ],
  },
  {
    title: "INTELLIGENCE",
    items: [
      { label: "Video Intelligence", icon: Activity },
      { label: "Audio Intelligence", icon: AudioWaveform },
      { label: "Event Radar", icon: Radar },
      { label: "Workflow Studio", icon: Workflow },
      { label: "Workflow History", icon: Clock3 },
    ],
  },
  {
    title: "MANAGEMENT",
    items: [
      { label: "User Management", icon: Users },
      { label: "Organization", icon: Building2 },
      { label: "Audit Logs", icon: ClipboardList },
      { label: "Organization Settings", icon: SettingsIcon },
    ],
  },
];

const pageDescriptions: Record<string, string> = {
  Overview: "Your operational workspace at a glance.",
  "Live Monitoring": "Monitor available camera feeds and live activity.",
  "Video Sources": "Manage and inspect connected video sources.",
  "Video Intelligence": "Analyze video events and detected activity.",
  "Audio Intelligence": "Analyze audio signals and detected events.",
  "Event Radar": "Explore detected events and audio intelligence signals.",
  "Workflow Studio": "Create and manage intelligence workflows.",
  "Workflow History": "Review previous workflow executions.",
  "Alerts & Incidents": "Review alerts and operational incidents.",
  "User Management": "Manage organization users and their access.",
  Organization:
    "Manage your organization profile, subscription, members and service validity.",
  "Audit Logs": "Review activity and access history.",
  "Organization Settings":
    "Configure organization preferences, notifications, security and monitoring.",
};

export default function App() {
  const navigate = useNavigate();
  const currentUser = getCurrentUser();

  const [activePage, setActivePage] = useState("Overview");
  const [sidebarOpen, setSidebarOpen] = useState(false);

  const handleLogout = () => {
    logout();
    navigate("/login", { replace: true });
  };

  // Super Admin uses the separate platform console.
  if (currentUser?.role === "super_admin") {
    return <SuperAdminPage />;
  }

  // Organization Admin uses the dedicated organization dashboard.
  if (currentUser?.role === "organization_admin") {
    return <OrganizationAdminPage />;
  }

  // Permissions are managed centrally in auth.ts.
  const allowedPages = currentUser
    ? getAllowedPagesForRole(currentUser.role)
    : [];

  // Prevent a user from remaining on a page they cannot access.
  const currentActivePage = allowedPages.includes(activePage)
    ? activePage
    : allowedPages[0] ?? "Overview";

  const handlePageChange = (page: string) => {
    if (!allowedPages.includes(page)) {
      return;
    }

    setActivePage(page);
    setSidebarOpen(false);
  };

  const visibleNavigation = navigation
    .map((group) => ({
      ...group,
      items: group.items.filter((item) =>
        allowedPages.includes(item.label)
      ),
    }))
    .filter((group) => group.items.length > 0);

  const isWorkflowStudio = currentActivePage === "Workflow Studio";

  return (
    <div className="flex h-screen overflow-hidden bg-[#090D14] text-slate-100">

      {/* MOBILE OVERLAY */}
      {sidebarOpen && (
        <div
          className="fixed inset-0 z-40 bg-black/60 lg:hidden"
          onClick={() => setSidebarOpen(false)}
        />
      )}

      {/* SIDEBAR */}
      <aside
        className={`
          fixed inset-y-0 left-0 z-50 flex w-[250px] flex-col
          border-r border-white/[0.07] bg-[#0D131D]
          transition-transform duration-200
          lg:static lg:translate-x-0
          ${sidebarOpen ? "translate-x-0" : "-translate-x-full"}
        `}
      >

        {/* BRAND */}
        <div className="flex h-[72px] items-center justify-between border-b border-white/[0.07] px-5">
          <div className="flex items-center gap-3">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-blue-600/15 text-blue-400">
              <ShieldCheck size={23} />
            </div>

            <div>
              <h1 className="text-[17px] font-bold tracking-tight">
                NEXUS <span className="text-blue-400">Vision</span>
              </h1>

              <p className="text-[10px] tracking-[2px] text-slate-500">
                VIDEO INTELLIGENCE
              </p>
            </div>
          </div>

          <button
            aria-label="Close sidebar"
            className="text-slate-400 lg:hidden"
            onClick={() => setSidebarOpen(false)}
          >
            <X size={19} />
          </button>
        </div>

        {/* WORKSPACE SELECTOR */}
        <div className="px-4 pt-5">
          <div className="flex w-full items-center gap-3 rounded-xl border border-white/[0.08] bg-white/[0.03] p-3 text-left">
            <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-indigo-500/15 text-indigo-400">
              <Shield size={19} />
            </div>

            <div className="min-w-0 flex-1">
              <p className="truncate text-xs font-semibold">
                {currentUser?.organization || "NEXUS Workspace"}
              </p>

              <p className="mt-1 text-[10px] text-slate-500">
                {currentUser?.role === "organization_admin"
                  ? "Organization workspace"
                  : "Operational workspace"}
              </p>
            </div>

            <ChevronDown size={15} className="text-slate-500" />
          </div>
        </div>

        {/* ROLE INDICATOR */}
        <div className="mx-4 mt-4 flex items-center gap-2 rounded-lg border border-blue-500/10 bg-blue-500/[0.04] px-3 py-2">
          <ShieldCheck size={13} className="text-blue-400" />

          <span className="truncate text-[10px] font-medium text-blue-300">
            {currentUser ? getRoleLabel(currentUser.role) : "Workspace user"}
          </span>
        </div>

        {/* NAVIGATION */}
        <nav className="flex-1 space-y-7 overflow-y-auto px-3 py-7">
          {visibleNavigation.map((group) => (
            <div key={group.title}>
              <p className="mb-3 px-3 text-[10px] font-bold tracking-[1.7px] text-slate-600">
                {group.title}
              </p>

              <div className="space-y-1">
                {group.items.map((item) => {
                  const Icon = item.icon;
                  const active = currentActivePage === item.label;

                  return (
                    <button
                      key={item.label}
                      onClick={() => handlePageChange(item.label)}
                      className={`
                        group flex w-full items-center gap-3 rounded-lg
                        px-3 py-2.5 text-left text-[12px] font-medium
                        transition-all
                        ${
                          active
                            ? "border border-blue-500/20 bg-blue-500/10 text-blue-400"
                            : "text-slate-400 hover:bg-white/[0.04] hover:text-white"
                        }
                      `}
                    >
                      <Icon size={17} />

                      <span className="flex-1">{item.label}</span>

                      {item.badge && (
                        <span className="rounded-md bg-red-500/15 px-2 py-0.5 text-[10px] text-red-400">
                          {item.badge}
                        </span>
                      )}

                      {active && (
                        <span className="h-1.5 w-1.5 rounded-full bg-blue-400" />
                      )}
                    </button>
                  );
                })}
              </div>
            </div>
          ))}
        </nav>

        {/* SYSTEM STATUS */}
        <div className="mx-4 mb-4 rounded-xl border border-emerald-500/15 bg-emerald-500/[0.05] p-3">
          <div className="flex items-center gap-2">
            <span className="h-2 w-2 rounded-full bg-emerald-400" />

            <span className="text-xs font-medium text-emerald-400">
              System operational
            </span>
          </div>

          <p className="mt-2 text-[10px] text-slate-500">
            Local analytics workspace
          </p>
        </div>

        {/* PROFILE */}
        <div className="border-t border-white/[0.07] p-4">
          <div className="flex items-center gap-3">
            <div className="flex h-9 w-9 items-center justify-center rounded-full bg-gradient-to-br from-blue-500 to-indigo-600 text-xs font-bold">
              {currentUser?.name
                ?.split(" ")
                .map((part) => part[0])
                .join("")
                .slice(0, 2) || "US"}
            </div>

            <div className="min-w-0 flex-1">
              <p className="truncate text-xs font-semibold">
                {currentUser?.name || "User"}
              </p>

              <p className="mt-1 truncate text-[10px] text-slate-500">
                {currentUser
                  ? getRoleLabel(currentUser.role)
                  : "Workspace user"}
              </p>
            </div>

            <button
              onClick={handleLogout}
              title="Logout"
              aria-label="Logout"
              className="rounded-lg p-2 text-slate-400 transition hover:bg-red-500/10 hover:text-red-400"
            >
              <LogOut size={17} />
            </button>
          </div>
        </div>
      </aside>

      {/* MAIN APPLICATION */}
      <div className="flex min-w-0 flex-1 flex-col overflow-hidden">

        {/* TOP HEADER */}
        <header className="flex h-[65px] shrink-0 items-center justify-between border-b border-white/[0.07] bg-[#0D131D] px-4 md:px-7">
          <div className="flex items-center gap-3">
            <button
              aria-label="Open sidebar"
              onClick={() => setSidebarOpen(true)}
              className="text-slate-400 lg:hidden"
            >
              <Menu size={21} />
            </button>

            <div>
              <p className="text-[11px] text-slate-500">
                NEXUS Vision / {currentUser?.organization || "Workspace"}
              </p>

              <h2 className="mt-1 text-sm font-semibold">
                {currentActivePage}
              </h2>
            </div>
          </div>

          <div className="flex items-center gap-3">
            <div className="hidden items-center gap-2 rounded-lg border border-white/[0.07] bg-white/[0.02] px-3 py-2 md:flex">
              <span className="h-1.5 w-1.5 rounded-full bg-emerald-400" />

              <span className="text-[10px] text-slate-400">
                Backend status not connected
              </span>
            </div>

            <button
              aria-label="Help"
              className="rounded-lg p-2 text-slate-400 hover:bg-white/[0.05]"
            >
              <CircleHelp size={17} />
            </button>

            <button
              aria-label="Search"
              className="rounded-lg p-2 text-slate-400 hover:bg-white/[0.05]"
            >
              <Search size={17} />
            </button>

            <button
              onClick={handleLogout}
              className="flex items-center gap-2 rounded-lg border border-white/[0.08] px-3 py-2 text-[10px] font-medium text-slate-400 transition hover:border-red-500/30 hover:bg-red-500/10 hover:text-red-300"
            >
              <LogOut size={15} />
              <span className="hidden sm:inline">Logout</span>
            </button>
          </div>
        </header>

        {/* PAGE CONTENT */}
        <main
          className={`min-h-0 flex-1 ${
            isWorkflowStudio
              ? "overflow-hidden"
              : "overflow-y-auto"
          }`}
        >

          {/* OVERVIEW */}
          {currentActivePage === "Overview" && (
            <Overview onNavigate={handlePageChange} />
          )}

          {/* WORKFLOW HISTORY */}
          {currentActivePage === "Workflow History" && (
            <WorkflowHistory />
          )}

          {/* AUDIT LOGS */}
          {currentActivePage === "Audit Logs" && (
            <AuditLogs />
          )}

          {/* USER MANAGEMENT */}
          {currentActivePage === "User Management" && (
            <UserManagement />
          )}

          {/* ORGANIZATION PAGE */}
          {currentActivePage === "Organization" && (
            <div className="p-6">
              <div className="mx-auto max-w-5xl">
                <h2 className="text-xl font-semibold">Organization</h2>
                <p className="mt-2 text-sm text-slate-400">
                  {pageDescriptions.Organization}
                </p>
                <p className="mt-4 text-xs text-slate-500">
                  Organization management page will be connected here.
                </p>
              </div>
            </div>
          )}

          {/* ORGANIZATION SETTINGS */}
          {currentActivePage === "Organization Settings" && (
            <OrganizationSettings />
          )}

          {/* AUDIO ANALYZER
              Keep mounted for permitted roles to preserve its state. */}
          {allowedPages.includes("Audio Intelligence") && (
            <div
              className={
                currentActivePage === "Audio Intelligence"
                  ? "block"
                  : "hidden"
              }
            >
              <AudioAnalyzer />
            </div>
          )}

          {/* WORKFLOW STUDIO */}
          {currentActivePage === "Workflow Studio" && (
            <WorkflowStudio />
          )}

          {/* EVENT RADAR */}
          {currentActivePage === "Event Radar" && (
            <AudioRadar />
          )}

          {/* VIDEO SOURCES */}
          {currentActivePage === "Video Sources" && (
            <VideoSources />
          )}

          {/* VIDEO INTELLIGENCE */}
          {currentActivePage === "Video Intelligence" && (
            <VideoIntelligence />
          )}

          {/* LIVE MONITORING */}
          {currentActivePage === "Live Monitoring" && (
            <LiveMonitoring />
          )}

          {/* ALERTS & INCIDENTS */}
          {currentActivePage === "Alerts & Incidents" && (
            <AlertsCenter />
          )}

          {/* FALLBACK */}
          {![
            "Overview",
            "Workflow Studio",
            "Audio Intelligence",
            "Event Radar",
            "Video Sources",
            "Video Intelligence",
            "Live Monitoring",
            "Alerts & Incidents",
            "Workflow History",
            "Audit Logs",
            "User Management",
            "Organization",
            "Organization Settings",
          ].includes(currentActivePage) && (
            <div className="flex h-full items-center justify-center p-6">
              <div className="max-w-sm text-center">
                <div className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-2xl bg-blue-500/10 text-blue-400">
                  <Workflow size={25} />
                </div>

                <h3 className="text-lg font-semibold">
                  {currentActivePage}
                </h3>

                <p className="mt-2 text-sm text-slate-500">
                  {pageDescriptions[currentActivePage] ??
                    "This module will be implemented in a future development step."}
                </p>

                <button
                  onClick={() => handlePageChange("Overview")}
                  className="mt-5 rounded-lg bg-blue-600 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-500"
                >
                  Return to Overview
                </button>
              </div>
            </div>
          )}
        </main>
      </div>
    </div>
  );
}
