import { useNavigate } from "react-router-dom";
import {
  Activity,
  Building2,
  Camera,
  ChevronRight,
  ClipboardList,
  LogOut,
  ShieldCheck,
  Users,
  Workflow,
} from "lucide-react";
import { useAuth } from "../auth/AuthContext";

interface RoleDashboardProps {
  type: "super_admin" | "org_admin";
}

const dashboardConfig = {
  super_admin: {
    title: "Platform Administration",
    subtitle: "Manage the NEXUS Vision platform and organizations.",
    roleLabel: "SUPER ADMIN",
    cards: [
      {
        title: "Organizations",
        description: "Create and manage registered organizations.",
        icon: Building2,
        value: "02",
      },
      {
        title: "Platform Users",
        description: "Manage administrators and platform access.",
        icon: Users,
        value: "12",
      },
      {
        title: "System Health",
        description: "Monitor platform-wide system status.",
        icon: Activity,
        value: "Online",
      },
      {
        title: "Audit Logs",
        description: "Review platform-level activity.",
        icon: ClipboardList,
        value: "View",
      },
    ],
  },
  org_admin: {
    title: "Organization Administration",
    subtitle: "Manage your organization's workspace and users.",
    roleLabel: "ORGANIZATION ADMIN",
    cards: [
      {
        title: "Team Members",
        description: "Manage operators, analysts and viewers.",
        icon: Users,
        value: "08",
      },
      {
        title: "Video Sources",
        description: "Manage your organization's cameras.",
        icon: Camera,
        value: "06",
      },
      {
        title: "Workflows",
        description: "Review and manage analysis workflows.",
        icon: Workflow,
        value: "04",
      },
      {
        title: "Audit Logs",
        description: "Review organization activity.",
        icon: ClipboardList,
        value: "View",
      },
    ],
  },
};

export default function RoleDashboard({
  type,
}: RoleDashboardProps) {
  const { user, logout } = useAuth();
  const navigate = useNavigate();

  const config = dashboardConfig[type];

  const handleLogout = () => {
    logout();
    navigate("/", { replace: true });
  };

  return (
    <main className="min-h-screen bg-[#080D16] text-white">
      <header className="flex min-h-[76px] items-center justify-between border-b border-white/[0.07] bg-[#0D1521] px-5 md:px-10">
        <div className="flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl border border-blue-400/20 bg-blue-500/10 text-blue-400">
            <ShieldCheck size={22} />
          </div>

          <div>
            <h1 className="text-base font-bold">
              NEXUS <span className="text-blue-400">Vision</span>
            </h1>
            <p className="text-[9px] tracking-[2px] text-slate-500">
              ADMINISTRATION PORTAL
            </p>
          </div>
        </div>

        <div className="flex items-center gap-4">
          <div className="hidden text-right sm:block">
            <p className="text-xs font-semibold">{user?.name}</p>
            <p className="mt-1 text-[10px] text-slate-500">
              {config.roleLabel}
            </p>
          </div>

          <button
            onClick={handleLogout}
            className="flex items-center gap-2 rounded-lg border border-white/10 px-3 py-2 text-xs text-slate-300 transition hover:border-red-400/30 hover:bg-red-500/10 hover:text-red-300"
          >
            <LogOut size={15} />
            Logout
          </button>
        </div>
      </header>

      <div className="mx-auto max-w-7xl px-5 py-10 md:px-10">
        <div className="mb-8 flex flex-wrap items-end justify-between gap-4">
          <div>
            <div className="mb-3 inline-flex items-center gap-2 rounded-full border border-blue-500/20 bg-blue-500/10 px-3 py-1.5 text-[9px] font-bold tracking-[1.5px] text-blue-300">
              <ShieldCheck size={12} />
              {config.roleLabel}
            </div>

            <h2 className="text-3xl font-bold tracking-tight">
              {config.title}
            </h2>

            <p className="mt-2 text-sm text-slate-500">
              {config.subtitle}
            </p>
          </div>

          <div className="rounded-xl border border-white/[0.08] bg-[#0D1521] px-4 py-3">
            <p className="text-[9px] uppercase tracking-wider text-slate-500">
              Active organization
            </p>
            <p className="mt-1 text-sm font-semibold text-slate-200">
              {user?.organization}
            </p>
          </div>
        </div>

        <div className="mb-7 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          {config.cards.map((card) => {
            const Icon = card.icon;

            return (
              <div
                key={card.title}
                className="rounded-xl border border-white/[0.07] bg-[#0D1521] p-5 transition hover:border-blue-500/30"
              >
                <div className="flex items-center justify-between">
                  <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-blue-500/10 text-blue-400">
                    <Icon size={19} />
                  </div>
                  <span className="text-lg font-bold text-slate-200">
                    {card.value}
                  </span>
                </div>

                <h3 className="mt-5 text-sm font-semibold">
                  {card.title}
                </h3>

                <p className="mt-2 min-h-10 text-xs leading-5 text-slate-500">
                  {card.description}
                </p>

                <div className="mt-4 flex items-center gap-1 text-[10px] font-semibold text-blue-400">
                  Management module
                  <ChevronRight size={13} />
                </div>
              </div>
            );
          })}
        </div>

        <div className="rounded-xl border border-white/[0.07] bg-[#0D1521] p-6">
          <div className="flex items-start gap-4">
            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-emerald-500/10 text-emerald-400">
              <ShieldCheck size={22} />
            </div>

            <div>
              <h3 className="text-sm font-semibold">
                Access control is active
              </h3>
              <p className="mt-2 max-w-2xl text-xs leading-6 text-slate-500">
                You are signed in with the {config.roleLabel.toLowerCase()} role.
                Your workspace is determined by your assigned account
                permissions. Administrative modules will be connected to
                their management functions in upcoming development steps.
              </p>
            </div>
          </div>

          {type === "org_admin" && (
            <button
              onClick={() => navigate("/app")}
              className="mt-6 flex items-center gap-2 rounded-lg bg-blue-600 px-4 py-3 text-xs font-semibold text-white transition hover:bg-blue-500"
            >
              Open NEXUS Workspace
              <ChevronRight size={15} />
            </button>
          )}
        </div>
      </div>
    </main>
  );
}
