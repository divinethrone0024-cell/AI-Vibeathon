
import { useState, type FormEvent, type ReactNode } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import {
  Activity,
  ArrowLeft,
  ArrowRight,
  BarChart3,
  Building2,
  Eye,
  EyeOff,
  LockKeyhole,
  Mail,
  ShieldCheck,
  Users,
  UserCog,
} from "lucide-react";

import {
  demoAccounts,
  DEMO_PASSWORD,
  login,
  getRoleLabel,
  type UserRole,
} from "../auth/auth";

const organizationRoles: {
  role: UserRole;
  title: string;
  description: string;
  icon: typeof UserCog;
}[] = [
  {
    role: "organization_admin",
    title: "Organization Admin",
    description: "Manage users, cameras, workflows and organization settings.",
    icon: ShieldCheck,
  },
  {
    role: "operator",
    title: "Operator",
    description: "Monitor live feeds, handle alerts and manage incidents.",
    icon: Activity,
  },
  {
    role: "analyst",
    title: "Analyst",
    description: "Review intelligence, investigate events and analyze data.",
    icon: BarChart3,
  },
  {
    role: "viewer",
    title: "Viewer",
    description: "Access permitted dashboards and view operational information.",
    icon: Eye,
  },
];

const rolePaths: Record<string, UserRole> = {
  admin: "organization_admin",
  operator: "operator",
  analyst: "analyst",
  viewer: "viewer",
};

function getDestination(role: UserRole): string {
  if (role === "super_admin") {
    return "/super-admin";
  }

  if (role === "organization_admin") {
    return "/organization";
  }

  return "/app";
}

function Brand() {
  return (
    <Link to="/" className="flex items-center gap-3">
      <div className="flex h-11 w-11 items-center justify-center rounded-xl border border-blue-300/20 bg-blue-400/10 text-blue-300">
        <ShieldCheck size={24} />
      </div>

      <div>
        <p className="text-lg font-bold text-white">
          NEXUS <span className="text-blue-300">Vision</span>
        </p>

        <p className="text-[9px] tracking-[2px] text-slate-400">
          VIDEO INTELLIGENCE
        </p>
      </div>
    </Link>
  );
}

function LoginLayout({
  children,
  backTo,
  backLabel,
}: {
  children: ReactNode;
  backTo: string;
  backLabel: string;
}) {
  return (
    <main className="relative flex min-h-screen items-center justify-center overflow-hidden bg-[#080D16] px-5 py-12 text-white">
      <div className="pointer-events-none absolute inset-0">
        <div className="absolute -left-32 top-0 h-96 w-96 rounded-full bg-blue-600/10 blur-[120px]" />
        <div className="absolute -right-20 bottom-0 h-96 w-96 rounded-full bg-indigo-600/10 blur-[120px]" />
      </div>

      <Link
        to={backTo}
        className="absolute left-6 top-6 z-10 flex items-center gap-2 text-xs font-medium text-slate-400 transition hover:text-white"
      >
        <ArrowLeft size={15} />
        {backLabel}
      </Link>

      <div className="relative grid w-full max-w-[1000px] overflow-hidden rounded-2xl border border-white/[0.08] bg-[#0D1521] shadow-2xl lg:grid-cols-2">
        <div className="relative hidden min-h-[650px] flex-col justify-between overflow-hidden border-r border-white/[0.07] bg-gradient-to-br from-[#122B4B] via-[#102039] to-[#0D1521] p-10 lg:flex">
          <div className="absolute -right-28 top-20 h-72 w-72 rounded-full bg-blue-500/15 blur-[90px]" />

          <div className="relative">
            <Brand />

            <div className="mt-24 max-w-[330px]">
              <p className="text-[10px] font-bold uppercase tracking-[2px] text-blue-300">
                Secure workspace access
              </p>

              <h1 className="mt-5 text-4xl font-bold leading-tight tracking-tight">
                Intelligence starts with
                <span className="text-blue-300"> visibility.</span>
              </h1>

              <p className="mt-5 text-sm leading-7 text-slate-300/70">
                Access your operational workspace for video intelligence,
                workflows, event monitoring and investigations.
              </p>
            </div>
          </div>

          <div className="relative flex items-center gap-3 rounded-xl border border-white/10 bg-white/[0.04] p-4">
            <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-emerald-400/10 text-emerald-300">
              <LockKeyhole size={18} />
            </div>

            <div>
              <p className="text-xs font-semibold text-slate-200">
                Role-based workspace
              </p>

              <p className="mt-1 text-[10px] text-slate-400">
                Access permissions managed by your organization.
              </p>
            </div>
          </div>
        </div>

        <div className="flex min-h-[650px] flex-col justify-center p-7 sm:p-10 lg:p-12">
          <div className="mb-8 lg:hidden">
            <Brand />
          </div>

          {children}
        </div>
      </div>
    </main>
  );
}

function PortalSelection() {
  return (
    <LoginLayout backTo="/" backLabel="Back to website">
      <p className="text-[10px] font-bold uppercase tracking-[2px] text-blue-400">
        Secure access gateway
      </p>

      <h2 className="mt-3 text-2xl font-bold tracking-tight text-white">
        Choose your portal
      </h2>

      <p className="mt-2 text-xs leading-6 text-slate-500">
        Select the portal associated with your account to continue.
      </p>

      <div className="mt-8 space-y-4">
        <Link
          to="/login/super-admin"
          className="group flex items-center gap-4 rounded-xl border border-white/[0.08] bg-white/[0.02] p-5 transition hover:border-blue-500/40 hover:bg-blue-500/[0.06]"
        >
          <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl border border-blue-400/20 bg-blue-400/10 text-blue-300">
            <ShieldCheck size={23} />
          </div>

          <div className="min-w-0 flex-1">
            <p className="text-sm font-semibold text-white">
              Super Admin Portal
            </p>

            <p className="mt-1 text-[11px] leading-5 text-slate-500">
              Platform-wide administration and organization oversight.
            </p>
          </div>

          <ArrowRight
            size={17}
            className="shrink-0 text-slate-500 transition group-hover:translate-x-1 group-hover:text-blue-400"
          />
        </Link>

        <Link
          to="/login/organization"
          className="group flex items-center gap-4 rounded-xl border border-white/[0.08] bg-white/[0.02] p-5 transition hover:border-blue-500/40 hover:bg-blue-500/[0.06]"
        >
          <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl border border-indigo-400/20 bg-indigo-400/10 text-indigo-300">
            <Building2 size={23} />
          </div>

          <div className="min-w-0 flex-1">
            <p className="text-sm font-semibold text-white">
              Organization Portal
            </p>

            <p className="mt-1 text-[11px] leading-5 text-slate-500">
              Access your organization's operational workspace.
            </p>
          </div>

          <ArrowRight
            size={17}
            className="shrink-0 text-slate-500 transition group-hover:translate-x-1 group-hover:text-blue-400"
          />
        </Link>
      </div>

      <div className="mt-8 rounded-lg border border-white/[0.06] bg-white/[0.02] p-4">
        <div className="flex items-center gap-2">
          <LockKeyhole size={14} className="text-emerald-400" />

          <p className="text-[10px] font-semibold text-slate-300">
            Protected access
          </p>
        </div>

        <p className="mt-2 text-[10px] leading-5 text-slate-500">
          Your account permissions determine which workspace you can access.
        </p>
      </div>
    </LoginLayout>
  );
}

function OrganizationRoleSelection() {
  return (
    <LoginLayout backTo="/login" backLabel="Back to portals">
      <p className="text-[10px] font-bold uppercase tracking-[2px] text-blue-400">
        Organization portal
      </p>

      <h2 className="mt-3 text-2xl font-bold tracking-tight text-white">
        Select your role
      </h2>

      <p className="mt-2 text-xs leading-6 text-slate-500">
        Choose the role assigned to your account within your organization.
      </p>

      <div className="mt-7 space-y-3">
        {organizationRoles.map((item) => {
          const Icon = item.icon;

          return (
            <Link
              key={item.role}
              to={`/login/organization/${
                item.role === "organization_admin"
                  ? "admin"
                  : item.role
              }`}
              className="group flex items-center gap-3 rounded-xl border border-white/[0.07] bg-white/[0.02] p-4 transition hover:border-blue-500/40 hover:bg-blue-500/[0.06]"
            >
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-blue-400/10 text-blue-300">
                <Icon size={19} />
              </div>

              <div className="min-w-0 flex-1">
                <p className="text-xs font-semibold text-slate-200">
                  {item.title}
                </p>

                <p className="mt-1 text-[10px] leading-5 text-slate-500">
                  {item.description}
                </p>
              </div>

              <ArrowRight
                size={16}
                className="shrink-0 text-slate-500 transition group-hover:translate-x-1 group-hover:text-blue-400"
              />
            </Link>
          );
        })}
      </div>

      <p className="mt-6 text-center text-[10px] leading-5 text-slate-600">
        Your selected role will be checked against your account credentials.
      </p>
    </LoginLayout>
  );
}

function LoginForm({ role }: { role: UserRole }) {
  const navigate = useNavigate();

  const isSuperAdmin = role === "super_admin";

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [organizationId, setOrganizationId] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [message, setMessage] = useState("");
  const [loading, setLoading] = useState(false);

  const accounts = demoAccounts.filter(
    (account) => account.role === role
  );

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setMessage("");

    if (!email.trim() || !password) {
      setMessage("Please enter both your email and password.");
      return;
    }

    if (!isSuperAdmin && !organizationId.trim()) {
      setMessage("Please enter your Organization ID.");
      return;
    }

    setLoading(true);

    try {
      const user = login(
        email,
        password,
        role,
        isSuperAdmin ? undefined : organizationId.trim()
      );

      if (!user) {
        setMessage(
          "Access denied. Check your credentials, selected role and Organization ID. Your organization must also be active."
        );
        return;
      }

      navigate(getDestination(user.role), { replace: true });
    } catch {
      setMessage(
        "Unable to sign in right now. Please check your details and try again."
      );
    } finally {
      setLoading(false);
    }
  };

  const selectDemoAccount = (accountEmail: string) => {
    const account = accounts.find(
      (item) => item.email === accountEmail
    );

    if (!account) {
      return;
    }

    setEmail(account.email);
    setPassword(DEMO_PASSWORD);

    if (account.organizationId) {
      setOrganizationId(account.organizationId);
    }

    setMessage("");
  };

  return (
    <LoginLayout
      backTo={
        isSuperAdmin
          ? "/login"
          : "/login/organization"
      }
      backLabel={
        isSuperAdmin
          ? "Back to portals"
          : "Change role"
      }
    >
      <p className="text-[10px] font-bold uppercase tracking-[2px] text-blue-400">
        {isSuperAdmin ? "Platform access" : "Organization access"}
      </p>

      <h2 className="mt-3 text-2xl font-bold tracking-tight text-white">
        {isSuperAdmin
          ? "Super Admin sign in"
          : `${getRoleLabel(role)} sign in`}
      </h2>

      <p className="mt-2 text-xs leading-6 text-slate-500">
        Enter your assigned credentials to access your workspace.
      </p>

      <form onSubmit={handleSubmit} className="mt-7 space-y-5">
        {!isSuperAdmin && (
          <div>
            <label
              htmlFor="organizationId"
              className="mb-2 block text-xs font-medium text-slate-300"
            >
              Organization ID
            </label>

            <div className="flex items-center gap-3 rounded-lg border border-white/[0.09] bg-[#080D16] px-3.5 focus-within:border-blue-500/60">
              <Building2
                size={16}
                className="shrink-0 text-slate-500"
              />

              <input
                id="organizationId"
                type="text"
                autoComplete="organization"
                required
                value={organizationId}
                onChange={(event) =>
                  setOrganizationId(event.target.value)
                }
                placeholder="e.g. ORG-2026-001"
                className="h-12 min-w-0 flex-1 bg-transparent text-sm text-white outline-none placeholder:text-slate-600"
              />
            </div>
          </div>
        )}

        <div>
          <label
            htmlFor="email"
            className="mb-2 block text-xs font-medium text-slate-300"
          >
            Work email
          </label>

          <div className="flex items-center gap-3 rounded-lg border border-white/[0.09] bg-[#080D16] px-3.5 focus-within:border-blue-500/60">
            <Mail size={16} className="shrink-0 text-slate-500" />

            <input
              id="email"
              type="email"
              autoComplete="username"
              required
              value={email}
              onChange={(event) => setEmail(event.target.value)}
              placeholder="name@organization.com"
              className="h-12 min-w-0 flex-1 bg-transparent text-sm text-white outline-none placeholder:text-slate-600"
            />
          </div>
        </div>

        <div>
          <label
            htmlFor="password"
            className="mb-2 block text-xs font-medium text-slate-300"
          >
            Password
          </label>

          <div className="flex items-center gap-3 rounded-lg border border-white/[0.09] bg-[#080D16] px-3.5 focus-within:border-blue-500/60">
            <LockKeyhole
              size={16}
              className="shrink-0 text-slate-500"
            />

            <input
              id="password"
              type={showPassword ? "text" : "password"}
              autoComplete="current-password"
              required
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              placeholder="Enter your password"
              className="h-12 min-w-0 flex-1 bg-transparent text-sm text-white outline-none placeholder:text-slate-600"
            />

            <button
              type="button"
              aria-label={showPassword ? "Hide password" : "Show password"}
              onClick={() => setShowPassword((visible) => !visible)}
              className="text-slate-500 transition hover:text-white"
            >
              {showPassword ? (
                <EyeOff size={17} />
              ) : (
                <Eye size={17} />
              )}
            </button>
          </div>
        </div>

        {message && (
          <div
            role="alert"
            className="rounded-lg border border-red-500/20 bg-red-500/[0.07] px-3.5 py-3 text-xs leading-5 text-red-300"
          >
            {message}
          </div>
        )}

        <button
          type="submit"
          disabled={loading}
          className="flex h-12 w-full items-center justify-center gap-2 rounded-lg bg-blue-600 text-xs font-bold text-white shadow-lg shadow-blue-600/20 transition hover:bg-blue-500 disabled:opacity-60"
        >
          {loading ? "Verifying access..." : "Sign in securely"}
          {!loading && <ArrowRight size={15} />}
        </button>
      </form>

      <div className="mt-8 border-t border-white/[0.07] pt-6">
        <div className="mb-4 flex items-center gap-2">
          <Users size={14} className="text-blue-400" />

          <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
            Demo account
          </p>

          <span className="ml-auto text-[9px] text-slate-600">
            Password: {DEMO_PASSWORD}
          </span>
        </div>

        <div className="space-y-2">
          {accounts.map((account) => (
            <button
              key={account.email}
              type="button"
              onClick={() => selectDemoAccount(account.email)}
              className="flex w-full items-center justify-between gap-3 rounded-lg border border-white/[0.06] bg-white/[0.02] px-3 py-2.5 text-left transition hover:border-blue-500/30 hover:bg-blue-500/[0.06]"
            >
              <div className="min-w-0">
                <p className="text-[11px] font-semibold text-slate-200">
                  {account.name}
                </p>

                <p className="mt-1 truncate text-[10px] text-slate-500">
                  {account.email}
                </p>
              </div>

              <span className="shrink-0 text-[10px] font-semibold text-blue-400">
                Select
              </span>
            </button>
          ))}
        </div>
      </div>
    </LoginLayout>
  );
}

export default function LoginPage() {
  const location = useLocation();
  const path = location.pathname.replace(/\/+$/, "");

  if (path === "/login/super-admin") {
    return <LoginForm role="super_admin" />;
  }

  if (path === "/login/organization") {
    return <OrganizationRoleSelection />;
  }

  if (path.startsWith("/login/organization/")) {
    const slug = path.split("/").pop() ?? "";
    const role = rolePaths[slug];

    if (role) {
      return <LoginForm role={role} />;
    }

    return <OrganizationRoleSelection />;
  }

  return <PortalSelection />;
}
