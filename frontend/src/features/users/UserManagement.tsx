
import { useEffect, useMemo, useState, type FormEvent } from "react";
import {
  Users,
  Search,
  Plus,
  ShieldCheck,
  User,
  Mail,
  MoreHorizontal,
  Pencil,
  Trash2,
  Power,
  X,
  Check,
  ChevronDown,
  Shield,
  Clock3,
} from "lucide-react";
import { getCurrentUser } from "../../auth/auth";

type UserRole = "Administrator" | "Operator" | "Analyst" | "Viewer";
type UserStatus = "Active" | "Inactive";

interface ManagedUser {
  id: string;
  name: string;
  email: string;
  role: UserRole;
  status: UserStatus;
  createdAt: string;
  organizationId: string;
}

const STORAGE_KEY = "nexus-managed-users";

const initialUsers: Omit<ManagedUser, "organizationId">[] = [
  {
    id: "USR-001",
    name: "Alex Morgan",
    email: "alex.morgan@nexusvision.com",
    role: "Administrator",
    status: "Active",
    createdAt: "2026-11-12T09:30:00.000Z",
  },
  {
    id: "USR-002",
    name: "Sarah Johnson",
    email: "sarah.johnson@nexusvision.com",
    role: "Operator",
    status: "Active",
    createdAt: "2026-11-14T11:15:00.000Z",
  },
  {
    id: "USR-003",
    name: "David Wilson",
    email: "david.wilson@nexusvision.com",
    role: "Analyst",
    status: "Active",
    createdAt: "2026-11-18T08:45:00.000Z",
  },
  {
    id: "USR-004",
    name: "Emily Carter",
    email: "emily.carter@nexusvision.com",
    role: "Viewer",
    status: "Inactive",
    createdAt: "2026-11-20T13:20:00.000Z",
  },
  {
    id: "USR-005",
    name: "Michael Brown",
    email: "michael.brown@nexusvision.com",
    role: "Operator",
    status: "Active",
    createdAt: "2026-11-25T10:00:00.000Z",
  },
];

const roles: UserRole[] = [
  "Administrator",
  "Operator",
  "Analyst",
  "Viewer",
];

const roleDescriptions: Record<UserRole, string> = {
  Administrator: "Full workspace access and user administration.",
  Operator: "Monitor cameras, workflows and operational events.",
  Analyst: "Review intelligence, events and incident reports.",
  Viewer: "Read-only access to permitted workspace information.",
};

function readStoredUsers(): ManagedUser[] {
  try {
    const stored = localStorage.getItem(STORAGE_KEY);
    if (!stored) return [];

    const parsed: unknown = JSON.parse(stored);
    if (!Array.isArray(parsed)) return [];

    return parsed.filter(
      (item): item is ManagedUser =>
        Boolean(
          item &&
            typeof item === "object" &&
            typeof item.id === "string" &&
            typeof item.name === "string" &&
            typeof item.email === "string" &&
            typeof item.organizationId === "string"
        )
    );
  } catch (error) {
    console.error("Unable to load users:", error);
    return [];
  }
}

/**
 * Legacy records without organizationId are assigned to the currently
 * active organization once. New records always receive an organizationId.
 */
function loadUsers(organizationId: string): ManagedUser[] {
  if (!organizationId) return [];

  try {
    const stored = localStorage.getItem(STORAGE_KEY);

    if (stored) {
      const parsed: unknown = JSON.parse(stored);

      if (Array.isArray(parsed)) {
        return parsed
          .filter(
            (item) =>
              item &&
              typeof item === "object" &&
              typeof item.id === "string" &&
              typeof item.name === "string" &&
              typeof item.email === "string"
          )
          .map((item) => ({
            ...item,
            organizationId:
              typeof item.organizationId === "string"
                ? item.organizationId
                : organizationId,
          }))
          .filter(
            (item) => item.organizationId === organizationId
          ) as ManagedUser[];
      }
    }
  } catch (error) {
    console.error("Unable to load users:", error);
  }

  return initialUsers.map((user) => ({
    ...user,
    organizationId,
  }));
}

function createUserId(): string {
  return `USR-${Date.now().toString().slice(-8)}-${Math.random()
    .toString(36)
    .slice(2, 6)
    .toUpperCase()}`;
}

function formatDate(date: string): string {
  const parsed = new Date(date);

  if (Number.isNaN(parsed.getTime())) {
    return "Unknown";
  }

  return parsed.toLocaleDateString(undefined, {
    day: "2-digit",
    month: "short",
    year: "numeric",
  });
}

function getInitials(name: string): string {
  return name
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() ?? "")
    .join("");
}

function roleStyle(role: UserRole): string {
  switch (role) {
    case "Administrator":
      return "border-purple-500/20 bg-purple-500/10 text-purple-400";
    case "Operator":
      return "border-blue-500/20 bg-blue-500/10 text-blue-400";
    case "Analyst":
      return "border-cyan-500/20 bg-cyan-500/10 text-cyan-400";
    case "Viewer":
      return "border-slate-500/20 bg-slate-500/10 text-slate-400";
  }
}

interface UserFormProps {
  initialUser: ManagedUser | null;
  users: ManagedUser[];
  organizationId: string;
  onClose: () => void;
  onSave: (user: ManagedUser) => void;
}

function UserForm({
  initialUser,
  users,
  organizationId,
  onClose,
  onSave,
}: UserFormProps) {
  const [name, setName] = useState(initialUser?.name ?? "");
  const [email, setEmail] = useState(initialUser?.email ?? "");
  const [role, setRole] = useState<UserRole>(
    initialUser?.role ?? "Viewer"
  );
  const [status, setStatus] = useState<UserStatus>(
    initialUser?.status ?? "Active"
  );
  const [error, setError] = useState("");

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();

    const cleanName = name.trim();
    const cleanEmail = email.trim().toLowerCase();

    if (!cleanName || !cleanEmail) {
      setError("Please fill in all required fields.");
      return;
    }

    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
      setError("Please enter a valid email address.");
      return;
    }

    const duplicateEmail = users.some(
      (user) =>
        user.email.toLowerCase() === cleanEmail &&
        user.id !== initialUser?.id
    );

    if (duplicateEmail) {
      setError("A user with this email address already exists.");
      return;
    }

    const savedUser: ManagedUser = {
      id: initialUser?.id ?? createUserId(),
      name: cleanName,
      email: cleanEmail,
      role,
      status,
      createdAt: initialUser?.createdAt ?? new Date().toISOString(),
      organizationId,
    };

    onSave(savedUser);
  };

  return (
    <div className="fixed inset-0 z-[100] flex items-center justify-center overflow-y-auto bg-black/70 p-4 backdrop-blur-sm">
      <div className="my-auto w-full max-w-lg overflow-hidden rounded-2xl border border-white/[0.09] bg-[#111925] shadow-2xl">
        <div className="flex items-center justify-between border-b border-white/[0.07] px-6 py-5">
          <div>
            <h2 className="text-base font-semibold text-white">
              {initialUser ? "Edit user" : "Add new user"}
            </h2>
            <p className="mt-1 text-xs text-slate-500">
              Configure workspace access and account details.
            </p>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-2 text-slate-400 transition hover:bg-white/[0.06] hover:text-white"
          >
            <X size={18} />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-5 p-6">
          <div>
            <label className="mb-2 block text-xs font-medium text-slate-300">
              Full name <span className="text-red-400">*</span>
            </label>

            <div className="relative">
              <User
                size={15}
                className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-500"
              />

              <input
                autoFocus
                value={name}
                onChange={(event) => setName(event.target.value)}
                placeholder="Enter full name"
                maxLength={80}
                className="w-full rounded-lg border border-white/[0.08] bg-[#0B111B] py-3 pl-10 pr-3 text-sm text-white outline-none placeholder:text-slate-600 focus:border-blue-500/50"
              />
            </div>
          </div>

          <div>
            <label className="mb-2 block text-xs font-medium text-slate-300">
              Email address <span className="text-red-400">*</span>
            </label>

            <div className="relative">
              <Mail
                size={15}
                className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-500"
              />

              <input
                type="email"
                value={email}
                onChange={(event) => setEmail(event.target.value)}
                placeholder="name@company.com"
                maxLength={120}
                className="w-full rounded-lg border border-white/[0.08] bg-[#0B111B] py-3 pl-10 pr-3 text-sm text-white outline-none placeholder:text-slate-600 focus:border-blue-500/50"
              />
            </div>
          </div>

          <div>
            <label className="mb-2 block text-xs font-medium text-slate-300">
              Workspace role
            </label>

            <div className="relative">
              <ShieldCheck
                size={15}
                className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-500"
              />

              <select
                value={role}
                onChange={(event) =>
                  setRole(event.target.value as UserRole)
                }
                className="w-full appearance-none rounded-lg border border-white/[0.08] bg-[#0B111B] py-3 pl-10 pr-10 text-sm text-slate-200 outline-none focus:border-blue-500/50"
              >
                {roles.map((item) => (
                  <option key={item} value={item}>
                    {item}
                  </option>
                ))}
              </select>

              <ChevronDown
                size={15}
                className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-slate-500"
              />
            </div>

            <p className="mt-2 text-[10px] leading-relaxed text-slate-500">
              {roleDescriptions[role]}
            </p>
          </div>

          <div>
            <label className="mb-2 block text-xs font-medium text-slate-300">
              Account status
            </label>

            <div className="grid grid-cols-2 gap-2">
              {(["Active", "Inactive"] as UserStatus[]).map((item) => (
                <button
                  key={item}
                  type="button"
                  onClick={() => setStatus(item)}
                  className={`rounded-lg border px-3 py-2.5 text-xs font-medium transition ${
                    status === item
                      ? item === "Active"
                        ? "border-emerald-500/30 bg-emerald-500/10 text-emerald-400"
                        : "border-amber-500/30 bg-amber-500/10 text-amber-400"
                      : "border-white/[0.08] bg-white/[0.02] text-slate-500 hover:bg-white/[0.05]"
                  }`}
                >
                  {item}
                </button>
              ))}
            </div>
          </div>

          {error && (
            <div className="rounded-lg border border-red-500/20 bg-red-500/10 px-3 py-2.5 text-xs text-red-300">
              {error}
            </div>
          )}

          <div className="flex justify-end gap-2 border-t border-white/[0.07] pt-5">
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg border border-white/[0.08] px-4 py-2.5 text-xs font-medium text-slate-300 transition hover:bg-white/[0.05]"
            >
              Cancel
            </button>

            <button
              type="submit"
              className="flex items-center gap-2 rounded-lg bg-blue-600 px-4 py-2.5 text-xs font-semibold text-white transition hover:bg-blue-500"
            >
              <Check size={14} />
              {initialUser ? "Save changes" : "Create user"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

export default function UserManagement() {
  const currentUser = getCurrentUser();
  const organizationId = currentUser?.organizationId ?? "";

  const [users, setUsers] = useState<ManagedUser[]>(() =>
    loadUsers(organizationId)
  );
  const [search, setSearch] = useState("");
  const [roleFilter, setRoleFilter] = useState("All");
  const [statusFilter, setStatusFilter] = useState("All");
  const [showForm, setShowForm] = useState(false);
  const [editingUser, setEditingUser] = useState<ManagedUser | null>(null);
  const [menuUserId, setMenuUserId] = useState<string | null>(null);
  const [notice, setNotice] = useState("");

  useEffect(() => {
    if (!organizationId) return;

    try {
      const allStoredUsers = readStoredUsers();

      // Keep other organizations' records untouched.
      const otherOrganizationUsers = allStoredUsers.filter(
        (user) => user.organizationId !== organizationId
      );

      const currentOrganizationUsers = users.filter(
        (user) => user.organizationId === organizationId
      );

      localStorage.setItem(
        STORAGE_KEY,
        JSON.stringify([
          ...otherOrganizationUsers,
          ...currentOrganizationUsers,
        ])
      );
    } catch (error) {
      console.error("Unable to save users:", error);
      setNotice("Unable to save changes to browser storage.");
    }
  }, [users, organizationId]);

  useEffect(() => {
    if (!notice) return;

    const timeout = window.setTimeout(() => {
      setNotice("");
    }, 3000);

    return () => window.clearTimeout(timeout);
  }, [notice]);

  const filteredUsers = useMemo(() => {
    const query = search.trim().toLowerCase();

    return users.filter((user) => {
      const matchesSearch =
        !query ||
        user.name.toLowerCase().includes(query) ||
        user.email.toLowerCase().includes(query) ||
        user.id.toLowerCase().includes(query);

      const matchesRole =
        roleFilter === "All" || user.role === roleFilter;

      const matchesStatus =
        statusFilter === "All" || user.status === statusFilter;

      return matchesSearch && matchesRole && matchesStatus;
    });
  }, [users, search, roleFilter, statusFilter]);

  const activeCount = users.filter(
    (user) => user.status === "Active"
  ).length;

  const inactiveCount = users.filter(
    (user) => user.status === "Inactive"
  ).length;

  const adminCount = users.filter(
    (user) => user.role === "Administrator"
  ).length;

  const handleSaveUser = (user: ManagedUser) => {
    if (!organizationId || user.organizationId !== organizationId) {
      setNotice("Unable to save a user outside this organization.");
      return;
    }

    const existingUser = users.find((item) => item.id === user.id);

    // Prevent removing the final active administrator.
    if (
      existingUser?.role === "Administrator" &&
      existingUser.status === "Active" &&
      (user.role !== "Administrator" || user.status !== "Active")
    ) {
      const otherActiveAdmins = users.filter(
        (item) =>
          item.id !== user.id &&
          item.role === "Administrator" &&
          item.status === "Active"
      );

      if (otherActiveAdmins.length === 0) {
        setNotice("Keep at least one active administrator in the workspace.");
        return;
      }
    }

    const isEditing = Boolean(existingUser);

    setUsers((current) =>
      isEditing
        ? current.map((item) => (item.id === user.id ? user : item))
        : [user, ...current]
    );

    setShowForm(false);
    setEditingUser(null);
    setNotice(isEditing ? "User details updated." : "New user created.");
  };

  const handleEdit = (user: ManagedUser) => {
    if (user.organizationId !== organizationId) return;

    setEditingUser(user);
    setShowForm(true);
    setMenuUserId(null);
  };

  const handleToggleStatus = (user: ManagedUser) => {
    if (user.organizationId !== organizationId) return;

    const nextStatus: UserStatus =
      user.status === "Active" ? "Inactive" : "Active";

    if (
      user.role === "Administrator" &&
      user.status === "Active" &&
      nextStatus === "Inactive"
    ) {
      const otherActiveAdmins = users.filter(
        (item) =>
          item.id !== user.id &&
          item.role === "Administrator" &&
          item.status === "Active"
      );

      if (otherActiveAdmins.length === 0) {
        setMenuUserId(null);
        setNotice("You cannot deactivate the last active administrator.");
        return;
      }
    }

    setUsers((current) =>
      current.map((item) =>
        item.id === user.id
          ? { ...item, status: nextStatus }
          : item
      )
    );

    setMenuUserId(null);
    setNotice(`${user.name} is now ${nextStatus.toLowerCase()}.`);
  };

  const handleDelete = (user: ManagedUser) => {
    if (user.organizationId !== organizationId) return;

    if (user.role === "Administrator") {
      const otherAdmins = users.filter(
        (item) =>
          item.id !== user.id &&
          item.role === "Administrator" &&
          item.status === "Active"
      );

      if (user.status === "Active" && otherAdmins.length === 0) {
        setMenuUserId(null);
        setNotice("You cannot delete the last active administrator.");
        return;
      }
    }

    const confirmed = window.confirm(
      `Delete ${user.name} (${user.email})? This action cannot be undone.`
    );

    if (!confirmed) return;

    setUsers((current) =>
      current.filter(
        (item) =>
          item.id !== user.id &&
          item.organizationId === organizationId
      )
    );

    setMenuUserId(null);
    setNotice("User deleted successfully.");
  };

  const openCreateForm = () => {
    if (!organizationId) {
      setNotice("No active organization is associated with this account.");
      return;
    }

    setEditingUser(null);
    setShowForm(true);
  };

  if (!organizationId) {
    return (
      <div className="min-h-full bg-[#090D14] p-8 text-slate-100">
        <div className="rounded-xl border border-amber-500/20 bg-amber-500/5 p-6">
          <h2 className="text-sm font-semibold text-amber-300">
            Organization context unavailable
          </h2>
          <p className="mt-2 text-xs text-slate-400">
            Sign in with an organization account to manage workspace members.
          </p>
        </div>
      </div>
    );
  }

  return (
    <div
      className="min-h-full bg-[#090D14] p-5 text-slate-100 md:p-8"
      onClick={() => menuUserId && setMenuUserId(null)}
    >
      {/* HEADER */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2 text-[10px] text-slate-500">
            <span>NEXUS Vision</span>
            <span>/</span>
            <span>Management</span>
            <span>/</span>
            <span className="text-blue-400">User Management</span>
          </div>

          <h1 className="mt-3 text-2xl font-semibold tracking-tight">
            User Management
          </h1>

          <p className="mt-2 text-xs text-slate-400">
            Manage workspace members, roles and account access.
          </p>
          <p className="mt-1 text-[10px] text-slate-500">
            Organization: {currentUser?.organization}
          </p>
        </div>

        <button
          onClick={openCreateForm}
          className="flex items-center gap-2 rounded-lg bg-blue-600 px-4 py-2.5 text-xs font-semibold text-white transition hover:bg-blue-500"
        >
          <Plus size={15} />
          Add user
        </button>
      </div>

      {/* SUMMARY CARDS */}
      <div className="mt-8 grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {[
          {
            label: "Total users",
            value: users.length,
            icon: Users,
            color: "text-blue-400 bg-blue-500/10",
          },
          {
            label: "Active users",
            value: activeCount,
            icon: ShieldCheck,
            color: "text-emerald-400 bg-emerald-500/10",
          },
          {
            label: "Inactive users",
            value: inactiveCount,
            icon: Clock3,
            color: "text-amber-400 bg-amber-500/10",
          },
          {
            label: "Administrators",
            value: adminCount,
            icon: Shield,
            color: "text-purple-400 bg-purple-500/10",
          },
        ].map((stat) => {
          const Icon = stat.icon;

          return (
            <div
              key={stat.label}
              className="rounded-xl border border-white/[0.07] bg-[#111925] p-5"
            >
              <div className="flex items-center justify-between">
                <p className="text-xs text-slate-400">{stat.label}</p>

                <div className={`rounded-lg p-2 ${stat.color}`}>
                  <Icon size={17} />
                </div>
              </div>

              <p className="mt-4 text-2xl font-semibold tabular-nums">
                {stat.value}
              </p>
            </div>
          );
        })}
      </div>

      {/* USER DIRECTORY */}
      <section className="mt-8 overflow-hidden rounded-xl border border-white/[0.07] bg-[#111925]">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/[0.07] px-5 py-4">
          <div>
            <h2 className="text-sm font-semibold">Workspace members</h2>
            <p className="mt-1 text-[10px] text-slate-500">
              View and manage users who have access to this workspace.
            </p>
          </div>

          <div className="flex items-center gap-2 text-[10px] text-slate-500">
            <Users size={13} />
            {filteredUsers.length} of {users.length} users
          </div>
        </div>

        {/* FILTERS */}
        <div className="grid grid-cols-1 gap-3 border-b border-white/[0.06] p-4 md:grid-cols-3">
          <div className="relative">
            <Search
              size={15}
              className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-500"
            />

            <input
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder="Search name, email or ID..."
              className="w-full rounded-lg border border-white/[0.08] bg-black/20 py-2.5 pl-10 pr-3 text-xs text-white outline-none placeholder:text-slate-600 focus:border-blue-500/50"
            />
          </div>

          <select
            value={roleFilter}
            onChange={(event) => setRoleFilter(event.target.value)}
            className="rounded-lg border border-white/[0.08] bg-[#0D141E] px-3 py-2.5 text-xs text-slate-300 outline-none focus:border-blue-500/50"
          >
            <option value="All">All roles</option>
            {roles.map((role) => (
              <option key={role} value={role}>
                {role}
              </option>
            ))}
          </select>

          <select
            value={statusFilter}
            onChange={(event) => setStatusFilter(event.target.value)}
            className="rounded-lg border border-white/[0.08] bg-[#0D141E] px-3 py-2.5 text-xs text-slate-300 outline-none focus:border-blue-500/50"
          >
            <option value="All">All statuses</option>
            <option value="Active">Active</option>
            <option value="Inactive">Inactive</option>
          </select>
        </div>

        {/* TABLE */}
        {filteredUsers.length === 0 ? (
          <div className="px-5 py-16 text-center">
            <Users size={30} className="mx-auto text-slate-600" />

            <h3 className="mt-4 text-sm font-medium text-slate-300">
              No users found
            </h3>

            <p className="mt-2 text-xs text-slate-500">
              Try changing your search or filters, or add a new user.
            </p>

            <button
              onClick={() => {
                setSearch("");
                setRoleFilter("All");
                setStatusFilter("All");
              }}
              className="mt-4 text-xs text-blue-400 hover:text-blue-300"
            >
              Reset filters
            </button>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[760px] text-left">
              <thead>
                <tr className="border-b border-white/[0.06] text-[10px] uppercase tracking-wider text-slate-500">
                  <th className="px-5 py-4 font-medium">User</th>
                  <th className="px-5 py-4 font-medium">Role</th>
                  <th className="px-5 py-4 font-medium">Status</th>
                  <th className="px-5 py-4 font-medium">Added</th>
                  <th className="px-5 py-4 text-right font-medium">
                    Actions
                  </th>
                </tr>
              </thead>

              <tbody className="divide-y divide-white/[0.05]">
                {filteredUsers.map((user) => (
                  <tr
                    key={user.id}
                    className="transition hover:bg-white/[0.02]"
                  >
                    <td className="px-5 py-4">
                      <div className="flex items-center gap-3">
                        <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-blue-500/20 bg-blue-500/10 text-xs font-semibold text-blue-400">
                          {getInitials(user.name)}
                        </div>

                        <div className="min-w-0">
                          <p className="text-xs font-medium text-slate-200">
                            {user.name}
                          </p>

                          <p className="mt-1 text-[10px] text-slate-500">
                            {user.email}
                          </p>

                          <p className="mt-1 font-mono text-[9px] text-slate-600">
                            {user.id}
                          </p>
                        </div>
                      </div>
                    </td>

                    <td className="px-5 py-4">
                      <span
                        className={`inline-flex rounded-md border px-2.5 py-1 text-[10px] font-medium ${roleStyle(user.role)}`}
                      >
                        {user.role}
                      </span>
                    </td>

                    <td className="px-5 py-4">
                      <span
                        className={`inline-flex items-center gap-1.5 rounded-md border px-2.5 py-1 text-[10px] font-medium ${
                          user.status === "Active"
                            ? "border-emerald-500/20 bg-emerald-500/10 text-emerald-400"
                            : "border-slate-500/20 bg-slate-500/10 text-slate-400"
                        }`}
                      >
                        <span
                          className={`h-1.5 w-1.5 rounded-full ${
                            user.status === "Active"
                              ? "bg-emerald-400"
                              : "bg-slate-500"
                          }`}
                        />
                        {user.status}
                      </span>
                    </td>

                    <td className="px-5 py-4 text-[11px] text-slate-400">
                      {formatDate(user.createdAt)}
                    </td>

                    <td className="px-5 py-4">
                      <div className="relative flex justify-end">
                        <button
                          onClick={(event) => {
                            event.stopPropagation();
                            setMenuUserId(
                              menuUserId === user.id ? null : user.id
                            );
                          }}
                          className="rounded-lg p-2 text-slate-500 transition hover:bg-white/[0.06] hover:text-white"
                        >
                          <MoreHorizontal size={17} />
                        </button>

                        {menuUserId === user.id && (
                          <div
                            onClick={(event) => event.stopPropagation()}
                            className="absolute right-0 top-10 z-30 w-44 overflow-hidden rounded-xl border border-white/[0.09] bg-[#182231] py-1 shadow-2xl"
                          >
                            <button
                              onClick={() => handleEdit(user)}
                              className="flex w-full items-center gap-2 px-3 py-2.5 text-left text-xs text-slate-300 transition hover:bg-white/[0.06]"
                            >
                              <Pencil size={13} />
                              Edit user
                            </button>

                            <button
                              onClick={() => handleToggleStatus(user)}
                              className="flex w-full items-center gap-2 px-3 py-2.5 text-left text-xs text-slate-300 transition hover:bg-white/[0.06]"
                            >
                              <Power size={13} />
                              {user.status === "Active"
                                ? "Deactivate user"
                                : "Activate user"}
                            </button>

                            <div className="my-1 border-t border-white/[0.06]" />

                            <button
                              onClick={() => handleDelete(user)}
                              className="flex w-full items-center gap-2 px-3 py-2.5 text-left text-xs text-red-400 transition hover:bg-red-500/10"
                            >
                              <Trash2 size={13} />
                              Delete user
                            </button>
                          </div>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* ROLE INFORMATION */}
      <section className="mt-6 rounded-xl border border-white/[0.07] bg-[#111925] p-5">
        <div className="flex items-center gap-2">
          <ShieldCheck size={16} className="text-blue-400" />
          <h2 className="text-xs font-semibold text-slate-200">
            Workspace roles and permissions
          </h2>
        </div>

        <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
          {roles.map((role) => (
            <div
              key={role}
              className="rounded-lg border border-white/[0.06] bg-black/10 p-3"
            >
              <span
                className={`inline-flex rounded-md border px-2 py-1 text-[10px] font-medium ${roleStyle(role)}`}
              >
                {role}
              </span>

              <p className="mt-3 text-[10px] leading-relaxed text-slate-500">
                {roleDescriptions[role]}
              </p>
            </div>
          ))}
        </div>
      </section>

      {/* LOCAL STORAGE NOTICE */}
      <p className="mt-4 text-[10px] leading-relaxed text-slate-600">
        User records are currently stored in this browser and scoped to the
        signed-in organization. Authentication, server-side permissions and
        persistent account management must be enforced by the backend before
        production deployment.
      </p>

      {/* NOTIFICATION */}
      {notice && (
        <div className="fixed bottom-6 right-6 z-[110] flex items-center gap-3 rounded-xl border border-emerald-500/20 bg-[#14251F] px-4 py-3 text-xs text-emerald-300 shadow-2xl">
          <Check size={15} />
          {notice}
          <button
            onClick={() => setNotice("")}
            className="ml-2 text-emerald-400/70 hover:text-emerald-300"
          >
            <X size={14} />
          </button>
        </div>
      )}

      {/* ADD / EDIT MODAL */}
      {showForm && (
        <UserForm
          initialUser={editingUser}
          users={users}
          organizationId={organizationId}
          onClose={() => {
            setShowForm(false);
            setEditingUser(null);
          }}
          onSave={handleSaveUser}
        />
      )}
    </div>
  );
}
