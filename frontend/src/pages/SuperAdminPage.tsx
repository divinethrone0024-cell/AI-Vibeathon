
import {
  useEffect,
  useMemo,
  useState,
  type FormEvent,
  type ReactNode,
} from "react";
import { useNavigate } from "react-router-dom";
import {
  Activity,
  ArrowUpRight,
  Bell,
  Building2,
  Check,
  ChevronRight,
  CircleHelp,
  ClipboardList,
  Clock3,
  Command,
  Eye,
  FileText,
  Filter,
  Globe2,
  LayoutDashboard,
  LogOut,
  Menu,
  Plus,
  Search,
  Server,
  Settings,
  Shield,
  ShieldCheck,
  TrendingUp,
  Users,
  Video,
  X,
  RefreshCw,
  Save,
  AlertTriangle,
  Lock,
  Mail,
  Trash2,
  CalendarDays,
  CreditCard,
  Receipt,
  CalendarClock,
  CircleDollarSign,
} from "lucide-react";

import { getCurrentUser, logout } from "../auth/auth";

// ------------------------------------------------------
// TYPES
// ------------------------------------------------------

type OrganizationStatus = "Active" | "Suspended" | "Pending";

type Organization = {
  id: string;
  name: string;
  adminEmail: string;
  status: OrganizationStatus;
  plan: string;
  cameras: number;
  users: number;
  createdAt: string;
};


type AdministratorStatus = "Active" | "Suspended" | "Pending";

type Administrator = {
  id: string;
  name: string;
  email: string;
  organizationId: string;
  role: string;
  status: AdministratorStatus;
  createdAt: string;
  lastActive: string;
};

type HealthCheckStatus = "Healthy" | "Warning" | "Failed";

type IntegrationStatus = "Not configured" | "Configured" | "Needs attention";
type PlatformIntegration = {
  id: string;
  name: string;
  category: string;
  description: string;
  endpoint: string;
  status: IntegrationStatus;
  enabled: boolean;
  keyHint: string;
  lastChecked: string;
};

type HealthCheckResult = {
  id: string;
  name: string;
  detail: string;
  status: HealthCheckStatus;
  checkedAt: string;
};

type NavigationItem = {
  label: string;
  icon: typeof LayoutDashboard;
  section: string;
};

type AuditCategory =
  | "Organization"
  | "Security"
  | "System"
  | "Administrator";

type AuditEntry = {
  id: string;
  title: string;
  description: string;
  time: string;
  category: AuditCategory;
};

type PlatformPreferences = {
  platformName: string;
  maintenanceMode: boolean;
  emailNotifications: boolean;
  securityAlerts: boolean;
  sessionDuration: string;
  requireStrongPasswords: boolean;
  loginAlerts: boolean;
  incidentNotifications: boolean;
  pushNotifications: boolean;
  weeklyDigest: boolean;
};

type PermissionKey =
  | "dashboard.view"
  | "videoSources.view"
  | "videoSources.manage"
  | "workflows.view"
  | "workflows.manage"
  | "alerts.view"
  | "alerts.manage"
  | "analytics.view"
  | "users.view"
  | "users.manage"
  | "auditLogs.view"
  | "settings.manage";

type PlatformRole = {
  id: string;
  name: string;
  description: string;
  permissions: PermissionKey[];
  system: boolean;
  createdAt: string;
};

type SubscriptionStatus = "Active" | "Trial" | "Past due" | "Suspended" | "Cancelled" | "Expired";
type BillingCycle = "Monthly" | "Annual";
type BillingPlan = {
  id: string;
  name: string;
  description: string;
  monthlyPrice: number;
  annualPrice: number;
  userLimit: number;
  cameraLimit: number;
  storageLimitGb: number;
};
type OrganizationSubscription = {
  organizationId: string;
  planId: string;
  status: SubscriptionStatus;
  billingCycle: BillingCycle;
  startDate: string;
  renewalDate: string;
  storageUsedGb: number;
};
type BillingInvoice = {
  id: string;
  organizationId: string;
  amount: number;
  issuedDate: string;
  dueDate: string;
  status: "Paid" | "Pending" | "Overdue" | "Void";
};

const BILLING_STORAGE_KEY = "nexus_platform_subscriptions";
const BILLING_PLANS_STORAGE_KEY = "nexus_platform_billing_plans";
const BILLING_INVOICES_STORAGE_KEY = "nexus_platform_billing_invoices";

const defaultBillingPlans: BillingPlan[] = [
  { id: "free", name: "Free", description: "For evaluation and small pilots.", monthlyPrice: 0, annualPrice: 0, userLimit: 3, cameraLimit: 4, storageLimitGb: 10 },
  { id: "starter", name: "Starter", description: "Essential monitoring for growing teams.", monthlyPrice: 4999, annualPrice: 49990, userLimit: 10, cameraLimit: 16, storageLimitGb: 100 },
  { id: "professional", name: "Professional", description: "Advanced operations for active teams.", monthlyPrice: 12999, annualPrice: 129990, userLimit: 30, cameraLimit: 64, storageLimitGb: 500 },
  { id: "enterprise", name: "Enterprise", description: "Flexible capacity for large deployments.", monthlyPrice: 29999, annualPrice: 299990, userLimit: 250, cameraLimit: 500, storageLimitGb: 5000 },
];

function readBillingPlans(): BillingPlan[] {
  try {
    const raw = localStorage.getItem(BILLING_PLANS_STORAGE_KEY);
    if (!raw) return defaultBillingPlans;
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) && parsed.length ? parsed : defaultBillingPlans;
  } catch { return defaultBillingPlans; }
}

function readSubscriptions(orgs: Organization[]): OrganizationSubscription[] {
  try {
    const raw = localStorage.getItem(BILLING_STORAGE_KEY);
    const stored: OrganizationSubscription[] = raw ? JSON.parse(raw) : [];
    const existing = Array.isArray(stored) ? stored : [];
    const today = new Date();
    const renewal = new Date(today);
    renewal.setDate(renewal.getDate() + 30);
    const date = (value: Date) => value.toISOString().slice(0, 10);
    return orgs.map((org) => existing.find((item) => item.organizationId === org.id) || ({
      organizationId: org.id,
      planId: (org.plan || "Professional").toLowerCase(),
      status: org.status === "Suspended" ? "Suspended" : "Active",
      billingCycle: "Monthly",
      startDate: org.createdAt && !Number.isNaN(Date.parse(org.createdAt)) ? new Date(org.createdAt).toISOString().slice(0, 10) : date(today),
      renewalDate: date(renewal),
      storageUsedGb: Math.min(42, Math.max(8, org.cameras * 1.7)),
    }));
  } catch {
    return orgs.map((org) => ({ organizationId: org.id, planId: (org.plan || "Professional").toLowerCase(), status: "Active", billingCycle: "Monthly", startDate: new Date().toISOString().slice(0, 10), renewalDate: new Date(Date.now() + 30 * 86400000).toISOString().slice(0, 10), storageUsedGb: 12 }));
  }
}

function readBillingInvoices(): BillingInvoice[] {
  try {
    const raw = localStorage.getItem(BILLING_INVOICES_STORAGE_KEY);
    if (raw !== null) { const parsed = JSON.parse(raw); return Array.isArray(parsed) ? parsed : []; }
  } catch { /* use demo invoices */ }
  return [
    { id: "INV-2026-001", organizationId: "ORG-001", amount: 29999, issuedDate: "2026-12-01", dueDate: "2026-12-08", status: "Paid" },
    { id: "INV-2026-002", organizationId: "ORG-002", amount: 12999, issuedDate: "2026-12-05", dueDate: "2026-12-12", status: "Pending" },
  ];
}

const ROLE_STORAGE_KEY = "nexus_platform_roles";

const permissionGroups: { title: string; items: { key: PermissionKey; label: string; detail: string }[] }[] = [
  { title: "Workspace", items: [
    { key: "dashboard.view", label: "View dashboard", detail: "Open the platform overview and workspace dashboard." },
    { key: "analytics.view", label: "View analytics", detail: "Access reports, metrics and analytics." },
  ] },
  { title: "Video & workflows", items: [
    { key: "videoSources.view", label: "View video sources", detail: "View connected cameras and video sources." },
    { key: "videoSources.manage", label: "Manage video sources", detail: "Add, edit and remove video sources." },
    { key: "workflows.view", label: "View workflows", detail: "View detection workflows and configurations." },
    { key: "workflows.manage", label: "Manage workflows", detail: "Create, edit and publish workflows." },
  ] },
  { title: "Operations", items: [
    { key: "alerts.view", label: "View alerts & incidents", detail: "Review alerts, incidents and event history." },
    { key: "alerts.manage", label: "Manage alerts", detail: "Acknowledge, assign and resolve alerts." },
  ] },
  { title: "Administration", items: [
    { key: "users.view", label: "View users", detail: "View administrator and user records." },
    { key: "users.manage", label: "Manage users", detail: "Invite, edit, suspend and assign users." },
    { key: "auditLogs.view", label: "View audit logs", detail: "Review administrative activity records." },
    { key: "settings.manage", label: "Manage settings", detail: "Change platform and security preferences." },
  ] },
];

const allPermissions = permissionGroups.flatMap((group) => group.items.map((item) => item.key));

const defaultRoles: PlatformRole[] = [
  { id: "role-super-admin", name: "Super Admin", description: "Full platform access and control over all organizations.", permissions: allPermissions, system: true, createdAt: "System role" },
  { id: "role-org-admin", name: "Organization Admin", description: "Manages users, sources and workflows within an organization.", permissions: ["dashboard.view", "videoSources.view", "videoSources.manage", "workflows.view", "workflows.manage", "alerts.view", "alerts.manage", "analytics.view", "users.view", "users.manage", "auditLogs.view"], system: true, createdAt: "System role" },
  { id: "role-operator", name: "Operator", description: "Monitors live operations and handles incoming alerts.", permissions: ["dashboard.view", "videoSources.view", "workflows.view", "alerts.view", "alerts.manage"], system: true, createdAt: "System role" },
  { id: "role-analyst", name: "Analyst", description: "Reviews events and analytics without changing system configuration.", permissions: ["dashboard.view", "videoSources.view", "workflows.view", "alerts.view", "analytics.view", "auditLogs.view"], system: true, createdAt: "System role" },
  { id: "role-viewer", name: "Viewer", description: "Read-only access to the workspace dashboard and operational data.", permissions: ["dashboard.view", "videoSources.view", "workflows.view", "alerts.view"], system: true, createdAt: "System role" },
];

function readPlatformRoles(): PlatformRole[] {
  try {
    const stored = localStorage.getItem(ROLE_STORAGE_KEY);
    if (!stored) return defaultRoles;
    const parsed = JSON.parse(stored);
    return Array.isArray(parsed) && parsed.length ? parsed : defaultRoles;
  } catch {
    return defaultRoles;
  }
}

const STORAGE_KEY = "nexus_platform_organizations";
const AUDIT_STORAGE_KEY = "nexus_platform_audit_logs";
const SETTINGS_STORAGE_KEY = "nexus_platform_settings";
const ADMIN_STORAGE_KEY = "nexus_platform_administrators";
const INTEGRATIONS_STORAGE_KEY = "nexus_platform_integrations";

const defaultOrganizations: Organization[] = [
  {
    id: "ORG-001",
    name: "Police Operations",
    adminEmail: "admin@police.com",
    status: "Active",
    plan: "Enterprise",
    cameras: 24,
    users: 3,
    createdAt: "Dec 01, 2026",
  },
  {
    id: "ORG-002",
    name: "NEXUS Demo Workspace",
    adminEmail: "demo@nexus.com",
    status: "Active",
    plan: "Professional",
    cameras: 8,
    users: 2,
    createdAt: "Dec 05, 2026",
  },
];

const defaultPreferences: PlatformPreferences = {
  platformName: "NEXUS Vision",
  maintenanceMode: false,
  emailNotifications: true,
  securityAlerts: true,
  sessionDuration: "30",
  requireStrongPasswords: true,
  loginAlerts: true,
  incidentNotifications: true,
  pushNotifications: false,
  weeklyDigest: false,
};

const navigation: NavigationItem[] = [
  { label: "Overview", icon: LayoutDashboard, section: "PLATFORM" },
  { label: "Organizations", icon: Building2, section: "PLATFORM" },
  { label: "Administrators", icon: Users, section: "PLATFORM" },
  { label: "Subscriptions & Billing", icon: CreditCard, section: "PLATFORM" },
  { label: "Platform Analytics", icon: TrendingUp, section: "PLATFORM" },
  { label: "Platform Integrations", icon: Globe2, section: "SYSTEM" },
  { label: "System Health", icon: Activity, section: "MONITORING" },
  { label: "Audit Logs", icon: ClipboardList, section: "SECURITY" },
  { label: "Security & Access", icon: Shield, section: "SECURITY" },
  { label: "Platform Settings", icon: Settings, section: "SYSTEM" },
];

const defaultIntegrations: PlatformIntegration[] = [
  { id: "email", name: "Email & Notifications", category: "Communication", description: "SMTP or email-provider connection for administrator invitations and platform alerts.", endpoint: "", status: "Not configured", enabled: false, keyHint: "", lastChecked: "Never" },
  { id: "storage", name: "Object Storage", category: "Storage", description: "Storage provider for recordings, evidence exports and generated reports.", endpoint: "", status: "Not configured", enabled: false, keyHint: "", lastChecked: "Never" },
  { id: "ai", name: "AI Inference Service", category: "Intelligence", description: "Endpoint for video and audio inference services used by NEXUS Vision.", endpoint: "", status: "Not configured", enabled: false, keyHint: "", lastChecked: "Never" },
  { id: "video", name: "Video Stream Gateway", category: "Video", description: "Gateway used to connect camera streams and video sources.", endpoint: "", status: "Not configured", enabled: false, keyHint: "", lastChecked: "Never" },
  { id: "webhooks", name: "Outbound Webhooks", category: "Automation", description: "External webhook destination for alert and incident event delivery.", endpoint: "", status: "Not configured", enabled: false, keyHint: "", lastChecked: "Never" },
];

function readIntegrations(): PlatformIntegration[] {
  try {
    const stored = localStorage.getItem(INTEGRATIONS_STORAGE_KEY);
    if (!stored) return defaultIntegrations;
    const parsed = JSON.parse(stored);
    if (!Array.isArray(parsed)) return defaultIntegrations;
    return defaultIntegrations.map((item) => ({ ...item, ...(parsed.find((saved: PlatformIntegration) => saved.id === item.id) || {}) }));
  } catch {
    return defaultIntegrations;
  }
}

// ------------------------------------------------------
// STORAGE HELPERS
// ------------------------------------------------------

function readOrganizations(): Organization[] {
  try {
    const stored = localStorage.getItem(STORAGE_KEY);

    if (!stored) return defaultOrganizations;

    const parsed = JSON.parse(stored);

    return Array.isArray(parsed) ? parsed : defaultOrganizations;
  } catch {
    return defaultOrganizations;
  }
}


function administratorNameFromEmail(email: string): string {
  const localPart = email.split("@")[0] || "Administrator";
  return localPart
    .split(/[._-]+/)
    .filter(Boolean)
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(" ");
}

function createAdministratorFromOrganization(
  organization: Organization,
  id: string
): Administrator {
  return {
    id,
    name: administratorNameFromEmail(organization.adminEmail),
    email: organization.adminEmail,
    organizationId: organization.id,
    role: "Organization Admin",
    status: organization.status,
    createdAt: organization.createdAt,
    lastActive: "Not recorded",
  };
}

function readAdministrators(): Administrator[] {
  try {
    const stored = localStorage.getItem(ADMIN_STORAGE_KEY);
    if (stored !== null) {
      const parsed = JSON.parse(stored);
      return Array.isArray(parsed) ? parsed : [];
    }

    return readOrganizations().map((organization, index) =>
      createAdministratorFromOrganization(
        organization,
        `ADM-${String(index + 1).padStart(3, "0")}`
      )
    );
  } catch {
    return readOrganizations().map((organization, index) =>
      createAdministratorFromOrganization(
        organization,
        `ADM-${String(index + 1).padStart(3, "0")}`
      )
    );
  }
}

function readAuditLogs(): AuditEntry[] {
  try {
    const stored = localStorage.getItem(AUDIT_STORAGE_KEY);

    if (!stored) return [];

    const parsed = JSON.parse(stored);

    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function readPreferences(): PlatformPreferences {
  try {
    const stored = localStorage.getItem(SETTINGS_STORAGE_KEY);

    if (!stored) return defaultPreferences;

    const parsed = JSON.parse(stored);

    return {
      ...defaultPreferences,
      ...parsed,
    };
  } catch {
    return defaultPreferences;
  }
}

// ------------------------------------------------------
// REUSABLE COMPONENTS
// ------------------------------------------------------

function StatusBadge({ status }: { status: OrganizationStatus }) {
  const styles: Record<OrganizationStatus, string> = {
    Active: "border-emerald-500/20 bg-emerald-500/10 text-emerald-400",
    Suspended: "border-red-500/20 bg-red-500/10 text-red-400",
    Pending: "border-amber-500/20 bg-amber-500/10 text-amber-400",
  };

  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[10px] font-semibold ${styles[status]}`}
    >
      <span className="h-1.5 w-1.5 rounded-full bg-current" />
      {status}
    </span>
  );
}

function SectionHeading({
  eyebrow,
  title,
  description,
  action,
}: {
  eyebrow: string;
  title: string;
  description: string;
  action?: ReactNode;
}) {
  return (
    <div className="mb-7 flex flex-wrap items-end justify-between gap-4">
      <div>
        <p className="text-[10px] font-bold uppercase tracking-[2px] text-blue-400">
          {eyebrow}
        </p>
        <h2 className="mt-2 text-2xl font-bold tracking-tight text-white sm:text-3xl">
          {title}
        </h2>
        <p className="mt-2 text-sm text-slate-500">{description}</p>
      </div>
      {action}
    </div>
  );
}

function StatCard({
  label,
  value,
  change,
  icon: Icon,
  color = "blue",
}: {
  label: string;
  value: string | number;
  change: string;
  icon: typeof Building2;
  color?: "blue" | "green" | "purple" | "amber";
}) {
  const colors = {
    blue: "bg-blue-500/10 text-blue-400",
    green: "bg-emerald-500/10 text-emerald-400",
    purple: "bg-violet-500/10 text-violet-400",
    amber: "bg-amber-500/10 text-amber-400",
  };

  return (
    <div className="rounded-xl border border-white/[0.07] bg-[#0D1521] p-5 transition hover:border-white/[0.13]">
      <div className="flex items-center justify-between">
        <div
          className={`flex h-10 w-10 items-center justify-center rounded-xl ${colors[color]}`}
        >
          <Icon size={19} />
        </div>
        <span className="flex items-center gap-1 text-[10px] font-semibold text-emerald-400">
          <ArrowUpRight size={12} />
          {change}
        </span>
      </div>
      <p className="mt-5 text-xs text-slate-500">{label}</p>
      <p className="mt-1 text-2xl font-bold tracking-tight text-white">
        {value}
      </p>
    </div>
  );
}

function ToggleRow({
  title,
  description,
  checked,
  onChange,
}: {
  title: string;
  description: string;
  checked: boolean;
  onChange: (value: boolean) => void;
}) {
  return (
    <div className="flex items-center justify-between gap-4 border-b border-white/[0.05] py-4 last:border-0">
      <div className="min-w-0">
        <p className="text-xs font-semibold text-slate-200">{title}</p>
        <p className="mt-1 text-[10px] leading-5 text-slate-500">
          {description}
        </p>
      </div>

      <button
        type="button"
        role="switch"
        aria-checked={checked}
        onClick={() => onChange(!checked)}
        className={`relative h-6 w-11 shrink-0 rounded-full transition ${
          checked ? "bg-blue-600" : "bg-slate-700"
        }`}
      >
        <span
          className={`absolute top-1 h-4 w-4 rounded-full bg-white transition ${
            checked ? "left-6" : "left-1"
          }`}
        />
      </button>
    </div>
  );
}

// ------------------------------------------------------
// MAIN PAGE
// ------------------------------------------------------

export default function SuperAdminPage() {
  const navigate = useNavigate();
  const user = getCurrentUser();

  const [activePage, setActivePage] = useState("Overview");
  const [sidebarOpen, setSidebarOpen] = useState(false);

  const [organizations, setOrganizations] =
    useState<Organization[]>(readOrganizations);
  const [billingPlans, setBillingPlans] = useState<BillingPlan[]>(readBillingPlans);
  const [subscriptions, setSubscriptions] = useState<OrganizationSubscription[]>(() => readSubscriptions(readOrganizations()));
  const [billingInvoices, setBillingInvoices] = useState<BillingInvoice[]>(readBillingInvoices);
  const [billingSearch, setBillingSearch] = useState("");
  const [billingStatusFilter, setBillingStatusFilter] = useState("All");
  const [subscriptionModalOpen, setSubscriptionModalOpen] = useState(false);
  const [subscriptionForm, setSubscriptionForm] = useState<OrganizationSubscription | null>(null);
  const [planModalOpen, setPlanModalOpen] = useState(false);
  const [editingBillingPlan, setEditingBillingPlan] = useState<BillingPlan | null>(null);
  const [billingPlanForm, setBillingPlanForm] = useState<BillingPlan>({ id: "", name: "", description: "", monthlyPrice: 0, annualPrice: 0, userLimit: 5, cameraLimit: 8, storageLimitGb: 50 });
  const [billingFormError, setBillingFormError] = useState("");

  const [auditLogs, setAuditLogs] = useState<AuditEntry[]>(readAuditLogs);
  const [preferences, setPreferences] =
    useState<PlatformPreferences>(readPreferences);

  const [searchQuery, setSearchQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState("All");

  const [adminSearch, setAdminSearch] = useState("");
  const [adminStatusFilter, setAdminStatusFilter] = useState("All");
  const [adminOrganizationFilter, setAdminOrganizationFilter] = useState("All");
  const [administrators, setAdministrators] =
    useState<Administrator[]>(readAdministrators);
  const [adminModalOpen, setAdminModalOpen] = useState(false);
  const [adminInviteMode, setAdminInviteMode] = useState(false);
  const [editingAdmin, setEditingAdmin] = useState<Administrator | null>(null);
  const [adminFormError, setAdminFormError] = useState("");
  const [adminName, setAdminName] = useState("");
  const [adminEmailInput, setAdminEmailInput] = useState("");
  const [adminOrganizationId, setAdminOrganizationId] = useState("");
  const [adminRole, setAdminRole] = useState("Organization Admin");
  const [adminStatus, setAdminStatus] =
    useState<AdministratorStatus>("Active");
  const [auditSearch, setAuditSearch] = useState("");
  const [auditFilter, setAuditFilter] = useState("All");

  const [createModalOpen, setCreateModalOpen] = useState(false);
  const [selectedOrganization, setSelectedOrganization] =
    useState<Organization | null>(null);
  const [selectedAdmin, setSelectedAdmin] =
    useState<Administrator | null>(null);

  const [formError, setFormError] = useState("");
  const [actionMessage, setActionMessage] = useState("");

  const [organizationName, setOrganizationName] = useState("");
  const [adminEmail, setAdminEmail] = useState("");
  const [plan, setPlan] = useState("Professional");

  const [lastHealthCheck, setLastHealthCheck] = useState<Date | null>(null);
  const [healthCheckCount, setHealthCheckCount] = useState(0);
  const [healthChecking, setHealthChecking] = useState(false);
  const [healthResults, setHealthResults] = useState<HealthCheckResult[]>([]);

  const [helpOpen, setHelpOpen] = useState(false);
  const [notificationsOpen, setNotificationsOpen] = useState(false);
  const [settingsSaved, setSettingsSaved] = useState(false);
  const [analyticsDateRange, setAnalyticsDateRange] = useState<"7" | "30" | "90" | "all">("30");

const [analyticsOrganization, setAnalyticsOrganization] =
  useState("All");
  const [platformRoles, setPlatformRoles] = useState<PlatformRole[]>(readPlatformRoles);
  const [roleModalOpen, setRoleModalOpen] = useState(false);
  const [editingRole, setEditingRole] = useState<PlatformRole | null>(null);
  const [roleName, setRoleName] = useState("");
  const [roleDescription, setRoleDescription] = useState("");
  const [rolePermissions, setRolePermissions] = useState<PermissionKey[]>([]);
  const [roleFormError, setRoleFormError] = useState("");
  const [roleSearch, setRoleSearch] = useState("");
  const [integrations, setIntegrations] = useState<PlatformIntegration[]>(readIntegrations);
  const [integrationModal, setIntegrationModal] = useState<PlatformIntegration | null>(null);
  const [integrationEndpoint, setIntegrationEndpoint] = useState("");
  const [integrationApiKey, setIntegrationApiKey] = useState("");
  const [integrationError, setIntegrationError] = useState("");
  const [integrationShowKey, setIntegrationShowKey] = useState(false);
  // ------------------------------------------------------
  // PERSISTENCE
  // ------------------------------------------------------

  useEffect(() => {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(organizations));
  }, [organizations]);

  useEffect(() => { localStorage.setItem(BILLING_PLANS_STORAGE_KEY, JSON.stringify(billingPlans)); }, [billingPlans]);
  useEffect(() => { localStorage.setItem(BILLING_STORAGE_KEY, JSON.stringify(subscriptions)); }, [subscriptions]);
  useEffect(() => { localStorage.setItem(BILLING_INVOICES_STORAGE_KEY, JSON.stringify(billingInvoices)); }, [billingInvoices]);
  useEffect(() => {
    setSubscriptions((previous) => {
      const current = readSubscriptions(organizations);
      return organizations.map((org) => previous.find((item) => item.organizationId === org.id) || current.find((item) => item.organizationId === org.id)!);
    });
  }, [organizations]);

  useEffect(() => {
    localStorage.setItem(AUDIT_STORAGE_KEY, JSON.stringify(auditLogs));
  }, [auditLogs]);

  useEffect(() => {
    localStorage.setItem(ADMIN_STORAGE_KEY, JSON.stringify(administrators));
  }, [administrators]);

  useEffect(() => {
    localStorage.setItem(INTEGRATIONS_STORAGE_KEY, JSON.stringify(integrations));
  }, [integrations]);

  useEffect(() => {
    localStorage.setItem(ROLE_STORAGE_KEY, JSON.stringify(platformRoles));
  }, [platformRoles]);

  // Platform preferences are intentionally persisted only by the Save settings action.
  // This keeps the UI's unsaved-changes message accurate.

  // ------------------------------------------------------
  // DERIVED DATA
  // ------------------------------------------------------

  const activeOrganizations = organizations.filter(
    (org) => org.status === "Active"
  ).length;

  const pendingOrganizations = organizations.filter(
    (org) => org.status === "Pending"
  ).length;

  const suspendedOrganizations = organizations.filter(
    (org) => org.status === "Suspended"
  ).length;

  const totalUsers = organizations.reduce(
    (total, org) => total + org.users,
    0
  );

  const totalCameras = organizations.reduce(
    (total, org) => total + org.cameras,
    0
  );

  const filteredOrganizations = useMemo(() => {
    return organizations.filter((org) => {
      const query = searchQuery.toLowerCase();

      const matchesSearch =
        org.name.toLowerCase().includes(query) ||
        org.adminEmail.toLowerCase().includes(query) ||
        org.id.toLowerCase().includes(query);

      const matchesStatus =
        statusFilter === "All" || org.status === statusFilter;

      return matchesSearch && matchesStatus;
    });
  }, [organizations, searchQuery, statusFilter]);

  const filteredAdministrators = useMemo(() => {
    const query = adminSearch.trim().toLowerCase();

    return administrators.filter((administrator) => {
      const organization = organizations.find(
        (org) => org.id === administrator.organizationId
      );
      const organizationName = organization?.name || "Unassigned";
      const matchesSearch =
        administrator.name.toLowerCase().includes(query) ||
        administrator.email.toLowerCase().includes(query) ||
        administrator.id.toLowerCase().includes(query) ||
        administrator.role.toLowerCase().includes(query) ||
        organizationName.toLowerCase().includes(query);
      const matchesStatus =
        adminStatusFilter === "All" ||
        administrator.status === adminStatusFilter;
      const matchesOrganization =
        adminOrganizationFilter === "All" ||
        administrator.organizationId === adminOrganizationFilter;
      return matchesSearch && matchesStatus && matchesOrganization;
    });
  }, [
    administrators,
    organizations,
    adminSearch,
    adminStatusFilter,
    adminOrganizationFilter,
  ]);

  const filteredAuditLogs = useMemo(() => {
    const query = auditSearch.toLowerCase();

    return auditLogs.filter((log) => {
      const matchesSearch =
        log.title.toLowerCase().includes(query) ||
        log.description.toLowerCase().includes(query) ||
        log.id.toLowerCase().includes(query);

      const matchesCategory =
        auditFilter === "All" || log.category === auditFilter;

      return matchesSearch && matchesCategory;
    });
  }, [auditLogs, auditSearch, auditFilter]);

  // ------------------------------------------------------
  // AUDIT LOGGING
  // ------------------------------------------------------

  const addAuditLog = (
    title: string,
    description: string,
    category: AuditCategory
  ) => {
    const entry: AuditEntry = {
      id: `EVT-${Date.now()}`,
      title,
      description,
      category,
      time: new Date().toLocaleString("en-IN"),
    };

    setAuditLogs((previous) => [entry, ...previous].slice(0, 500));
  };

  // ------------------------------------------------------
  // ACTIONS
  // ------------------------------------------------------

  const handleLogout = () => {
    logout();
    navigate("/login", { replace: true });
  };

  const updatePreference = <K extends keyof PlatformPreferences>(
    key: K,
    value: PlatformPreferences[K]
  ) => {
    setPreferences((previous) => ({
      ...previous,
      [key]: value,
    }));

    setSettingsSaved(false);
  };

  const handleCreateOrganization = (
    event: FormEvent<HTMLFormElement>
  ) => {
    event.preventDefault();
    setFormError("");

    const normalizedName = organizationName.trim();
    const normalizedEmail = adminEmail.trim().toLowerCase();

    if (!normalizedName || !normalizedEmail) {
      setFormError("Please complete all required fields.");
      return;
    }

    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalizedEmail)) {
      setFormError("Please enter a valid administrator email.");
      return;
    }

    const duplicate = organizations.some(
      (org) =>
        org.name.toLowerCase() === normalizedName.toLowerCase() ||
        org.adminEmail.toLowerCase() === normalizedEmail
    );

    if (duplicate) {
      setFormError(
        "An organization with this name or email already exists."
      );
      return;
    }

    const nextNumber =
      organizations.reduce((max, org) => {
        const number = Number(org.id.replace("ORG-", ""));
        return Number.isNaN(number) ? max : Math.max(max, number);
      }, 0) + 1;

    const newOrganization: Organization = {
      id: `ORG-${String(nextNumber).padStart(3, "0")}`,
      name: normalizedName,
      adminEmail: normalizedEmail,
      status: "Pending",
      plan,
      cameras: 0,
      users: 1,
      createdAt: new Date().toLocaleDateString("en-IN", {
        day: "2-digit",
        month: "short",
        year: "numeric",
      }),
    };

    setOrganizations((previous) => [...previous, newOrganization]);

    setAdministrators((previous) => {
      const existing = previous.find(
        (administrator) =>
          administrator.email.toLowerCase() === normalizedEmail
      );
      if (existing) {
        return previous.map((administrator) =>
          administrator.id === existing.id
            ? {
                ...administrator,
                organizationId: newOrganization.id,
                role: "Organization Admin",
                status: "Pending",
              }
            : administrator
        );
      }
      const nextAdminNumber = previous.reduce((max, administrator) => {
        const number = Number(administrator.id.replace("ADM-", ""));
        return Number.isNaN(number) ? max : Math.max(max, number);
      }, 0) + 1;
      return [
        ...previous,
        {
          ...createAdministratorFromOrganization(
            newOrganization,
            `ADM-${String(nextAdminNumber).padStart(3, "0")}`
          ),
          status: "Pending",
        },
      ];
    });

    addAuditLog(
      "Organization created",
      `${normalizedName} (${newOrganization.id}) was registered with Pending status.`,
      "Organization"
    );

    setOrganizationName("");
    setAdminEmail("");
    setPlan("Professional");
    setCreateModalOpen(false);
    setActivePage("Organizations");
    setActionMessage(
      "Organization created successfully. It is awaiting approval."
    );
  };

  const updateOrganizationStatus = (
    id: string,
    status: OrganizationStatus
  ) => {
    const organization = organizations.find((org) => org.id === id);

    if (!organization || organization.status === status) return;

    setOrganizations((previous) =>
      previous.map((org) =>
        org.id === id ? { ...org, status } : org
      )
    );

    setSelectedOrganization((previous) =>
      previous?.id === id ? { ...previous, status } : previous
    );

    addAuditLog(
      `Organization ${status.toLowerCase()}`,
      `${organization.name} (${organization.id}) status changed from ${organization.status} to ${status}.`,
      "Organization"
    );

    const messages: Record<OrganizationStatus, string> = {
      Active: "Organization approved/reactivated successfully.",
      Pending: "Organization moved back to Pending review.",
      Suspended: "Organization suspended successfully.",
    };

    setActionMessage(messages[status]);
  };

  const handleDeleteOrganization = (org: Organization) => {
    const confirmed = window.confirm(
      `Are you sure you want to permanently delete "${org.name}" (${org.id})? This action cannot be undone.`
    );

    if (!confirmed) return;

    addAuditLog(
      "Organization deleted",
      `${org.name} (${org.id}) was deleted from local demo records.`,
      "Organization"
    );

    setOrganizations((previous) =>
      previous.filter((item) => item.id !== org.id)
    );

    setAdministrators((previous) =>
      previous.map((administrator) =>
        administrator.organizationId === org.id
          ? { ...administrator, organizationId: "" }
          : administrator
      )
    );

    addAuditLog(
      "Administrator organization association removed",
      `Administrator contact records previously associated with ${org.name} (${org.id}) were retained as unassigned.`,
      "Administrator"
    );

    setSelectedOrganization(null);
    setActionMessage(`${org.name} has been deleted. Related administrator records were retained.`);
  };

  const runHealthCheck = () => {
    if (healthChecking) return;

    setHealthChecking(true);

    window.setTimeout(() => {
      const checkedAt = new Date().toLocaleTimeString("en-IN", {
        hour: "2-digit",
        minute: "2-digit",
        second: "2-digit",
      });

      const checkStorageArray = (key: string): HealthCheckStatus => {
        try {
          const raw = localStorage.getItem(key);
          if (raw === null) return "Healthy";
          const parsed: unknown = JSON.parse(raw);
          return Array.isArray(parsed) ? "Healthy" : "Warning";
        } catch {
          return "Failed";
        }
      };

      let storageWritable = false;
      try {
        const probeKey = "nexus_platform_health_probe";
        localStorage.setItem(probeKey, "ok");
        storageWritable = localStorage.getItem(probeKey) === "ok";
        localStorage.removeItem(probeKey);
      } catch {
        storageWritable = false;
      }

      const results: HealthCheckResult[] = [
        {
          id: "browser",
          name: "Browser network status",
          detail: navigator.onLine
            ? "Browser reports an active network connection. This does not verify API availability."
            : "Browser reports that the device is offline.",
          status: navigator.onLine ? "Healthy" : "Warning",
          checkedAt,
        },
        {
          id: "storage",
          name: "Local storage read/write",
          detail: storageWritable
            ? "The app can write, read and remove a temporary local storage value."
            : "Local storage could not complete a write/read test. Check browser storage permissions or private mode settings.",
          status: storageWritable ? "Healthy" : "Failed",
          checkedAt,
        },
        {
          id: "organizations",
          name: "Organization records",
          detail: "Checks whether locally saved organization data is valid JSON array data.",
          status: checkStorageArray(STORAGE_KEY),
          checkedAt,
        },
        {
          id: "administrators",
          name: "Administrator records",
          detail: "Checks whether locally saved administrator data is valid JSON array data.",
          status: checkStorageArray(ADMIN_STORAGE_KEY),
          checkedAt,
        },
        {
          id: "audit",
          name: "Audit log records",
          detail: "Checks whether locally saved audit log data is valid JSON array data.",
          status: checkStorageArray(AUDIT_STORAGE_KEY),
          checkedAt,
        },
        {
          id: "session",
          name: "Current admin session",
          detail: user
            ? "A local session is available for the signed-in administrator."
            : "No current user session was returned by the local authentication helper.",
          status: user ? "Healthy" : "Warning",
          checkedAt,
        },
        {
          id: "integrations",
          name: "Platform integration records",
          detail: "Checks saved integration configuration records for valid array data.",
          status: checkStorageArray(INTEGRATIONS_STORAGE_KEY),
          checkedAt,
        },
        {
          id: "roles",
          name: "Role and permission records",
          detail: "Checks saved RBAC role records for valid array data.",
          status: checkStorageArray(ROLE_STORAGE_KEY),
          checkedAt,
        },
        {
          id: "billing-plans",
          name: "Billing plan records",
          detail: "Checks saved subscription plan records for valid array data.",
          status: checkStorageArray(BILLING_PLANS_STORAGE_KEY),
          checkedAt,
        },
        {
          id: "subscriptions",
          name: "Subscription records",
          detail: "Checks saved organization subscription records for valid array data.",
          status: checkStorageArray(BILLING_STORAGE_KEY),
          checkedAt,
        },
        {
          id: "invoices",
          name: "Invoice records",
          detail: "Checks saved billing invoice records for valid array data.",
          status: checkStorageArray(BILLING_INVOICES_STORAGE_KEY),
          checkedAt,
        },
        {
          id: "preferences",
          name: "Platform preferences",
          detail: "Checks saved platform settings for valid JSON data.",
          status: (() => {
            try {
              const raw = localStorage.getItem(SETTINGS_STORAGE_KEY);
              if (raw === null) return "Healthy";
              const parsed: unknown = JSON.parse(raw);
              return parsed && typeof parsed === "object" && !Array.isArray(parsed) ? "Healthy" : "Warning";
            } catch {
              return "Failed";
            }
          })(),
          checkedAt,
        },
      ];

      setHealthResults(results);
      setLastHealthCheck(new Date());
      setHealthCheckCount((previous) => previous + 1);
      setHealthChecking(false);

      const failed = results.filter((result) => result.status === "Failed").length;
      const warnings = results.filter((result) => result.status === "Warning").length;
      addAuditLog(
        "Manual system diagnostics completed",
        `Completed ${results.length} frontend checks: ${failed} failed, ${warnings} warning(s). No backend services were contacted.`,
        "System"
      );
      setActionMessage(
        failed > 0
          ? `Diagnostics completed: ${failed} failed check(s), ${warnings} warning(s).`
          : warnings > 0
            ? `Diagnostics completed with ${warnings} warning(s).`
            : "All available frontend diagnostics passed."
      );
    }, 350);
  };

  const saveSettings = () => {
    try {
      localStorage.setItem(
        SETTINGS_STORAGE_KEY,
        JSON.stringify(preferences)
      );

      setSettingsSaved(true);
      addAuditLog(
        "Platform settings updated",
        "Platform preferences were updated in local browser storage.",
        "System"
      );
      setActionMessage("Platform settings saved locally.");
    } catch {
      setSettingsSaved(false);
      setActionMessage(
        "Settings could not be saved. Check browser storage availability and try again."
      );
    }
  };

  const clearAuditLogs = () => {
    const confirmed = window.confirm(
      "Delete all locally stored audit log entries?"
    );

    if (!confirmed) return;

    setAuditLogs([]);

    setActionMessage("Audit logs cleared.");
  };


  const openAdminModal = (administrator?: Administrator, invite = false) => {
    setAdminFormError("");
    setAdminInviteMode(invite && !administrator);
    setEditingAdmin(administrator || null);
    setAdminName(administrator?.name || "");
    setAdminEmailInput(administrator?.email || "");
    setAdminOrganizationId(administrator?.organizationId || "");
    setAdminRole(administrator?.role || "Organization Admin");
    setAdminStatus(administrator?.status || (invite ? "Pending" : "Active"));
    setAdminModalOpen(true);
  };

  const saveAdministrator = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setAdminFormError("");

    const normalizedName = adminName.trim();
    const normalizedEmail = adminEmailInput.trim().toLowerCase();
    const normalizedRole = adminRole.trim();

    if (!normalizedName || !normalizedEmail || !normalizedRole) {
      setAdminFormError("Name, email and role are required.");
      return;
    }
    if (!/^[^\\s@]+@[^\\s@]+\\.[^\\s@]+$/.test(normalizedEmail)) {
      setAdminFormError("Enter a valid email address.");
      return;
    }
    const duplicate = administrators.some(
      (administrator) =>
        administrator.email.toLowerCase() === normalizedEmail &&
        administrator.id !== editingAdmin?.id
    );
    if (duplicate) {
      setAdminFormError("An administrator with this email already exists.");
      return;
    }

    if (
      adminOrganizationId &&
      !organizations.some((organization) => organization.id === adminOrganizationId)
    ) {
      setAdminFormError("Select a valid organization or choose Unassigned.");
      return;
    }

    const associatedOrganization = organizations.find(
      (organization) => organization.id === adminOrganizationId
    );
    const now = new Date().toLocaleDateString("en-IN", {
      day: "2-digit",
      month: "short",
      year: "numeric",
    });

    if (editingAdmin) {
      setAdministrators((previous) =>
        previous.map((administrator) =>
          administrator.id === editingAdmin.id
            ? {
                ...administrator,
                name: normalizedName,
                email: normalizedEmail,
                organizationId: adminOrganizationId,
                role: normalizedRole,
                status: adminStatus,
              }
            : administrator
        )
      );
      addAuditLog(
        "Administrator updated",
        `${normalizedName} (${editingAdmin.id}) was updated${associatedOrganization ? ` for ${associatedOrganization.name}` : " as an unassigned contact"}.`,
        "Administrator"
      );
      setActionMessage("Administrator record updated.");
    } else {
      const nextNumber = administrators.reduce((max, administrator) => {
        const number = Number(administrator.id.replace("ADM-", ""));
        return Number.isNaN(number) ? max : Math.max(max, number);
      }, 0) + 1;
      const newAdministrator: Administrator = {
        id: `ADM-${String(nextNumber).padStart(3, "0")}`,
        name: normalizedName,
        email: normalizedEmail,
        organizationId: adminOrganizationId,
        role: normalizedRole,
        status: adminInviteMode ? "Pending" : adminStatus,
        createdAt: now,
        lastActive: "Not recorded",
      };
      setAdministrators((previous) => [...previous, newAdministrator]);
      addAuditLog(
        adminInviteMode ? "Administrator invitation drafted" : "Administrator created",
        `${normalizedName} (${newAdministrator.id}) was ${adminInviteMode ? "added as a pending invitation draft" : "added"}${associatedOrganization ? ` for ${associatedOrganization.name}` : " as an unassigned contact"}. No email was sent.`,
        "Administrator"
      );
      setActionMessage(adminInviteMode ? "Invitation draft created locally. No email was sent." : "Administrator contact record created.");
    }

    setAdminModalOpen(false);
    setEditingAdmin(null);
    setAdminInviteMode(false);
  };

  const requestAdministratorPasswordReset = (administrator: Administrator) => {
    addAuditLog(
      "Password reset requested",
      `A local password-reset request was recorded for ${administrator.name} (${administrator.email}). No reset email or token was generated.`,
      "Security"
    );
    setActionMessage(`Password-reset request recorded locally for ${administrator.email}. No email was sent.`);
  };

  const updateAdministratorStatus = (
    administrator: Administrator,
    status: AdministratorStatus
  ) => {
    if (administrator.status === status) return;
    setAdministrators((previous) =>
      previous.map((item) =>
        item.id === administrator.id ? { ...item, status } : item
      )
    );
    addAuditLog(
      "Administrator status changed",
      `${administrator.name} (${administrator.id}) status changed from ${administrator.status} to ${status}.`,
      "Administrator"
    );
    setSelectedAdmin((current) =>
      current?.id === administrator.id ? { ...current, status } : current
    );
    setActionMessage(`${administrator.name}'s status changed to ${status}.`);
  };

  const deleteAdministrator = (administrator: Administrator) => {
    const confirmed = window.confirm(
      `Delete administrator contact "${administrator.name}" (${administrator.email})? This only removes the local demo contact record.`
    );
    if (!confirmed) return;
    setAdministrators((previous) =>
      previous.filter((item) => item.id !== administrator.id)
    );
    addAuditLog(
      "Administrator deleted",
      `${administrator.name} (${administrator.id}) was deleted from local demo records.`,
      "Administrator"
    );
    setSelectedAdmin(null);
    setActionMessage("Administrator contact record deleted.");
  };

  // ------------------------------------------------------
  // OVERVIEW
  // ------------------------------------------------------

  const renderOverview = () => (
    <>
      <SectionHeading
        eyebrow="Platform overview"
        title={`Good ${
          new Date().getHours() < 12
            ? "morning"
            : new Date().getHours() < 17
              ? "afternoon"
              : "evening"
        }, ${user?.name?.split(" ")[0] || "Admin"}`}
        description="Here's what's happening across your NEXUS Vision platform."
        action={
          <button
            onClick={() => setCreateModalOpen(true)}
            className="flex items-center gap-2 rounded-lg bg-blue-600 px-4 py-2.5 text-xs font-semibold text-white transition hover:bg-blue-500"
          >
            <Plus size={15} /> Add organization
          </button>
        }
      />

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard
          label="Total organizations"
          value={organizations.length.toString().padStart(2, "0")}
          change="Platform"
          icon={Building2}
        />
        <StatCard
          label="Active organizations"
          value={activeOrganizations.toString().padStart(2, "0")}
          change="Live"
          icon={Globe2}
          color="green"
        />
        <StatCard
          label="Registered users"
          value={totalUsers.toString().padStart(2, "0")}
          change="Accounts"
          icon={Users}
          color="purple"
        />
        <StatCard
          label="Connected cameras"
          value={totalCameras.toString().padStart(2, "0")}
          change="Sources"
          icon={Video}
          color="amber"
        />
      </div>

      <div className="mt-6 grid gap-4 sm:grid-cols-3">
        <div className="rounded-xl border border-amber-500/15 bg-[#0D1521] p-4">
          <p className="text-[11px] text-slate-500">Awaiting approval</p>
          <p className="mt-2 text-2xl font-bold text-amber-400">
            {pendingOrganizations}
          </p>
        </div>

        <div className="rounded-xl border border-emerald-500/15 bg-[#0D1521] p-4">
          <p className="text-[11px] text-slate-500">Approved</p>
          <p className="mt-2 text-2xl font-bold text-emerald-400">
            {activeOrganizations}
          </p>
        </div>

        <div className="rounded-xl border border-red-500/15 bg-[#0D1521] p-4">
          <p className="text-[11px] text-slate-500">Suspended</p>
          <p className="mt-2 text-2xl font-bold text-red-400">
            {suspendedOrganizations}
          </p>
        </div>
      </div>

      <div className="mt-6 grid gap-5 xl:grid-cols-[1.55fr_1fr]">
        <section className="rounded-xl border border-white/[0.07] bg-[#0D1521] p-5 sm:p-6">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h3 className="text-sm font-semibold text-white">
                Platform activity
              </h3>
              <p className="mt-1 text-[11px] text-slate-500">
                Illustrative platform activity · Demo data
              </p>
            </div>

            <span className="rounded-md border border-white/[0.08] px-2.5 py-1.5 text-[10px] text-slate-400">
              Last 7 days
            </span>
          </div>

          <div className="mt-8 flex h-48 items-end justify-between gap-2 sm:gap-4">
            {[38, 55, 45, 72, 60, 85, 68].map((height, index) => (
              <div
                key={index}
                className="flex h-full flex-1 flex-col items-center justify-end gap-3"
              >
                <div className="flex h-full w-full items-end justify-center">
                  <div
                    style={{ height: `${height}%` }}
                    className="w-full max-w-12 rounded-t-md bg-gradient-to-t from-blue-700/70 to-blue-400 transition hover:from-blue-500 hover:to-cyan-300"
                  />
                </div>

                <span className="text-[10px] text-slate-600">
                  {["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"][index]}
                </span>
              </div>
            ))}
          </div>

          <p className="mt-5 text-[10px] text-slate-600">
            Sample visualization. Live analytics will be connected to the backend.
          </p>
        </section>

        <section className="rounded-xl border border-white/[0.07] bg-[#0D1521] p-5 sm:p-6">
          <div className="flex items-center justify-between">
            <div>
              <h3 className="text-sm font-semibold text-white">
                System status
              </h3>
              <p className="mt-1 text-[11px] text-slate-500">
                Demo environment status
              </p>
            </div>

            <span className="flex items-center gap-1.5 rounded-full bg-emerald-500/10 px-2.5 py-1 text-[10px] font-semibold text-emerald-400">
              <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-emerald-400" />
              Operational
            </span>
          </div>

          <div className="mt-6 space-y-5">
            {[
              {
                name: "Application interface",
                value: "Available",
                width: "100%",
              },
              {
                name: "Authentication module",
                value: "Configured",
                width: "90%",
              },
              {
                name: "Video intelligence",
                value: "Prototype",
                width: "65%",
              },
              {
                name: "Database connection",
                value: "Not connected",
                width: "15%",
              },
            ].map((service) => (
              <div key={service.name}>
                <div className="mb-2 flex items-center justify-between gap-2">
                  <span className="text-xs text-slate-300">
                    {service.name}
                  </span>
                  <span className="text-[10px] text-slate-500">
                    {service.value}
                  </span>
                </div>

                <div className="h-1.5 overflow-hidden rounded-full bg-white/[0.06]">
                  <div
                    style={{ width: service.width }}
                    className="h-full rounded-full bg-blue-500"
                  />
                </div>
              </div>
            ))}
          </div>

          <button
            onClick={() => setActivePage("System Health")}
            className="mt-6 flex items-center gap-2 text-xs font-semibold text-blue-400 hover:text-blue-300"
          >
            View system health <ChevronRight size={14} />
          </button>
        </section>
      </div>

      <div className="mt-6 grid gap-5 xl:grid-cols-[1.2fr_1fr]">
        <section className="rounded-xl border border-white/[0.07] bg-[#0D1521] p-5 sm:p-6">
          <div className="flex items-center justify-between">
            <div>
              <h3 className="text-sm font-semibold text-white">
                Organizations
              </h3>
              <p className="mt-1 text-[11px] text-slate-500">
                Recently registered workspaces
              </p>
            </div>

            <button
              onClick={() => setActivePage("Organizations")}
              className="text-[11px] font-semibold text-blue-400 hover:text-blue-300"
            >
              View all
            </button>
          </div>

          <div className="mt-5 space-y-4">
            {organizations.slice(0, 4).map((org) => (
              <div key={org.id} className="flex items-center gap-3">
                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-white/[0.07] bg-white/[0.03] text-blue-400">
                  <Building2 size={18} />
                </div>

                <div className="min-w-0 flex-1">
                  <p className="truncate text-xs font-semibold text-slate-200">
                    {org.name}
                  </p>
                  <p className="mt-1 truncate text-[10px] text-slate-500">
                    {org.adminEmail}
                  </p>
                </div>

                <StatusBadge status={org.status} />
              </div>
            ))}

            {organizations.length === 0 && (
              <p className="py-6 text-center text-xs text-slate-500">
                No organizations registered.
              </p>
            )}
          </div>
        </section>

        <section className="rounded-xl border border-white/[0.07] bg-[#0D1521] p-5 sm:p-6">
          <div>
            <h3 className="text-sm font-semibold text-white">
              Recent activity
            </h3>
            <p className="mt-1 text-[11px] text-slate-500">
              Latest recorded events
            </p>
          </div>

          <div className="mt-5 space-y-5">
            {auditLogs.slice(0, 4).map((item) => (
              <div key={item.id} className="flex gap-3">
                <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-blue-500/10 text-blue-400">
                  <Activity size={15} />
                </div>

                <div className="min-w-0">
                  <p className="text-xs font-medium text-slate-200">
                    {item.title}
                  </p>
                  <p className="mt-1 text-[10px] leading-5 text-slate-500">
                    {item.description}
                  </p>
                  <p className="mt-1 text-[9px] text-slate-600">
                    {item.time}
                  </p>
                </div>
              </div>
            ))}

            {auditLogs.length === 0 && (
              <p className="py-5 text-xs text-slate-500">
                No new activity recorded yet. Actions will appear here.
              </p>
            )}
          </div>

          <button
            onClick={() => setActivePage("Audit Logs")}
            className="mt-5 text-[11px] font-semibold text-blue-400 hover:text-blue-300"
          >
            View all activity
          </button>
        </section>
      </div>
    </>
  );

  // ------------------------------------------------------
  // ORGANIZATIONS
  // ------------------------------------------------------

  const renderOrganizations = () => (
    <>
      <SectionHeading
        eyebrow="Platform management"
        title="Organizations"
        description="Create, approve, suspend and manage organizations registered on NEXUS Vision."
        action={
          <button
            onClick={() => setCreateModalOpen(true)}
            className="flex items-center gap-2 rounded-lg bg-blue-600 px-4 py-2.5 text-xs font-semibold text-white hover:bg-blue-500"
          >
            <Plus size={15} /> Create organization
          </button>
        }
      />

      <div className="mb-5 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <div className="rounded-xl border border-white/[0.07] bg-[#0D1521] p-4">
          <p className="text-[11px] text-slate-500">All organizations</p>
          <p className="mt-2 text-2xl font-bold">{organizations.length}</p>
        </div>

        <div className="rounded-xl border border-emerald-500/15 bg-[#0D1521] p-4">
          <p className="text-[11px] text-slate-500">Active</p>
          <p className="mt-2 text-2xl font-bold text-emerald-400">
            {activeOrganizations}
          </p>
        </div>

        <div className="rounded-xl border border-amber-500/15 bg-[#0D1521] p-4">
          <p className="text-[11px] text-slate-500">Pending approval</p>
          <p className="mt-2 text-2xl font-bold text-amber-400">
            {pendingOrganizations}
          </p>
        </div>

        <div className="rounded-xl border border-red-500/15 bg-[#0D1521] p-4">
          <p className="text-[11px] text-slate-500">Suspended</p>
          <p className="mt-2 text-2xl font-bold text-red-400">
            {suspendedOrganizations}
          </p>
        </div>
      </div>

      <section className="overflow-hidden rounded-xl border border-white/[0.07] bg-[#0D1521]">
        <div className="flex flex-col gap-3 border-b border-white/[0.07] p-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="relative w-full sm:max-w-xs">
            <Search
              size={15}
              className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-500"
            />
            <input
              value={searchQuery}
              onChange={(event) => setSearchQuery(event.target.value)}
              placeholder="Search organizations..."
              className="h-10 w-full rounded-lg border border-white/[0.08] bg-[#080D16] pl-9 pr-3 text-xs text-white outline-none placeholder:text-slate-600 focus:border-blue-500/50"
            />
          </div>

          <div className="flex items-center gap-2">
            <Filter size={14} className="text-slate-500" />
            <select
              value={statusFilter}
              onChange={(event) => setStatusFilter(event.target.value)}
              className="h-10 rounded-lg border border-white/[0.08] bg-[#080D16] px-3 text-xs text-slate-300 outline-none"
            >
              <option>All</option>
              <option>Active</option>
              <option>Pending</option>
              <option>Suspended</option>
            </select>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full min-w-[760px] text-left">
            <thead className="bg-white/[0.02] text-[10px] uppercase tracking-wider text-slate-500">
              <tr>
                <th className="px-5 py-4 font-semibold">Organization</th>
                <th className="px-5 py-4 font-semibold">Administrator</th>
                <th className="px-5 py-4 font-semibold">Plan</th>
                <th className="px-5 py-4 font-semibold">Users</th>
                <th className="px-5 py-4 font-semibold">Status</th>
                <th className="px-5 py-4 text-right font-semibold">Action</th>
              </tr>
            </thead>

            <tbody>
              {filteredOrganizations.map((org) => (
                <tr
                  key={org.id}
                  className="border-t border-white/[0.05] transition hover:bg-white/[0.02]"
                >
                  <td className="px-5 py-4">
                    <div className="flex items-center gap-3">
                      <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-blue-500/10 text-blue-400">
                        <Building2 size={17} />
                      </div>

                      <div>
                        <p className="text-xs font-semibold text-white">
                          {org.name}
                        </p>
                        <p className="mt-1 text-[10px] text-slate-600">
                          {org.id}
                        </p>
                      </div>
                    </div>
                  </td>

                  <td className="px-5 py-4 text-xs text-slate-400">
                    {org.adminEmail}
                  </td>

                  <td className="px-5 py-4 text-xs text-slate-300">
                    {org.plan}
                  </td>

                  <td className="px-5 py-4 text-xs text-slate-300">
                    {org.users}
                  </td>

                  <td className="px-5 py-4">
                    <StatusBadge status={org.status} />
                  </td>

                  <td className="px-5 py-4 text-right">
                    <button
                      onClick={() => setSelectedOrganization(org)}
                      className="rounded-lg border border-white/[0.08] p-2 text-slate-400 transition hover:border-blue-500/30 hover:text-blue-400"
                      title="Manage organization"
                    >
                      <Eye size={15} />
                    </button>
                  </td>
                </tr>
              ))}

              {filteredOrganizations.length === 0 && (
                <tr>
                  <td
                    colSpan={6}
                    className="px-5 py-12 text-center text-xs text-slate-500"
                  >
                    No organizations match your search.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>

        <div className="border-t border-white/[0.06] px-5 py-3 text-[10px] text-slate-500">
          Showing {filteredOrganizations.length} of {organizations.length} organizations
        </div>
      </section>
    </>
  );

  // ------------------------------------------------------
  // ADMINISTRATORS
  // ------------------------------------------------------

  const renderAdministrators = () => {
    const activeAdminCount = administrators.filter(
      (administrator) => administrator.status === "Active"
    ).length;
    const pendingAdminCount = administrators.filter(
      (administrator) => administrator.status === "Pending"
    ).length;
    const suspendedAdminCount = administrators.filter(
      (administrator) => administrator.status === "Suspended"
    ).length;

    return (
      <>
        <SectionHeading
          eyebrow="Access management"
          title="Administrators"
          description="Create, edit and manage administrator contact records across organizations."
          action={
            <button
              onClick={() => openAdminModal(undefined, true)}
              className="flex items-center gap-2 rounded-lg bg-blue-600 px-4 py-2.5 text-xs font-semibold text-white transition hover:bg-blue-500"
            >
              <Mail size={14} /> Invite administrator
            </button>
          }
        />

        <div className="mb-5 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          <StatCard
            label="Administrator records"
            value={administrators.length}
            change="Demo records"
            icon={Users}
          />
          <StatCard
            label="Active administrators"
            value={activeAdminCount}
            change="Active"
            icon={ShieldCheck}
            color="green"
          />
          <StatCard
            label="Pending administrators"
            value={pendingAdminCount}
            change="Review"
            icon={Clock3}
            color="amber"
          />
          <StatCard
            label="Suspended administrators"
            value={suspendedAdminCount}
            change="Restricted"
            icon={Lock}
            color="purple"
          />
        </div>

        <section className="overflow-hidden rounded-xl border border-white/[0.07] bg-[#0D1521]">
          <div className="flex flex-col gap-4 border-b border-white/[0.07] p-5">
            <div>
              <h3 className="text-sm font-semibold">Administrator directory</h3>
              <p className="mt-1 text-[11px] text-slate-500">
                Search records, filter by status or organization, and manage contact details.
              </p>
            </div>

            <div className="grid gap-2 md:grid-cols-[minmax(220px,1fr)_180px_220px]">
              <div className="relative">
                <Search
                  size={15}
                  className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-500"
                />
                <input
                  value={adminSearch}
                  onChange={(event) => setAdminSearch(event.target.value)}
                  placeholder="Search name, email, ID..."
                  className="h-10 w-full rounded-lg border border-white/[0.08] bg-[#080D16] pl-9 pr-3 text-xs text-white outline-none placeholder:text-slate-600 focus:border-blue-500/50"
                />
              </div>

              <select
                value={adminStatusFilter}
                onChange={(event) => setAdminStatusFilter(event.target.value)}
                className="h-10 rounded-lg border border-white/[0.08] bg-[#080D16] px-3 text-xs text-slate-300 outline-none"
              >
                <option value="All">All statuses</option>
                <option value="Active">Active</option>
                <option value="Pending">Pending</option>
                <option value="Suspended">Suspended</option>
              </select>

              <select
                value={adminOrganizationFilter}
                onChange={(event) => setAdminOrganizationFilter(event.target.value)}
                className="h-10 rounded-lg border border-white/[0.08] bg-[#080D16] px-3 text-xs text-slate-300 outline-none"
              >
                <option value="All">All organizations</option>
                <option value="">Unassigned</option>
                {organizations.map((organization) => (
                  <option key={organization.id} value={organization.id}>
                    {organization.name}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full min-w-[900px] text-left">
              <thead className="bg-white/[0.02] text-[10px] uppercase tracking-wider text-slate-500">
                <tr>
                  <th className="px-5 py-4">Administrator</th>
                  <th className="px-5 py-4">Organization</th>
                  <th className="px-5 py-4">Role</th>
                  <th className="px-5 py-4">Status</th>
                  <th className="px-5 py-4">Created</th>
                  <th className="px-5 py-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody>
                {filteredAdministrators.map((administrator) => {
                  const organization = organizations.find(
                    (org) => org.id === administrator.organizationId
                  );
                  return (
                    <tr
                      key={administrator.id}
                      className="border-t border-white/[0.05] transition hover:bg-white/[0.02]"
                    >
                      <td className="px-5 py-4">
                        <div className="flex items-center gap-3">
                          <div className="flex h-9 w-9 items-center justify-center rounded-full bg-violet-500/10 text-xs font-bold text-violet-300">
                            {administrator.name.slice(0, 1).toUpperCase()}
                          </div>
                          <div>
                            <p className="text-xs font-medium text-white">
                              {administrator.name}
                            </p>
                            <p className="mt-1 text-[10px] text-slate-500">
                              {administrator.email}
                            </p>
                            <p className="mt-1 text-[9px] text-slate-600">
                              {administrator.id}
                            </p>
                          </div>
                        </div>
                      </td>
                      <td className="px-5 py-4 text-xs text-slate-400">
                        {organization?.name || (
                          <span className="text-slate-600">Unassigned</span>
                        )}
                      </td>
                      <td className="px-5 py-4 text-xs text-slate-300">
                        {administrator.role}
                      </td>
                      <td className="px-5 py-4">
                        <StatusBadge status={administrator.status} />
                      </td>
                      <td className="px-5 py-4 text-xs text-slate-500">
                        {administrator.createdAt}
                      </td>
                      <td className="px-5 py-4">
                        <div className="flex justify-end gap-1.5">
                          <button
                            onClick={() => setSelectedAdmin(administrator)}
                            title="View details"
                            className="rounded-lg border border-white/[0.08] p-2 text-slate-400 hover:border-blue-500/30 hover:text-blue-400"
                          >
                            <Eye size={14} />
                          </button>
                          <button
                            onClick={() => openAdminModal(administrator)}
                            title="Edit administrator"
                            className="rounded-lg border border-white/[0.08] p-2 text-slate-400 hover:border-blue-500/30 hover:text-blue-400"
                          >
                            <Settings size={14} />
                          </button>
                          <button
                            onClick={() =>
                              updateAdministratorStatus(
                                administrator,
                                administrator.status === "Active" ? "Suspended" : "Active"
                              )
                            }
                            title={administrator.status === "Active" ? "Suspend" : "Activate"}
                            className="rounded-lg border border-white/[0.08] p-2 text-slate-400 hover:border-amber-500/30 hover:text-amber-400"
                          >
                            <Shield size={14} />
                          </button>
                          <button
                            onClick={() => deleteAdministrator(administrator)}
                            title="Delete contact record"
                            className="rounded-lg border border-red-500/15 p-2 text-red-400/80 hover:bg-red-500/10 hover:text-red-300"
                          >
                            <Trash2 size={14} />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
                {filteredAdministrators.length === 0 && (
                  <tr>
                    <td colSpan={6} className="px-5 py-12 text-center text-xs text-slate-500">
                      No administrator records match these filters.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
          <div className="border-t border-white/[0.06] px-5 py-3 text-[10px] text-slate-600">
            Showing {filteredAdministrators.length} of {administrators.length} administrator records
          </div>
        </section>

        <div className="mt-5 rounded-xl border border-blue-500/15 bg-blue-500/[0.04] p-4">
          <div className="flex gap-3">
            <ShieldCheck size={18} className="shrink-0 text-blue-400" />
            <div>
              <p className="text-xs font-semibold text-blue-300">
                Demo administrator directory
              </p>
              <p className="mt-1 text-[11px] leading-5 text-slate-400">
                Changes are saved in this browser's local storage. These records do not create login credentials, send invitations, grant real permissions or provision backend accounts. Those capabilities require backend authentication APIs.
              </p>
            </div>
          </div>
        </div>
      </>
    );
  };

  const parseAnalyticsDate = (value: string): Date | null => {
  const parsed = new Date(value);

  if (Number.isNaN(parsed.getTime())) return null;

  return parsed;
};

const getAnalyticsStartDate = (
  range: "7" | "30" | "90" | "all"
): Date | null => {
  if (range === "all") return null;

  const start = new Date();
  start.setHours(0, 0, 0, 0);
  start.setDate(start.getDate() - (Number(range) - 1));

  return start;
};

const exportAnalyticsCSV = (
  rows: Organization[],
  range: string,
  selectedOrganization: string
) => {
  const headers = [
    "Organization ID",
    "Organization",
    "Administrator Email",
    "Status",
    "Plan",
    "Users",
    "Cameras",
    "Created At",
  ];

  const csvRows = rows.map((org) => [
    org.id,
    org.name,
    org.adminEmail,
    org.status,
    org.plan,
    org.users,
    org.cameras,
    org.createdAt,
  ]);

  const escapeCSV = (value: string | number) =>
    `"${String(value).replace(/"/g, '""')}"`;

  const csv = [
    headers.map(escapeCSV).join(","),
    ...csvRows.map((row) => row.map(escapeCSV).join(",")),
  ].join("\n");

  const blob = new Blob([csv], {
    type: "text/csv;charset=utf-8;",
  });

  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");

  link.href = url;
  link.download = `nexus-analytics-${range}-${selectedOrganization
    .replace(/[^a-z0-9]/gi, "-")
    .toLowerCase()}.csv`;

  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);

  URL.revokeObjectURL(url);
}; 


  // ------------------------------------------------------
  // ANALYTICS
  // ------------------------------------------------------

  const renderAnalytics = () => {
  const today = new Date();
  today.setHours(23, 59, 59, 999);

  const startDate = getAnalyticsStartDate(analyticsDateRange);

  // Apply the organization filter first.
  const organizationScoped = organizations.filter(
    (org) =>
      analyticsOrganization === "All" ||
      org.id === analyticsOrganization
  );

  // Apply the date filter to organization registration dates.
  const analyticsOrganizations = organizationScoped.filter((org) => {
    if (!startDate) return true;

    const createdDate = parseAnalyticsDate(org.createdAt);

    return (
      createdDate !== null &&
      createdDate >= startDate &&
      createdDate <= today
    );
  });

  const analyticsTotalOrganizations = analyticsOrganizations.length;

  const analyticsTotalUsers = analyticsOrganizations.reduce(
    (total, org) => total + org.users,
    0
  );

  const analyticsTotalCameras = analyticsOrganizations.reduce(
    (total, org) => total + org.cameras,
    0
  );

  const analyticsActive = analyticsOrganizations.filter(
    (org) => org.status === "Active"
  ).length;

  const analyticsPending = analyticsOrganizations.filter(
    (org) => org.status === "Pending"
  ).length;

  const analyticsSuspended = analyticsOrganizations.filter(
    (org) => org.status === "Suspended"
  ).length;

  const activePercentage = analyticsTotalOrganizations
    ? Math.round(
        (analyticsActive / analyticsTotalOrganizations) * 100
      )
    : 0;

  const plans = ["Enterprise", "Professional", "Starter"];

  const planDistribution = plans.map((planName) => {
    const count = analyticsOrganizations.filter(
      (org) => org.plan === planName
    ).length;

    return {
      name: planName,
      count,
      percentage: analyticsTotalOrganizations
        ? Math.round(
            (count / analyticsTotalOrganizations) * 100
          )
        : 0,
    };
  });

  const statusDistribution = [
    {
      name: "Active",
      count: analyticsActive,
      color: "bg-emerald-500",
      textColor: "text-emerald-400",
    },
    {
      name: "Pending",
      count: analyticsPending,
      color: "bg-amber-500",
      textColor: "text-amber-400",
    },
    {
      name: "Suspended",
      count: analyticsSuspended,
      color: "bg-red-500",
      textColor: "text-red-400",
    },
  ];

  // Generate daily activity points.
  // "All time" displays the most recent 30 days for readability.
  const chartDays =
    analyticsDateRange === "all"
      ? 30
      : Number(analyticsDateRange);

  const activityStart = new Date();
  activityStart.setHours(0, 0, 0, 0);
  activityStart.setDate(activityStart.getDate() - (chartDays - 1));

  const activityData = Array.from(
    { length: chartDays },
    (_, index) => {
      const date = new Date(activityStart);
      date.setDate(activityStart.getDate() + index);

      const nextDate = new Date(date);
      nextDate.setDate(date.getDate() + 1);

      const registrations = organizationScoped.filter((org) => {
        const createdDate = parseAnalyticsDate(org.createdAt);

        return (
          createdDate !== null &&
          createdDate >= date &&
          createdDate < nextDate
        );
      }).length;

      const activities = auditLogs.filter((log) => {
        const logDate = parseAnalyticsDate(log.time);

        if (!logDate) return false;

        return logDate >= date && logDate < nextDate;
      }).length;

      return {
        date,
        label:
          chartDays <= 7
            ? date.toLocaleDateString("en-IN", {
                weekday: "short",
              })
            : date.toLocaleDateString("en-IN", {
                day: "2-digit",
                month: "short",
              }),
        registrations,
        activities,
      };
    }
  );

  const maxActivity = Math.max(
    1,
    ...activityData.map(
      (item) => item.registrations + item.activities
    )
  );

  const totalRegistrations = activityData.reduce(
    (total, item) => total + item.registrations,
    0
  );

  const totalRecordedActivities = activityData.reduce(
    (total, item) => total + item.activities,
    0
  );

  const handleExportAnalytics = () => {
    exportAnalyticsCSV(
      analyticsOrganizations,
      analyticsDateRange,
      analyticsOrganization
    );

    setActionMessage("Filtered analytics CSV exported successfully.");
  };

  return (
    <>
      <SectionHeading
        eyebrow="Insights"
        title="Platform Analytics"
        description="Explore organization growth, subscriptions and infrastructure usage."
        action={
          <button
            onClick={handleExportAnalytics}
            className="flex items-center gap-2 rounded-lg border border-blue-500/25 bg-blue-500/10 px-4 py-2.5 text-xs font-semibold text-blue-300 transition hover:bg-blue-500/20"
          >
            <FileText size={14} />
            Export CSV
          </button>
        }
      />

      {/* FILTERS */}

      <section className="mb-6 rounded-xl border border-white/[0.07] bg-[#0D1521] p-4 sm:p-5">
        <div className="mb-4 flex items-center gap-2">
          <Filter size={15} className="text-blue-400" />
          <h3 className="text-xs font-semibold text-white">
            Analytics filters
          </h3>
          <span className="rounded-full bg-blue-500/10 px-2 py-1 text-[9px] text-blue-300">
            Demo data
          </span>
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label className="mb-2 block text-[10px] font-medium text-slate-500">
              Date range
            </label>

            <select
              value={analyticsDateRange}
              onChange={(event) =>
                setAnalyticsDateRange(
                  event.target.value as "7" | "30" | "90" | "all"
                )
              }
              className="h-11 w-full rounded-lg border border-white/[0.09] bg-[#080D16] px-3 text-xs text-white outline-none focus:border-blue-500/60"
            >
              <option value="7">Last 7 days</option>
              <option value="30">Last 30 days</option>
              <option value="90">Last 90 days</option>
              <option value="all">All time</option>
            </select>
          </div>

          <div>
            <label className="mb-2 block text-[10px] font-medium text-slate-500">
              Organization
            </label>

            <select
              value={analyticsOrganization}
              onChange={(event) =>
                setAnalyticsOrganization(event.target.value)
              }
              className="h-11 w-full rounded-lg border border-white/[0.09] bg-[#080D16] px-3 text-xs text-white outline-none focus:border-blue-500/60"
            >
              <option value="All">All organizations</option>

              {organizations.map((org) => (
                <option key={org.id} value={org.id}>
                  {org.name}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-white/[0.06] pt-4">
          <p className="text-[10px] text-slate-500">
            Showing {analyticsTotalOrganizations} organization(s)
            {analyticsDateRange === "all"
              ? " · All recorded dates"
              : ` · Last ${analyticsDateRange} days`}
          </p>

          <button
            onClick={() => {
              setAnalyticsDateRange("30");
              setAnalyticsOrganization("All");
            }}
            className="text-[10px] font-semibold text-blue-400 hover:text-blue-300"
          >
            Reset filters
          </button>
        </div>
      </section>

      {/* KPI CARDS */}

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard
          label="Organizations"
          value={analyticsTotalOrganizations}
          change="Filtered"
          icon={Building2}
        />

        <StatCard
          label="Registered users"
          value={analyticsTotalUsers}
          change="Filtered"
          icon={Users}
          color="purple"
        />

        <StatCard
          label="Video sources"
          value={analyticsTotalCameras}
          change="Filtered"
          icon={Video}
          color="green"
        />

        <StatCard
          label="Active rate"
          value={`${activePercentage}%`}
          change="Filtered"
          icon={TrendingUp}
          color="amber"
        />
      </div>

      {/* SECONDARY KPI CARDS */}

      <div className="mt-4 grid gap-4 sm:grid-cols-3">
        <div className="rounded-xl border border-emerald-500/15 bg-[#0D1521] p-4">
          <p className="text-[10px] text-slate-500">
            Active organizations
          </p>
          <p className="mt-2 text-2xl font-bold text-emerald-400">
            {analyticsActive}
          </p>
        </div>

        <div className="rounded-xl border border-amber-500/15 bg-[#0D1521] p-4">
          <p className="text-[10px] text-slate-500">
            Pending organizations
          </p>
          <p className="mt-2 text-2xl font-bold text-amber-400">
            {analyticsPending}
          </p>
        </div>

        <div className="rounded-xl border border-red-500/15 bg-[#0D1521] p-4">
          <p className="text-[10px] text-slate-500">
            Suspended organizations
          </p>
          <p className="mt-2 text-2xl font-bold text-red-400">
            {analyticsSuspended}
          </p>
        </div>
      </div>

      {/* CHARTS */}

      <div className="mt-6 grid gap-5 xl:grid-cols-2">
        {/* SUBSCRIPTION DISTRIBUTION */}

        <section className="rounded-xl border border-white/[0.07] bg-[#0D1521] p-5 sm:p-6">
          <div>
            <h3 className="text-sm font-semibold text-white">
              Subscription distribution
            </h3>
            <p className="mt-1 text-[11px] text-slate-500">
              Organizations grouped by subscription plan
            </p>
          </div>

          <div className="mt-7 space-y-6">
            {planDistribution.map((item) => (
              <div key={item.name}>
                <div className="mb-2 flex items-center justify-between gap-3">
                  <span className="text-xs text-slate-300">
                    {item.name}
                  </span>

                  <span className="text-[10px] text-slate-500">
                    {item.count} · {item.percentage}%
                  </span>
                </div>

                <div className="h-2 overflow-hidden rounded-full bg-white/[0.06]">
                  <div
                    style={{ width: `${item.percentage}%` }}
                    className="h-full rounded-full bg-blue-500 transition-all duration-500"
                  />
                </div>
              </div>
            ))}

            {analyticsTotalOrganizations === 0 && (
              <p className="py-8 text-center text-xs text-slate-500">
                No organization data available for this filter.
              </p>
            )}
          </div>
        </section>

        {/* ORGANIZATION STATUS */}

        <section className="rounded-xl border border-white/[0.07] bg-[#0D1521] p-5 sm:p-6">
          <div>
            <h3 className="text-sm font-semibold text-white">
              Organization status
            </h3>
            <p className="mt-1 text-[11px] text-slate-500">
              Approval and account status distribution
            </p>
          </div>

          <div className="mt-7 space-y-6">
            {statusDistribution.map((item) => {
              const percentage = analyticsTotalOrganizations
                ? Math.round(
                    (item.count / analyticsTotalOrganizations) * 100
                  )
                : 0;

              return (
                <div key={item.name}>
                  <div className="mb-2 flex items-center justify-between gap-3">
                    <span className="text-xs text-slate-300">
                      {item.name}
                    </span>

                    <span className={`text-[10px] ${item.textColor}`}>
                      {item.count} · {percentage}%
                    </span>
                  </div>

                  <div className="h-2 overflow-hidden rounded-full bg-white/[0.06]">
                    <div
                      style={{ width: `${percentage}%` }}
                      className={`h-full rounded-full ${item.color} transition-all duration-500`}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      </div>

      {/* ORGANIZATION GROWTH */}

      <section className="mt-6 rounded-xl border border-white/[0.07] bg-[#0D1521] p-5 sm:p-6">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h3 className="text-sm font-semibold text-white">
              Organization registrations
            </h3>
            <p className="mt-1 text-[11px] text-slate-500">
              Daily registrations within the selected date range
            </p>
          </div>

          <span className="rounded-lg border border-white/[0.07] px-3 py-1.5 text-[10px] text-slate-400">
            {totalRegistrations} registrations
          </span>
        </div>

        <div className="mt-7 flex h-48 items-end gap-1 overflow-x-auto pb-1">
          {activityData.map((item, index) => {
            const height = Math.max(
              item.registrations > 0 ? 5 : 1,
              (item.registrations / maxActivity) * 100
            );

            return (
              <div
                key={item.date.toISOString()}
                title={`${item.label}: ${item.registrations} registrations`}
                className="group flex h-full min-w-[10px] flex-1 flex-col items-center justify-end"
              >
                <div className="flex h-full w-full items-end justify-center">
                  <div
                    style={{
                      height: `${height}%`,
                      minHeight:
                        item.registrations > 0 ? "5px" : "2px",
                    }}
                    className="w-full max-w-8 rounded-t-sm bg-gradient-to-t from-blue-700 to-blue-400 transition group-hover:from-cyan-500 group-hover:to-cyan-300"
                  />
                </div>

                {(chartDays <= 7 ||
                  index === 0 ||
                  index === chartDays - 1 ||
                  index % Math.ceil(chartDays / 7) === 0) && (
                  <span className="mt-3 whitespace-nowrap text-[9px] text-slate-600">
                    {item.label}
                  </span>
                )}
              </div>
            );
          })}
        </div>

        <p className="mt-4 text-[10px] text-slate-600">
          Registration counts are derived from organization creation dates.
          Existing demo records outside the selected period are excluded.
        </p>
      </section>

      {/* ACTIVITY ANALYTICS */}

      <section className="mt-6 rounded-xl border border-white/[0.07] bg-[#0D1521] p-5 sm:p-6">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h3 className="text-sm font-semibold text-white">
              Platform activity
            </h3>
            <p className="mt-1 text-[11px] text-slate-500">
              Registrations and recorded administrative events
            </p>
          </div>

          <span className="rounded-lg border border-white/[0.07] px-3 py-1.5 text-[10px] text-slate-400">
            {totalRecordedActivities} recorded events
          </span>
        </div>

        <div className="mt-6 grid gap-4 sm:grid-cols-2">
          <div className="rounded-lg border border-blue-500/15 bg-blue-500/[0.04] p-4">
            <p className="text-[10px] text-slate-500">
              Organization registrations
            </p>
            <p className="mt-2 text-2xl font-bold text-blue-400">
              {totalRegistrations}
            </p>
          </div>

          <div className="rounded-lg border border-violet-500/15 bg-violet-500/[0.04] p-4">
            <p className="text-[10px] text-slate-500">
              Administrative events
            </p>
            <p className="mt-2 text-2xl font-bold text-violet-400">
              {totalRecordedActivities}
            </p>
          </div>
        </div>

        <div className="mt-6 space-y-3">
          {activityData
            .filter(
              (item) =>
                item.registrations > 0 || item.activities > 0
            )
            .slice(-8)
            .reverse()
            .map((item) => (
              <div
                key={item.date.toISOString()}
                className="flex items-center justify-between gap-3 border-b border-white/[0.05] pb-3 last:border-0"
              >
                <div>
                  <p className="text-xs font-medium text-slate-300">
                    {item.date.toLocaleDateString("en-IN", {
                      day: "2-digit",
                      month: "short",
                      year: "numeric",
                    })}
                  </p>
                  <p className="mt-1 text-[10px] text-slate-600">
                    Recorded platform activity
                  </p>
                </div>

                <div className="flex items-center gap-4 text-right">
                  <div>
                    <p className="text-xs font-semibold text-blue-400">
                      {item.registrations}
                    </p>
                    <p className="text-[9px] text-slate-600">
                      Registrations
                    </p>
                  </div>

                  <div>
                    <p className="text-xs font-semibold text-violet-400">
                      {item.activities}
                    </p>
                    <p className="text-[9px] text-slate-600">
                      Events
                    </p>
                  </div>
                </div>
              </div>
            ))}

          {totalRegistrations === 0 &&
            totalRecordedActivities === 0 && (
              <p className="py-8 text-center text-xs text-slate-500">
                No activity recorded in this date range.
              </p>
            )}
        </div>
      </section>

      {/* DATA SOURCE NOTE */}

      <div className="mt-6 rounded-xl border border-blue-500/15 bg-blue-500/[0.04] p-4">
        <div className="flex gap-3">
          <TrendingUp size={18} className="shrink-0 text-blue-400" />

          <div>
            <p className="text-xs font-semibold text-blue-300">
              Analytics data source
            </p>

            <p className="mt-1 text-[11px] leading-5 text-slate-400">
              Metrics are calculated from locally stored organization
              records and locally stored audit events. Date filters use
              organization registration dates. The activity timeline
              uses recorded frontend audit entries. These are prototype
              analytics, not live platform telemetry. Real usage trends,
              camera uptime, video events and server metrics will require
              backend API integration.
            </p>
          </div>
        </div>
      </div>
    </>
  );
};

  // ------------------------------------------------------
  // PLATFORM INTEGRATIONS
  // ------------------------------------------------------

  const openIntegrationEditor = (integration: PlatformIntegration) => {
    setIntegrationModal(integration);
    setIntegrationEndpoint(integration.endpoint);
    setIntegrationApiKey("");
    setIntegrationError("");
    setIntegrationShowKey(false);
  };

  const saveIntegration = () => {
    if (!integrationModal) return;
    const endpoint = integrationEndpoint.trim();
    if (!endpoint) {
      setIntegrationError("Enter the service endpoint or provider URL.");
      return;
    }
    try {
      const parsed = new URL(endpoint);
      if (parsed.protocol !== "https:" && parsed.protocol !== "http:") throw new Error("Invalid protocol");
    } catch {
      setIntegrationError("Enter a valid URL beginning with https:// or http://.");
      return;
    }
    if (integrationModal.id !== "webhooks" && !integrationApiKey.trim() && !integrationModal.keyHint) {
      setIntegrationError("Enter an API key or access token to configure this integration.");
      return;
    }
    const keyHint = integrationApiKey.trim()
      ? `••••••${integrationApiKey.trim().slice(-4)}`
      : integrationModal.keyHint;
    setIntegrations((previous) => previous.map((item) => item.id === integrationModal.id
      ? { ...item, endpoint, keyHint, status: "Configured", enabled: true, lastChecked: "Not tested" }
      : item));
    addAuditLog("Integration configuration saved", `${integrationModal.name} configuration was updated locally. Secret values are not stored in browser storage.`, "System");
    setActionMessage(`${integrationModal.name} configuration saved locally.`);
    setIntegrationModal(null);
  };

  const validateIntegration = (integration: PlatformIntegration) => {
    const validUrl = (() => { try { const url = new URL(integration.endpoint); return url.protocol === "https:" || url.protocol === "http:"; } catch { return false; } })();
    const configured = validUrl && (integration.id === "webhooks" || Boolean(integration.keyHint));
    const checkedAt = new Date().toLocaleString("en-IN");
    setIntegrations((previous) => previous.map((item) => item.id === integration.id
      ? { ...item, status: configured ? "Configured" : "Needs attention", enabled: configured && item.enabled, lastChecked: checkedAt }
      : item));
    addAuditLog("Integration validation run", `${integration.name}: ${configured ? "local configuration checks passed" : "configuration needs attention"}. No remote connection was attempted.`, "System");
    setActionMessage(configured
      ? `${integration.name}: local configuration checks passed. Remote connectivity has not been tested.`
      : `${integration.name}: configuration is incomplete. Review its endpoint and credentials.`);
  };

  const toggleIntegration = (integration: PlatformIntegration) => {
    if (integration.status !== "Configured") {
      setActionMessage(`Configure ${integration.name} before enabling it.`);
      return;
    }
    setIntegrations((previous) => previous.map((item) => item.id === integration.id ? { ...item, enabled: !item.enabled } : item));
    addAuditLog("Integration status changed", `${integration.name} was ${integration.enabled ? "disabled" : "enabled"} in local platform settings.`, "System");
    setActionMessage(`${integration.name} ${integration.enabled ? "disabled" : "enabled"}.`);
  };

  const renderIntegrations = () => {
    const configuredCount = integrations.filter((item) => item.status === "Configured").length;
    const enabledCount = integrations.filter((item) => item.enabled).length;
    return (
      <>
        <SectionHeading eyebrow="Platform services" title="Platform Integrations" description="Configure the external services that power notifications, storage, AI inference and video operations." />
        <div className="mb-6 grid gap-4 sm:grid-cols-3">
          <StatCard label="Available integrations" value={integrations.length} change="Service connectors" icon={Globe2} />
          <StatCard label="Configured" value={configuredCount} change="Saved locally" icon={Check} color="green" />
          <StatCard label="Enabled" value={enabledCount} change="Frontend state" icon={Activity} color="purple" />
        </div>
        <div className="mb-5 rounded-xl border border-blue-500/15 bg-blue-500/[0.04] p-4">
          <div className="flex gap-3"><AlertTriangle size={18} className="mt-0.5 shrink-0 text-blue-400" /><div><p className="text-xs font-semibold text-blue-300">Frontend configuration workspace</p><p className="mt-1 text-[11px] leading-5 text-slate-400">You can save endpoints, credential hints, enable or disable connectors, and run local configuration validation. Secret values are never persisted in localStorage. Real connection tests, secret vault storage and service activation require backend APIs.</p></div></div>
        </div>
        <div className="grid gap-4 xl:grid-cols-2">
          {integrations.map((integration) => {
            const Icon = integration.id === "email" ? Mail : integration.id === "storage" ? Server : integration.id === "ai" ? Activity : integration.id === "video" ? Video : Globe2;
            const statusClass = integration.status === "Configured" ? "bg-emerald-500/10 text-emerald-400" : integration.status === "Needs attention" ? "bg-amber-500/10 text-amber-400" : "bg-slate-500/10 text-slate-400";
            return <article key={integration.id} className="rounded-xl border border-white/[0.07] bg-[#0D1521] p-5">
              <div className="flex items-start justify-between gap-3"><div className="flex items-start gap-3"><div className="flex h-10 w-10 items-center justify-center rounded-xl bg-blue-500/10 text-blue-400"><Icon size={19} /></div><div><p className="text-sm font-semibold text-slate-100">{integration.name}</p><p className="mt-1 text-[10px] text-slate-500">{integration.category}</p></div></div><span className={`shrink-0 rounded-full px-2.5 py-1 text-[9px] font-semibold ${statusClass}`}>{integration.status}</span></div>
              <p className="mt-4 min-h-[40px] text-[11px] leading-5 text-slate-400">{integration.description}</p>
              <div className="mt-4 space-y-2 rounded-lg border border-white/[0.05] bg-black/10 p-3"><div className="flex items-center justify-between gap-3"><span className="text-[10px] text-slate-500">Endpoint</span><span className="max-w-[70%] truncate text-[10px] text-slate-300">{integration.endpoint || "Not configured"}</span></div><div className="flex items-center justify-between gap-3"><span className="text-[10px] text-slate-500">Credential</span><span className="text-[10px] text-slate-300">{integration.keyHint || "Not added"}</span></div><div className="flex items-center justify-between gap-3"><span className="text-[10px] text-slate-500">Last validation</span><span className="text-[10px] text-slate-400">{integration.lastChecked}</span></div></div>
              <div className="mt-4 flex flex-wrap items-center justify-between gap-3"><button onClick={() => toggleIntegration(integration)} className={`rounded-lg border px-3 py-2 text-[10px] font-semibold transition ${integration.enabled ? "border-emerald-500/20 bg-emerald-500/10 text-emerald-300" : "border-white/[0.09] text-slate-400 hover:bg-white/[0.05]"}`}>{integration.enabled ? "Enabled" : "Disabled"}</button><div className="flex flex-wrap gap-2"><button onClick={() => validateIntegration(integration)} className="rounded-lg border border-white/[0.09] px-3 py-2 text-[10px] font-semibold text-slate-300 hover:bg-white/[0.05]">Validate setup</button><button onClick={() => openIntegrationEditor(integration)} className="rounded-lg bg-blue-600 px-3 py-2 text-[10px] font-semibold text-white hover:bg-blue-500">Configure</button></div></div>
            </article>;
          })}
        </div>
      </>
    );
  };

  // ------------------------------------------------------
  // SYSTEM HEALTH
  // ------------------------------------------------------

  const renderSystemHealth = () => {
    const healthyCount = healthResults.filter((result) => result.status === "Healthy").length;
    const warningCount = healthResults.filter((result) => result.status === "Warning").length;
    const failedCount = healthResults.filter((result) => result.status === "Failed").length;
    const serviceIntegrations = [
      { name: "AI inference", integrationId: "ai", icon: Activity },
      { name: "Video stream gateway", integrationId: "video", icon: Video },
      { name: "Object storage", integrationId: "storage", icon: Server },
      { name: "Email & notifications", integrationId: "email", icon: Bell },
      { name: "Outbound webhooks", integrationId: "webhooks", icon: Globe2 },
    ];
    const services = [
      {
        name: "Web application",
        detail: "Frontend interface is currently rendered.",
        status: "Available",
        icon: Globe2,
      },
      {
        name: "Authentication",
        detail: user ? "Local administrator session detected." : "No local session detected.",
        status: user ? "Configured" : "Warning",
        icon: ShieldCheck,
      },
      {
        name: "Video intelligence",
        detail: "Frontend module; model and streaming services are not probed.",
        status: "Prototype",
        icon: Video,
      },
      {
        name: "Database",
        detail: "Persistent backend storage is not connected.",
        status: "Not connected",
        icon: Server,
      },
      {
        name: "Audio intelligence",
        detail: "Frontend module; backend inference is not probed.",
        status: "Prototype",
        icon: Activity,
      },
      {
        name: "Notification service",
        detail: "Backend notification integration is not connected.",
        status: "Not connected",
        icon: Bell,
      },
    ];

    return (
      <>
        <SectionHeading
          eyebrow="Infrastructure"
          title="System Health"
          description="Monitor the availability of the NEXUS Vision platform modules."
          action={
            <button
              onClick={runHealthCheck}
              disabled={healthChecking}
              className="flex items-center gap-2 rounded-lg bg-blue-600 px-4 py-2.5 text-xs font-semibold text-white transition hover:bg-blue-500 disabled:opacity-50"
            >
              <RefreshCw
                size={14}
                className={healthChecking ? "animate-spin" : ""}
              />
              {healthChecking ? "Checking..." : "Run health check"}
            </button>
          }
        />

        <div className="mb-6 rounded-xl border border-emerald-500/20 bg-emerald-500/[0.05] p-5">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div className="flex items-center gap-3">
              <div className="flex h-10 w-10 items-center justify-center rounded-full bg-emerald-500/10 text-emerald-400">
                <Activity size={20} />
              </div>

              <div>
                <p className="text-sm font-semibold text-emerald-300">
                  Frontend environment available
                </p>
                <p className="mt-1 text-[11px] text-slate-500">
                  Prototype status, not a live server health check.
                </p>
              </div>
            </div>

            <span className="rounded-full bg-emerald-500/10 px-3 py-1.5 text-[10px] font-semibold text-emerald-400">
              Demo environment
            </span>
          </div>
        </div>

        <div className="mb-6 grid gap-4 sm:grid-cols-2 xl:grid-cols-5">
          <StatCard label="Diagnostic runs" value={healthCheckCount} change="This session" icon={Activity} />
          <StatCard label="Healthy checks" value={healthyCount} change="Latest run" icon={Check} color="green" />
          <StatCard label="Warnings" value={warningCount} change="Latest run" icon={AlertTriangle} color="purple" />
          <StatCard label="Failed checks" value={failedCount} change="Latest run" icon={X} color="red" />
          <div className="rounded-xl border border-white/[0.07] bg-[#0D1521] p-4">
            <p className="text-[10px] text-slate-500">Last diagnostic run</p>
            <p className="mt-2 text-sm font-semibold text-white">{lastHealthCheck ? lastHealthCheck.toLocaleString("en-IN") : "Not performed"}</p>
          </div>
        </div>

        <section className="mb-6 rounded-xl border border-white/[0.07] bg-[#0D1521] p-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h3 className="text-sm font-semibold text-white">Connected service overview</h3>
              <p className="mt-1 text-[10px] text-slate-500">Configuration state from Platform Integrations. This does not represent a live remote ping.</p>
            </div>
            <button onClick={() => setActivePage("Platform Integrations")} className="text-[10px] font-semibold text-blue-400 hover:text-blue-300">Manage integrations <ChevronRight size={12} className="inline" /></button>
          </div>
          <div className="mt-4 grid gap-3 sm:grid-cols-2 xl:grid-cols-5">
            {serviceIntegrations.map((service) => {
              const integration = integrations.find((item) => item.id === service.integrationId);
              const Icon = service.icon;
              const configured = integration?.status === "Configured";
              const enabled = Boolean(integration?.enabled);
              return (
                <div key={service.integrationId} className="rounded-lg border border-white/[0.06] bg-black/10 p-3">
                  <div className="flex items-center justify-between gap-2">
                    <Icon size={15} className="text-blue-400" />
                    <span className={`rounded-full px-2 py-1 text-[9px] font-semibold ${enabled ? "bg-emerald-500/10 text-emerald-400" : configured ? "bg-amber-500/10 text-amber-300" : "bg-slate-500/10 text-slate-400"}`}>{enabled ? "Enabled" : configured ? "Disabled" : "Not configured"}</span>
                  </div>
                  <p className="mt-3 text-[11px] font-semibold text-slate-200">{service.name}</p>
                  <p className="mt-1 text-[9px] text-slate-500">{integration?.lastChecked && integration.lastChecked !== "Never" ? `Last setup check: ${integration.lastChecked}` : "No setup check recorded"}</p>
                </div>
              );
            })}
          </div>
        </section>

        <div className="grid gap-4 sm:grid-cols-2">
          {services.map((service) => {
            const Icon = service.icon;

            const ready =
              service.status === "Available" ||
              service.status === "Configured";
            const warning = service.status === "Warning";

            return (
              <div
                key={service.name}
                className="rounded-xl border border-white/[0.07] bg-[#0D1521] p-5"
              >
                <div className="flex items-start justify-between">
                  <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-blue-500/10 text-blue-400">
                    <Icon size={18} />
                  </div>

                  <span
                    className={`rounded-full px-2.5 py-1 text-[10px] font-semibold ${
                      ready
                        ? "bg-emerald-500/10 text-emerald-400"
                        : warning
                          ? "bg-red-500/10 text-red-400"
                          : "bg-amber-500/10 text-amber-400"
                    }`}
                  >
                    {service.status}
                  </span>
                </div>

                <h3 className="mt-5 text-sm font-semibold">
                  {service.name}
                </h3>
                <p className="mt-1 text-[11px] text-slate-500">
                  {service.detail}
                </p>
              </div>
            );
          })}
        </div>

        <section className="mt-6 overflow-hidden rounded-xl border border-white/[0.07] bg-[#0D1521]">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/[0.07] p-5">
            <div>
              <h3 className="text-sm font-semibold text-white">Frontend diagnostics</h3>
              <p className="mt-1 text-[11px] text-slate-500">Results from the latest browser-side and local-record integrity checks.</p>
            </div>
            <span className="rounded-full bg-blue-500/10 px-3 py-1.5 text-[10px] font-semibold text-blue-300">
              {healthResults.length ? `${healthResults.length} checks recorded` : "Not run yet"}
            </span>
          </div>
          {healthResults.length === 0 ? (
            <div className="px-5 py-10 text-center">
              <Activity size={22} className="mx-auto text-slate-600" />
              <p className="mt-3 text-xs font-medium text-slate-300">No diagnostic results yet</p>
              <p className="mt-1 text-[10px] text-slate-500">Run diagnostics to inspect browser connectivity, local storage, session state, integrations, RBAC and billing records.</p>
            </div>
          ) : (
            <div className="divide-y divide-white/[0.05]">
              {healthResults.map((result) => (
                <div key={result.id} className="flex flex-col gap-2 px-5 py-4 sm:flex-row sm:items-center sm:justify-between">
                  <div className="min-w-0">
                    <p className="text-xs font-medium text-slate-200">{result.name}</p>
                    <p className="mt-1 text-[10px] leading-5 text-slate-500">{result.detail}</p>
                    <p className="mt-1 text-[9px] text-slate-600">Checked at {result.checkedAt}</p>
                  </div>
                  <span className={`w-fit shrink-0 rounded-full px-2.5 py-1 text-[9px] font-semibold ${result.status === "Healthy" ? "bg-emerald-500/10 text-emerald-400" : result.status === "Warning" ? "bg-amber-500/10 text-amber-400" : "bg-red-500/10 text-red-400"}`}>
                    {result.status}
                  </span>
                </div>
              ))}
            </div>
          )}
        </section>

        {healthResults.some((result) => result.status !== "Healthy") && (
          <section className="mt-6 overflow-hidden rounded-xl border border-amber-500/15 bg-[#0D1521]">
            <div className="border-b border-white/[0.06] p-5">
              <h3 className="text-sm font-semibold text-white">Attention required</h3>
              <p className="mt-1 text-[10px] text-slate-500">Warnings and failed checks from the latest diagnostic run.</p>
            </div>
            <div className="divide-y divide-white/[0.05]">
              {healthResults.filter((result) => result.status !== "Healthy").map((result) => (
                <div key={result.id} className="flex flex-col gap-2 px-5 py-3 sm:flex-row sm:items-center sm:justify-between">
                  <div>
                    <p className="text-xs font-medium text-slate-200">{result.name}</p>
                    <p className="mt-1 text-[10px] text-slate-500">{result.detail}</p>
                  </div>
                  <span className={`w-fit rounded-full px-2.5 py-1 text-[9px] font-semibold ${result.status === "Failed" ? "bg-red-500/10 text-red-400" : "bg-amber-500/10 text-amber-300"}`}>{result.status}</span>
                </div>
              ))}
            </div>
          </section>
        )}

        <div className="mt-6 rounded-xl border border-amber-500/15 bg-amber-500/[0.04] p-4">
          <div className="flex gap-3">
            <AlertTriangle size={18} className="shrink-0 text-amber-400" />
            <div>
              <p className="text-xs font-semibold text-amber-300">
                Health check limitation
              </p>
              <p className="mt-1 text-[11px] leading-5 text-slate-400">
                These diagnostics inspect browser connectivity, local storage, the current local session and saved platform records. Service cards show configured integration state only. They do not ping FastAPI, inspect a remote database, measure host CPU or memory, test camera streams, or verify AI model availability. Live telemetry and incident history require backend monitoring endpoints.
              </p>
            </div>
          </div>
        </div>
      </>
    );
  };

  // ------------------------------------------------------
  // AUDIT LOGS
  // ------------------------------------------------------

  const renderAuditLogs = () => (
    <>
      <SectionHeading
        eyebrow="Security"
        title="Audit Logs"
        description="Review recorded platform activity and administrative events."
        action={
          <button
            onClick={clearAuditLogs}
            disabled={auditLogs.length === 0}
            className="flex items-center gap-2 rounded-lg border border-red-500/20 bg-red-500/[0.06] px-4 py-2.5 text-xs font-semibold text-red-300 hover:bg-red-500/10 disabled:cursor-not-allowed disabled:opacity-40"
          >
            <Trash2 size={14} /> Clear logs
          </button>
        }
      />

      <div className="mb-5 grid gap-4 sm:grid-cols-3">
        <StatCard
          label="Total events"
          value={auditLogs.length}
          change="Stored"
          icon={ClipboardList}
        />
        <StatCard
          label="Organization events"
          value={auditLogs.filter((log) => log.category === "Organization").length}
          change="Events"
          icon={Building2}
          color="purple"
        />
        <StatCard
          label="System events"
          value={auditLogs.filter((log) => log.category === "System").length}
          change="Events"
          icon={Activity}
          color="green"
        />
      </div>

      <section className="overflow-hidden rounded-xl border border-white/[0.07] bg-[#0D1521]">
        <div className="flex flex-col gap-3 border-b border-white/[0.07] p-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h3 className="text-sm font-semibold">Recorded events</h3>
            <p className="mt-1 text-[11px] text-slate-500">
              Locally persisted prototype audit entries
            </p>
          </div>

          <div className="flex flex-col gap-2 sm:flex-row">
            <div className="relative">
              <Search
                size={14}
                className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-500"
              />
              <input
                value={auditSearch}
                onChange={(event) => setAuditSearch(event.target.value)}
                placeholder="Search logs..."
                className="h-10 w-full rounded-lg border border-white/[0.08] bg-[#080D16] pl-9 pr-3 text-xs text-white outline-none placeholder:text-slate-600 sm:w-48"
              />
            </div>

            <select
              value={auditFilter}
              onChange={(event) => setAuditFilter(event.target.value)}
              className="h-10 rounded-lg border border-white/[0.08] bg-[#080D16] px-3 text-xs text-slate-300 outline-none"
            >
              <option>All</option>
              <option>Organization</option>
              <option>Security</option>
              <option>System</option>
              <option>Administrator</option>
            </select>
          </div>
        </div>

        {filteredAuditLogs.map((item) => (
          <div
            key={item.id}
            className="flex items-start gap-4 border-b border-white/[0.05] p-5 last:border-0"
          >
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-blue-500/10 text-blue-400">
              <Activity size={16} />
            </div>

            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-2">
                <p className="text-xs font-semibold text-slate-200">
                  {item.title}
                </p>

                <span className="rounded-full bg-blue-500/10 px-2 py-0.5 text-[9px] text-blue-300">
                  {item.category}
                </span>
              </div>

              <p className="mt-1 text-[11px] leading-5 text-slate-500">
                {item.description}
              </p>

              <p className="mt-2 flex items-center gap-1.5 text-[10px] text-slate-600">
                <Clock3 size={11} />
                {item.time}
              </p>
            </div>

            <span className="shrink-0 text-[10px] text-slate-600">
              {item.id}
            </span>
          </div>
        ))}

        {filteredAuditLogs.length === 0 && (
          <div className="px-5 py-16 text-center">
            <ClipboardList
              size={30}
              className="mx-auto text-slate-600"
            />
            <p className="mt-4 text-sm font-semibold text-slate-300">
              No audit records found
            </p>
            <p className="mt-1 text-xs text-slate-500">
              Actions such as organization creation and status changes will
              appear here.
            </p>
          </div>
        )}
      </section>
    </>
  );

  // ------------------------------------------------------
  // ROLE & PERMISSION MANAGEMENT
  // ------------------------------------------------------

  const openRoleEditor = (role?: PlatformRole) => {
    setEditingRole(role || null);
    setRoleName(role?.name || "");
    setRoleDescription(role?.description || "");
    setRolePermissions(role ? [...role.permissions] : ["dashboard.view"]);
    setRoleFormError("");
    setRoleModalOpen(true);
  };

  const savePlatformRole = () => {
    const cleanName = roleName.trim();
    if (!cleanName) {
      setRoleFormError("Enter a role name.");
      return;
    }
    if (platformRoles.some((role) => role.name.toLowerCase() === cleanName.toLowerCase() && role.id !== editingRole?.id)) {
      setRoleFormError("A role with this name already exists.");
      return;
    }
    if (rolePermissions.length === 0) {
      setRoleFormError("Select at least one permission.");
      return;
    }
    if (editingRole) {
      const updated: PlatformRole = { ...editingRole, name: editingRole.system ? editingRole.name : cleanName, description: roleDescription.trim(), permissions: editingRole.name === "Super Admin" ? allPermissions : rolePermissions };
      setPlatformRoles((previous) => previous.map((role) => role.id === editingRole.id ? updated : role));
      addAuditLog("Role permissions updated", `${updated.name} role permissions were updated.`, "Security");
    } else {
      const created: PlatformRole = { id: `role-${Date.now()}`, name: cleanName, description: roleDescription.trim() || "Custom platform role.", permissions: rolePermissions, system: false, createdAt: new Date().toLocaleDateString("en-IN") };
      setPlatformRoles((previous) => [...previous, created]);
      addAuditLog("Custom role created", `${created.name} role was created with ${created.permissions.length} permissions.`, "Security");
    }
    setRoleModalOpen(false);
  };

  const deletePlatformRole = (role: PlatformRole) => {
    if (role.system) return;
    const assignedCount = administrators.filter((admin) => admin.role === role.name).length;
    if (assignedCount > 0) {
      window.alert(`This role is assigned to ${assignedCount} administrator(s). Reassign them before deleting it.`);
      return;
    }
    if (!window.confirm(`Delete the custom role “${role.name}”?`)) return;
    setPlatformRoles((previous) => previous.filter((item) => item.id !== role.id));
    addAuditLog("Custom role deleted", `${role.name} role was deleted.`, "Security");
    if (editingRole?.id === role.id) setRoleModalOpen(false);
  };

  const toggleRolePermission = (permission: PermissionKey) => {
    setRolePermissions((previous) => previous.includes(permission) ? previous.filter((item) => item !== permission) : [...previous, permission]);
  };

  // ------------------------------------------------------
  // SECURITY
  // ------------------------------------------------------

  const openSubscriptionEditor = (subscription: OrganizationSubscription) => {
    setSubscriptionForm({ ...subscription });
    setBillingFormError("");
    setSubscriptionModalOpen(true);
  };

  const saveSubscription = () => {
    if (!subscriptionForm) return;
    if (subscriptionForm.renewalDate < subscriptionForm.startDate) {
      setBillingFormError("Renewal date cannot be earlier than the start date.");
      return;
    }
    const organization = organizations.find((org) => org.id === subscriptionForm.organizationId);
    const planDetails = billingPlans.find((item) => item.id === subscriptionForm.planId);
    if (!organization || !planDetails) { setBillingFormError("Choose a valid organization plan."); return; }
    setSubscriptions((previous) => previous.map((item) => item.organizationId === subscriptionForm.organizationId ? subscriptionForm : item));
    setOrganizations((previous) => previous.map((org) => org.id === subscriptionForm.organizationId ? { ...org, plan: planDetails.name, status: subscriptionForm.status === "Suspended" ? "Suspended" : org.status === "Suspended" ? "Active" : org.status } : org));
    addAuditLog("Subscription updated", `${organization.name}: ${planDetails.name} plan, ${subscriptionForm.status} status.`, "System");
    setSubscriptionModalOpen(false);
    setSubscriptionForm(null);
  };

  const saveBillingPlan = () => {
    const name = billingPlanForm.name.trim();
    if (!name) { setBillingFormError("Enter a plan name."); return; }
    if ([billingPlanForm.monthlyPrice, billingPlanForm.annualPrice, billingPlanForm.userLimit, billingPlanForm.cameraLimit, billingPlanForm.storageLimitGb].some((value) => !Number.isFinite(value) || value < 0)) { setBillingFormError("Prices and limits must be zero or greater."); return; }
    const duplicate = billingPlans.some((item) => item.name.toLowerCase() === name.toLowerCase() && item.id !== editingBillingPlan?.id);
    if (duplicate) { setBillingFormError("A plan with this name already exists."); return; }
    const id = editingBillingPlan?.id || `custom-${Date.now()}`;
    const next = { ...billingPlanForm, id, name };
    setBillingPlans((previous) => editingBillingPlan ? previous.map((item) => item.id === id ? next : item) : [...previous, next]);
    addAuditLog(editingBillingPlan ? "Billing plan updated" : "Billing plan created", `${name} plan pricing and limits were ${editingBillingPlan ? "updated" : "created"}.`, "System");
    setPlanModalOpen(false);
    setEditingBillingPlan(null);
    setBillingFormError("");
  };

  const createInvoice = (subscription: OrganizationSubscription) => {
    const planDetails = billingPlans.find((item) => item.id === subscription.planId);
    const organization = organizations.find((org) => org.id === subscription.organizationId);
    if (!planDetails || !organization) return;
    const amount = subscription.billingCycle === "Annual" ? planDetails.annualPrice : planDetails.monthlyPrice;
    const today = new Date();
    const due = new Date(today); due.setDate(due.getDate() + 7);
    const format = (date: Date) => date.toISOString().slice(0, 10);
    const invoice: BillingInvoice = { id: `INV-${today.getFullYear()}-${String(Date.now()).slice(-6)}`, organizationId: organization.id, amount, issuedDate: format(today), dueDate: format(due), status: "Pending" };
    setBillingInvoices((previous) => [invoice, ...previous]);
    addAuditLog("Invoice generated", `${invoice.id} generated for ${organization.name} (${formatCurrency(amount)}).`, "System");
  };

  const updateInvoiceStatus = (invoice: BillingInvoice, status: BillingInvoice["status"]) => {
    setBillingInvoices((previous) => previous.map((item) => item.id === invoice.id ? { ...item, status } : item));
    const organization = organizations.find((org) => org.id === invoice.organizationId);
    addAuditLog("Invoice status updated", `${invoice.id} for ${organization?.name || invoice.organizationId} marked ${status}.`, "System");
  };

  const formatCurrency = (amount: number) => new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", maximumFractionDigits: 0 }).format(amount);

  const renderSubscriptions = () => {
    const subscriptionRows = organizations.map((organization) => {
      const subscription = subscriptions.find((item) => item.organizationId === organization.id);
      return subscription ? { organization, subscription, plan: billingPlans.find((item) => item.id === subscription.planId) || billingPlans.find((item) => item.name.toLowerCase() === organization.plan.toLowerCase()) || billingPlans[0] } : null;
    }).filter((item): item is { organization: Organization; subscription: OrganizationSubscription; plan: BillingPlan } => !!item);
    const query = billingSearch.trim().toLowerCase();
    const filteredRows = subscriptionRows.filter(({ organization, subscription }) => (organization.name.toLowerCase().includes(query) || organization.id.toLowerCase().includes(query)) && (billingStatusFilter === "All" || subscription.status === billingStatusFilter));
    const activeCount = subscriptions.filter((item) => item.status === "Active" || item.status === "Trial").length;
    const mrr = subscriptionRows.reduce((total, row) => total + (row.subscription.status === "Active" ? (row.subscription.billingCycle === "Annual" ? row.plan.annualPrice / 12 : row.plan.monthlyPrice) : 0), 0);
    const upcoming = subscriptionRows.filter((row) => row.subscription.status === "Active" && (new Date(row.subscription.renewalDate).getTime() - Date.now()) / 86400000 <= 30 && (new Date(row.subscription.renewalDate).getTime() - Date.now()) / 86400000 >= 0).length;
    const statusClass = (status: SubscriptionStatus) => status === "Active" ? "bg-emerald-500/10 text-emerald-400" : status === "Trial" ? "bg-blue-500/10 text-blue-300" : status === "Past due" ? "bg-amber-500/10 text-amber-300" : "bg-red-500/10 text-red-300";
    return <>
      <SectionHeading eyebrow="Revenue operations" title="Subscriptions & Billing" description="Manage organization plans, subscription lifecycle, usage limits and demo invoices." action={<button onClick={() => { setEditingBillingPlan(null); setBillingPlanForm({ id: "", name: "", description: "", monthlyPrice: 0, annualPrice: 0, userLimit: 5, cameraLimit: 8, storageLimitGb: 50 }); setBillingFormError(""); setPlanModalOpen(true); }} className="flex items-center gap-2 rounded-lg border border-white/[0.1] bg-white/[0.04] px-4 py-2.5 text-xs font-semibold text-slate-200 hover:bg-white/[0.08]"><Plus size={14}/> Add plan</button>} />
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard label="Organizations subscribed" value={subscriptions.length} change="All workspaces" icon={Building2} color="blue" />
        <StatCard label="Active subscriptions" value={activeCount} change="Active + trial" icon={CreditCard} color="green" />
        <StatCard label="Monthly recurring revenue" value={formatCurrency(Math.round(mrr))} change="Demo estimate" icon={CircleDollarSign} color="purple" />
        <StatCard label="Renewals in next 30 days" value={upcoming} change="Upcoming" icon={CalendarClock} color="amber" />
      </div>
      <section className="mt-6 rounded-xl border border-white/[0.07] bg-[#0D1521] p-5">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3"><div><h3 className="text-sm font-semibold">Plan catalogue</h3><p className="mt-1 text-[10px] text-slate-500">Pricing and included capacity. Amounts are illustrative INR values.</p></div><span className="text-[10px] text-slate-500">{billingPlans.length} plans</span></div>
        <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-4">{billingPlans.map((planItem) => <div key={planItem.id} className="rounded-xl border border-white/[0.07] bg-[#080D16] p-4"><div className="flex items-start justify-between gap-2"><div><p className="text-sm font-semibold">{planItem.name}</p><p className="mt-1 min-h-8 text-[10px] leading-4 text-slate-500">{planItem.description}</p></div><button onClick={() => { setEditingBillingPlan(planItem); setBillingPlanForm({ ...planItem }); setBillingFormError(""); setPlanModalOpen(true); }} className="rounded-lg border border-white/[0.08] p-2 text-slate-400 hover:text-blue-300" title="Edit plan"><Settings size={13}/></button></div><p className="mt-4 text-xl font-bold">{formatCurrency(planItem.monthlyPrice)}<span className="text-[10px] font-normal text-slate-500"> / month</span></p><div className="mt-3 space-y-2 text-[10px] text-slate-400"><p className="flex justify-between"><span>Users</span><b className="text-slate-200">{planItem.userLimit}</b></p><p className="flex justify-between"><span>Cameras</span><b className="text-slate-200">{planItem.cameraLimit}</b></p><p className="flex justify-between"><span>Storage</span><b className="text-slate-200">{planItem.storageLimitGb.toLocaleString("en-IN")} GB</b></p></div></div>)}</div>
      </section>
      <section className="mt-5 overflow-hidden rounded-xl border border-white/[0.07] bg-[#0D1521]"><div className="flex flex-col gap-3 border-b border-white/[0.07] p-4 sm:flex-row sm:items-center sm:justify-between"><div><h3 className="text-sm font-semibold">Organization subscriptions</h3><p className="mt-1 text-[10px] text-slate-500">Select a subscription to update its plan or lifecycle status.</p></div><div className="flex flex-wrap gap-2"><div className="relative"><Search size={13} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-500"/><input value={billingSearch} onChange={(event) => setBillingSearch(event.target.value)} placeholder="Search organizations" className="h-9 w-full rounded-lg border border-white/[0.08] bg-[#080D16] pl-8 pr-3 text-[11px] outline-none sm:w-48"/></div><select value={billingStatusFilter} onChange={(event) => setBillingStatusFilter(event.target.value)} className="h-9 rounded-lg border border-white/[0.08] bg-[#080D16] px-3 text-[11px] text-slate-300"><option>All</option>{["Active","Trial","Past due","Suspended","Cancelled","Expired"].map((status) => <option key={status}>{status}</option>)}</select></div></div>
        <div className="overflow-x-auto"><table className="w-full min-w-[900px] text-left"><thead className="bg-white/[0.02] text-[9px] uppercase tracking-wider text-slate-500"><tr><th className="px-4 py-3">Organization</th><th className="px-4 py-3">Plan</th><th className="px-4 py-3">Subscription</th><th className="px-4 py-3">Usage</th><th className="px-4 py-3">Renewal</th><th className="px-4 py-3 text-right">Actions</th></tr></thead><tbody>{filteredRows.map(({ organization, subscription, plan: planItem }) => <tr key={organization.id} className="border-t border-white/[0.05] hover:bg-white/[0.02]"><td className="px-4 py-4"><p className="text-xs font-semibold">{organization.name}</p><p className="mt-1 text-[9px] text-slate-600">{organization.id}</p></td><td className="px-4 py-4"><p className="text-xs text-slate-200">{planItem.name}</p><p className="mt-1 text-[9px] text-slate-500">{formatCurrency(subscription.billingCycle === "Annual" ? planItem.annualPrice : planItem.monthlyPrice)} / {subscription.billingCycle.toLowerCase()}</p></td><td className="px-4 py-4"><span className={`rounded-full px-2.5 py-1 text-[9px] font-semibold ${statusClass(subscription.status)}`}>{subscription.status}</span></td><td className="px-4 py-4"><div className="w-36 space-y-1.5 text-[9px] text-slate-500"><div className="flex justify-between"><span>Users</span><span>{organization.users}/{planItem.userLimit}</span></div><div className="h-1 rounded-full bg-white/[0.07]"><div className="h-1 rounded-full bg-blue-500" style={{ width: `${Math.min(100, organization.users / Math.max(1, planItem.userLimit) * 100)}%` }}/></div><div className="flex justify-between"><span>Cameras</span><span>{organization.cameras}/{planItem.cameraLimit}</span></div><div className="h-1 rounded-full bg-white/[0.07]"><div className="h-1 rounded-full bg-violet-500" style={{ width: `${Math.min(100, organization.cameras / Math.max(1, planItem.cameraLimit) * 100)}%` }}/></div><div className="flex justify-between"><span>Storage</span><span>{subscription.storageUsedGb}/{planItem.storageLimitGb} GB</span></div><div className="h-1 rounded-full bg-white/[0.07]"><div className="h-1 rounded-full bg-emerald-500" style={{ width: `${Math.min(100, subscription.storageUsedGb / Math.max(1, planItem.storageLimitGb) * 100)}%` }}/></div></div></td><td className="px-4 py-4 text-xs text-slate-400">{subscription.renewalDate}</td><td className="px-4 py-4 text-right"><div className="flex justify-end gap-2"><button onClick={() => createInvoice(subscription)} className="rounded-lg border border-white/[0.08] p-2 text-slate-400 hover:text-emerald-300" title="Generate invoice"><Receipt size={14}/></button><button onClick={() => openSubscriptionEditor(subscription)} className="rounded-lg border border-white/[0.08] p-2 text-slate-400 hover:text-blue-300" title="Manage subscription"><Settings size={14}/></button></div></td></tr>)}{filteredRows.length === 0 && <tr><td colSpan={6} className="px-4 py-10 text-center text-xs text-slate-500">No subscriptions match this filter.</td></tr>}</tbody></table></div>
      </section>
      <section className="mt-5 overflow-hidden rounded-xl border border-white/[0.07] bg-[#0D1521]"><div className="border-b border-white/[0.07] p-4"><h3 className="text-sm font-semibold">Billing history</h3><p className="mt-1 text-[10px] text-slate-500">Demo invoices generated for organization subscriptions.</p></div><div className="overflow-x-auto"><table className="w-full min-w-[700px] text-left"><thead className="bg-white/[0.02] text-[9px] uppercase tracking-wider text-slate-500"><tr><th className="px-4 py-3">Invoice</th><th className="px-4 py-3">Organization</th><th className="px-4 py-3">Amount</th><th className="px-4 py-3">Issued / Due</th><th className="px-4 py-3">Status</th><th className="px-4 py-3 text-right">Update</th></tr></thead><tbody>{billingInvoices.map((invoice) => <tr key={invoice.id} className="border-t border-white/[0.05]"><td className="px-4 py-3 text-xs font-medium text-slate-200">{invoice.id}</td><td className="px-4 py-3 text-xs text-slate-400">{organizations.find((org) => org.id === invoice.organizationId)?.name || invoice.organizationId}</td><td className="px-4 py-3 text-xs text-slate-200">{formatCurrency(invoice.amount)}</td><td className="px-4 py-3 text-[10px] text-slate-500">{invoice.issuedDate} / {invoice.dueDate}</td><td className="px-4 py-3"><span className={`rounded-full px-2 py-1 text-[9px] font-semibold ${invoice.status === "Paid" ? "bg-emerald-500/10 text-emerald-400" : invoice.status === "Overdue" ? "bg-red-500/10 text-red-400" : "bg-amber-500/10 text-amber-300"}`}>{invoice.status}</span></td><td className="px-4 py-3 text-right"><select value={invoice.status} onChange={(event) => updateInvoiceStatus(invoice, event.target.value as BillingInvoice["status"])} className="rounded-md border border-white/[0.08] bg-[#080D16] px-2 py-1.5 text-[10px] text-slate-300"><option>Paid</option><option>Pending</option><option>Overdue</option><option>Void</option></select></td></tr>)}{billingInvoices.length === 0 && <tr><td colSpan={6} className="px-4 py-8 text-center text-xs text-slate-500">No invoices generated yet.</td></tr>}</tbody></table></div></section>
      <div className="mt-5 flex gap-3 rounded-xl border border-amber-500/15 bg-amber-500/[0.04] p-4"><AlertTriangle size={17} className="mt-0.5 shrink-0 text-amber-400"/><p className="text-[10px] leading-5 text-slate-400"><b className="text-amber-300">Prototype billing data.</b> Prices, invoices, renewals and usage are stored locally for demonstration. No real payments are collected and no payment gateway or billing provider is connected.</p></div>
      {subscriptionModalOpen && subscriptionForm && <div className="fixed inset-0 z-[85] flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm" onMouseDown={(event) => { if (event.target === event.currentTarget) setSubscriptionModalOpen(false); }}><div className="w-full max-w-xl rounded-2xl border border-white/[0.1] bg-[#0D1521] shadow-2xl"><div className="flex items-center justify-between border-b border-white/[0.07] p-5"><div><p className="text-[10px] font-bold uppercase tracking-wider text-blue-400">Subscription settings</p><h3 className="mt-1 text-lg font-bold">{organizations.find((org) => org.id === subscriptionForm.organizationId)?.name}</h3></div><button onClick={() => setSubscriptionModalOpen(false)} className="rounded-lg p-2 text-slate-400 hover:bg-white/[0.06]"><X size={17}/></button></div><div className="space-y-4 p-5"><div><label className="mb-1.5 block text-[10px] text-slate-400">Plan</label><select value={subscriptionForm.planId} onChange={(event) => setSubscriptionForm({ ...subscriptionForm, planId: event.target.value })} className="h-10 w-full rounded-lg border border-white/[0.09] bg-[#080D16] px-3 text-xs text-white">{billingPlans.map((item) => <option key={item.id} value={item.id}>{item.name} — {formatCurrency(item.monthlyPrice)}/month</option>)}</select></div><div className="grid gap-3 sm:grid-cols-2"><div><label className="mb-1.5 block text-[10px] text-slate-400">Subscription status</label><select value={subscriptionForm.status} onChange={(event) => setSubscriptionForm({ ...subscriptionForm, status: event.target.value as SubscriptionStatus })} className="h-10 w-full rounded-lg border border-white/[0.09] bg-[#080D16] px-3 text-xs text-white">{["Active","Trial","Past due","Suspended","Cancelled","Expired"].map((status) => <option key={status}>{status}</option>)}</select></div><div><label className="mb-1.5 block text-[10px] text-slate-400">Billing cycle</label><select value={subscriptionForm.billingCycle} onChange={(event) => setSubscriptionForm({ ...subscriptionForm, billingCycle: event.target.value as BillingCycle })} className="h-10 w-full rounded-lg border border-white/[0.09] bg-[#080D16] px-3 text-xs text-white"><option>Monthly</option><option>Annual</option></select></div><div><label className="mb-1.5 block text-[10px] text-slate-400">Start date</label><input type="date" value={subscriptionForm.startDate} onChange={(event) => setSubscriptionForm({ ...subscriptionForm, startDate: event.target.value })} className="h-10 w-full rounded-lg border border-white/[0.09] bg-[#080D16] px-3 text-xs text-white"/></div><div><label className="mb-1.5 block text-[10px] text-slate-400">Renewal / expiry date</label><input type="date" value={subscriptionForm.renewalDate} onChange={(event) => setSubscriptionForm({ ...subscriptionForm, renewalDate: event.target.value })} className="h-10 w-full rounded-lg border border-white/[0.09] bg-[#080D16] px-3 text-xs text-white"/></div></div>{billingFormError && <p className="rounded-lg border border-red-500/20 bg-red-500/[0.06] p-3 text-[10px] text-red-300">{billingFormError}</p>}<div className="flex justify-end gap-2 border-t border-white/[0.06] pt-4"><button onClick={() => setSubscriptionModalOpen(false)} className="rounded-lg border border-white/[0.09] px-4 py-2 text-xs text-slate-300">Cancel</button><button onClick={saveSubscription} className="flex items-center gap-2 rounded-lg bg-blue-600 px-4 py-2 text-xs font-semibold"><Save size={13}/> Save subscription</button></div></div></div></div>}
      {planModalOpen && <div className="fixed inset-0 z-[85] flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm" onMouseDown={(event) => { if (event.target === event.currentTarget) setPlanModalOpen(false); }}><div className="max-h-[90vh] w-full max-w-xl overflow-y-auto rounded-2xl border border-white/[0.1] bg-[#0D1521] shadow-2xl"><div className="flex items-center justify-between border-b border-white/[0.07] p-5"><div><p className="text-[10px] font-bold uppercase tracking-wider text-blue-400">Plan catalogue</p><h3 className="mt-1 text-lg font-bold">{editingBillingPlan ? `Edit ${editingBillingPlan.name}` : "Create billing plan"}</h3></div><button onClick={() => setPlanModalOpen(false)} className="rounded-lg p-2 text-slate-400"><X size={17}/></button></div><div className="grid gap-3 p-5 sm:grid-cols-2">{([{key:"name",label:"Plan name",type:"text"},{key:"description",label:"Description",type:"text"},{key:"monthlyPrice",label:"Monthly price (INR)",type:"number"},{key:"annualPrice",label:"Annual price (INR)",type:"number"},{key:"userLimit",label:"User limit",type:"number"},{key:"cameraLimit",label:"Camera limit",type:"number"},{key:"storageLimitGb",label:"Storage limit (GB)",type:"number"}] as const).map((field) => <div key={field.key}><label className="mb-1.5 block text-[10px] text-slate-400">{field.label}</label><input type={field.type} min={field.type === "number" ? 0 : undefined} value={billingPlanForm[field.key]} onChange={(event) => setBillingPlanForm({ ...billingPlanForm, [field.key]: field.type === "number" ? Number(event.target.value) : event.target.value } as BillingPlan)} className="h-10 w-full rounded-lg border border-white/[0.09] bg-[#080D16] px-3 text-xs text-white outline-none focus:border-blue-500/50"/></div>)}{billingFormError && <p className="sm:col-span-2 rounded-lg border border-red-500/20 bg-red-500/[0.06] p-3 text-[10px] text-red-300">{billingFormError}</p>}<div className="sm:col-span-2 flex justify-end gap-2 border-t border-white/[0.06] pt-4"><button onClick={() => setPlanModalOpen(false)} className="rounded-lg border border-white/[0.09] px-4 py-2 text-xs text-slate-300">Cancel</button><button onClick={saveBillingPlan} className="flex items-center gap-2 rounded-lg bg-blue-600 px-4 py-2 text-xs font-semibold"><Save size={13}/> Save plan</button></div></div></div></div>}
    </>;
  };

  const renderSecurity = () => {
    const visibleRoles = platformRoles.filter((role) => role.name.toLowerCase().includes(roleSearch.toLowerCase()) || role.description.toLowerCase().includes(roleSearch.toLowerCase()));
    return (
      <>
        <SectionHeading
          eyebrow="Platform protection"
          title="Security & Access"
          description="Define what each platform role can view and manage. Role settings are stored in this browser for the prototype."
          action={<button onClick={() => openRoleEditor()} className="flex items-center gap-2 rounded-lg bg-blue-600 px-4 py-2.5 text-xs font-semibold text-white hover:bg-blue-500"><Plus size={14} /> Create custom role</button>}
        />

        <div className="mb-5 grid gap-3 sm:grid-cols-3">
          <StatCard label="Total roles" value={platformRoles.length} change="Configured" icon={ShieldCheck} />
          <StatCard label="System roles" value={platformRoles.filter((role) => role.system).length} change="Protected" icon={Lock} color="purple" />
          <StatCard label="Custom roles" value={platformRoles.filter((role) => !role.system).length} change="Editable" icon={Users} color="green" />
        </div>

        <section className="overflow-hidden rounded-xl border border-white/[0.07] bg-[#0D1521]">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/[0.06] p-5">
            <div><h3 className="text-sm font-semibold text-white">Role directory</h3><p className="mt-1 text-[11px] text-slate-500">Select a role to review or edit its permission set.</p></div>
            <div className="relative w-full sm:w-64"><Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-500" /><input value={roleSearch} onChange={(event) => setRoleSearch(event.target.value)} placeholder="Search roles..." className="h-9 w-full rounded-lg border border-white/[0.08] bg-[#080D16] pl-9 pr-3 text-xs text-white outline-none focus:border-blue-500/50" /></div>
          </div>
          <div className="divide-y divide-white/[0.05]">
            {visibleRoles.map((role) => {
              const assigned = administrators.filter((admin) => admin.role === role.name).length;
              return <div key={role.id} className="flex flex-wrap items-center justify-between gap-4 p-5 transition hover:bg-white/[0.02]">
                <div className="flex min-w-0 items-start gap-3"><div className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${role.system ? "bg-blue-500/10 text-blue-400" : "bg-violet-500/10 text-violet-400"}`}><Shield size={18} /></div><div className="min-w-0"><div className="flex flex-wrap items-center gap-2"><h4 className="text-sm font-semibold text-slate-100">{role.name}</h4><span className={`rounded-full px-2 py-0.5 text-[9px] font-semibold ${role.system ? "bg-blue-500/10 text-blue-300" : "bg-violet-500/10 text-violet-300"}`}>{role.system ? "SYSTEM" : "CUSTOM"}</span></div><p className="mt-1 max-w-2xl text-[11px] leading-5 text-slate-500">{role.description}</p><div className="mt-2 flex flex-wrap gap-3 text-[10px] text-slate-500"><span>{role.permissions.length} permissions</span><span>{assigned} assigned administrator{assigned === 1 ? "" : "s"}</span></div></div></div>
                <div className="flex shrink-0 items-center gap-2"><button onClick={() => openRoleEditor(role)} className="rounded-lg border border-white/[0.09] px-3 py-2 text-[11px] font-semibold text-slate-300 hover:bg-white/[0.05]">{role.system ? "View / edit" : "Edit role"}</button>{!role.system && <button onClick={() => deletePlatformRole(role)} aria-label={`Delete ${role.name}`} className="rounded-lg border border-red-500/20 p-2 text-red-400 hover:bg-red-500/10"><Trash2 size={14} /></button>}</div>
              </div>;
            })}
            {visibleRoles.length === 0 && <div className="p-10 text-center text-xs text-slate-500">No matching roles found.</div>}
          </div>
        </section>

        <section className="mt-5 rounded-xl border border-white/[0.07] bg-[#0D1521] p-5 sm:p-6">
          <div className="flex items-center gap-3"><Lock size={18} className="text-blue-400" /><div><h3 className="text-sm font-semibold">Security preferences</h3><p className="mt-1 text-[11px] text-slate-500">These settings are saved locally for the prototype.</p></div></div>
          <div className="mt-5"><ToggleRow title="Require strong passwords" description="Prototype preference for stronger password requirements." checked={preferences.requireStrongPasswords} onChange={(value) => updatePreference("requireStrongPasswords", value)} /><ToggleRow title="Login alerts" description="Enable the preference for login-related notifications." checked={preferences.loginAlerts} onChange={(value) => updatePreference("loginAlerts", value)} /><ToggleRow title="Security alerts" description="Enable the preference for security-related notifications." checked={preferences.securityAlerts} onChange={(value) => updatePreference("securityAlerts", value)} /></div>
          <div className="mt-5 flex justify-end"><button onClick={saveSettings} className="flex items-center gap-2 rounded-lg bg-blue-600 px-4 py-2.5 text-xs font-semibold text-white hover:bg-blue-500"><Save size={14} /> Save preferences</button></div>
        </section>

        <div className="mt-5 rounded-xl border border-amber-500/15 bg-amber-500/[0.04] p-4"><div className="flex gap-3"><AlertTriangle size={18} className="shrink-0 text-amber-400" /><div><p className="text-xs font-semibold text-amber-300">Backend enforcement required</p><p className="mt-1 text-[11px] leading-5 text-slate-400">This role matrix is a frontend prototype. It does not secure routes or API requests. The backend must validate permissions on every protected operation and enforce organization isolation.</p></div></div></div>

        {roleModalOpen && <div className="fixed inset-0 z-[80] flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm" onMouseDown={(event) => { if (event.target === event.currentTarget) setRoleModalOpen(false); }}><div className="max-h-[92vh] w-full max-w-3xl overflow-y-auto rounded-2xl border border-white/[0.1] bg-[#0D1521] shadow-2xl"><div className="sticky top-0 z-10 flex items-center justify-between border-b border-white/[0.07] bg-[#0D1521] p-5"><div><p className="text-[10px] font-bold uppercase tracking-[1.8px] text-blue-400">Access control</p><h3 className="mt-1 text-lg font-bold text-white">{editingRole ? `Configure ${editingRole.name}` : "Create custom role"}</h3></div><button onClick={() => setRoleModalOpen(false)} className="rounded-lg p-2 text-slate-400 hover:bg-white/[0.06] hover:text-white"><X size={18} /></button></div>
          <div className="space-y-5 p-5 sm:p-6"><div className="grid gap-4 sm:grid-cols-2"><div><label className="mb-2 block text-[11px] font-medium text-slate-300">Role name *</label><input value={roleName} onChange={(event) => setRoleName(event.target.value)} disabled={!!editingRole?.system} placeholder="e.g. Incident Manager" className="h-10 w-full rounded-lg border border-white/[0.09] bg-[#080D16] px-3 text-xs text-white outline-none focus:border-blue-500/60 disabled:cursor-not-allowed disabled:opacity-50" />{editingRole?.system && <p className="mt-1 text-[10px] text-slate-600">System role names are protected.</p>}</div><div><label className="mb-2 block text-[11px] font-medium text-slate-300">Description</label><input value={roleDescription} onChange={(event) => setRoleDescription(event.target.value)} placeholder="Describe what this role is for" className="h-10 w-full rounded-lg border border-white/[0.09] bg-[#080D16] px-3 text-xs text-white outline-none focus:border-blue-500/60" /></div></div>
            <div className="flex flex-wrap items-center justify-between gap-2"><div><h4 className="text-sm font-semibold text-white">Permission matrix</h4><p className="mt-1 text-[10px] text-slate-500">Choose exactly what this role can access.</p></div><span className="rounded-full bg-blue-500/10 px-2.5 py-1 text-[10px] font-semibold text-blue-300">{editingRole?.name === "Super Admin" ? allPermissions.length : rolePermissions.length} selected</span></div>
            <div className="space-y-3">{permissionGroups.map((group) => <div key={group.title} className="overflow-hidden rounded-xl border border-white/[0.07]"><div className="border-b border-white/[0.06] bg-white/[0.02] px-4 py-3 text-[10px] font-bold uppercase tracking-[1.2px] text-slate-400">{group.title}</div><div className="divide-y divide-white/[0.05]">{group.items.map((permission) => { const checked = editingRole?.name === "Super Admin" || rolePermissions.includes(permission.key); return <label key={permission.key} className="flex cursor-pointer items-center gap-3 px-4 py-3 hover:bg-white/[0.02]"><input type="checkbox" checked={checked} disabled={editingRole?.name === "Super Admin"} onChange={() => toggleRolePermission(permission.key)} className="h-4 w-4 rounded border-white/20 bg-[#080D16] accent-blue-500" /><span className="min-w-0 flex-1"><span className="block text-xs font-medium text-slate-200">{permission.label}</span><span className="mt-0.5 block text-[10px] text-slate-500">{permission.detail}</span></span></label>; })}</div></div>)}</div>
            {roleFormError && <div className="rounded-lg border border-red-500/20 bg-red-500/[0.06] px-3 py-2.5 text-xs text-red-300">{roleFormError}</div>}
            <div className="flex flex-wrap items-center justify-between gap-3 border-t border-white/[0.06] pt-4"><div className="text-[10px] text-slate-500">{editingRole?.system ? "System roles cannot be deleted or renamed." : "Custom roles can be deleted only when not assigned."}</div><div className="flex gap-2"><button onClick={() => setRoleModalOpen(false)} className="rounded-lg border border-white/[0.09] px-4 py-2.5 text-xs font-semibold text-slate-300 hover:bg-white/[0.05]">Cancel</button><button onClick={savePlatformRole} className="flex items-center gap-2 rounded-lg bg-blue-600 px-4 py-2.5 text-xs font-semibold text-white hover:bg-blue-500"><Save size={14} /> {editingRole ? "Save changes" : "Create role"}</button></div></div>
          </div></div></div>}
      </>
    );
  };

  // ------------------------------------------------------
  // SETTINGS
  // ------------------------------------------------------

  const renderSettings = () => (
    <>
      <SectionHeading
        eyebrow="Configuration"
        title="Platform Settings"
        description="Manage platform-level configuration preferences."
      />

      <section className="rounded-xl border border-white/[0.07] bg-[#0D1521] p-5 sm:p-6">
        <div className="flex items-center gap-3">
          <Settings size={18} className="text-blue-400" />
          <div>
            <h3 className="text-sm font-semibold">General information</h3>
            <p className="mt-1 text-[11px] text-slate-500">
              Customize the platform's demo configuration.
            </p>
          </div>
        </div>

        <div className="mt-6 grid gap-5 sm:grid-cols-2">
          <div>
            <label className="mb-2 block text-[10px] text-slate-500">
              Platform name
            </label>
            <input
              value={preferences.platformName}
              onChange={(event) =>
                updatePreference("platformName", event.target.value)
              }
              className="h-11 w-full rounded-lg border border-white/[0.09] bg-[#080D16] px-3 text-xs text-white outline-none focus:border-blue-500/60"
            />
          </div>

          <div>
            <p className="text-[10px] text-slate-500">Platform category</p>
            <p className="mt-3 text-sm font-medium">Video Intelligence</p>
          </div>

          <div>
            <p className="text-[10px] text-slate-500">Environment</p>
            <p className="mt-3 text-sm font-medium">Development / Demo</p>
          </div>

          <div>
            <p className="text-[10px] text-slate-500">Access level</p>
            <p className="mt-3 text-sm font-medium">
              Platform Super Administrator
            </p>
          </div>
        </div>
      </section>

      <section className="mt-5 rounded-xl border border-white/[0.07] bg-[#0D1521] p-5 sm:p-6">
        <div className="flex items-center gap-3">
          <ShieldCheck size={18} className="text-blue-400" />
          <div>
            <h3 className="text-sm font-semibold">Platform preferences</h3>
            <p className="mt-1 text-[11px] text-slate-500">
              Toggle preferences for the frontend prototype.
            </p>
          </div>
        </div>

        <div className="mt-5">
          <ToggleRow
            title="Maintenance mode"
            description="Save a maintenance-mode preference. This does not block user access."
            checked={preferences.maintenanceMode}
            onChange={(value) => {
              const confirmed = window.confirm(
                value
                  ? "Enable maintenance mode? This only updates the local platform preference; it will not block user access until backend enforcement is implemented."
                  : "Disable the maintenance-mode preference?"
              );
              if (confirmed) {
                updatePreference("maintenanceMode", value);
                addAuditLog(
                  value ? "Maintenance mode enabled" : "Maintenance mode disabled",
                  "Maintenance mode preference was changed locally. Backend enforcement is not active.",
                  "System"
                );
              }
            }}
          />

          <ToggleRow
            title="Email notifications"
            description="Enable or disable the email notification preference."
            checked={preferences.emailNotifications}
            onChange={(value) =>
              updatePreference("emailNotifications", value)
            }
          />

          <ToggleRow
            title="Security alerts"
            description="Enable or disable the security alert preference."
            checked={preferences.securityAlerts}
            onChange={(value) =>
              updatePreference("securityAlerts", value)
            }
          />

          <ToggleRow
            title="Incident notifications"
            description="Preference for notifications when a new incident or critical event is recorded."
            checked={preferences.incidentNotifications}
            onChange={(value) => updatePreference("incidentNotifications", value)}
          />

          <ToggleRow
            title="Push notifications"
            description="Preference for browser or mobile push notifications. Delivery requires a notification provider and user permission."
            checked={preferences.pushNotifications}
            onChange={(value) => updatePreference("pushNotifications", value)}
          />

          <ToggleRow
            title="Weekly platform digest"
            description="Preference for a weekly summary of platform activity and operational metrics."
            checked={preferences.weeklyDigest}
            onChange={(value) => updatePreference("weeklyDigest", value)}
          />
        </div>

        <div className="mt-6 border-t border-white/[0.06] pt-5">
          <div className="mb-4 flex items-center gap-3">
            <Lock size={17} className="text-blue-400" />
            <div>
              <h4 className="text-xs font-semibold text-slate-200">Authentication & security</h4>
              <p className="mt-1 text-[10px] text-slate-500">Configure security preferences for the platform prototype.</p>
            </div>
          </div>

          <ToggleRow
            title="Require strong passwords"
            description="Store a preference requiring stronger passwords during account setup. Enforcement needs backend authentication support."
            checked={preferences.requireStrongPasswords}
            onChange={(value) => updatePreference("requireStrongPasswords", value)}
          />

          <ToggleRow
            title="Administrator login alerts"
            description="Store a preference for alerts when an administrator signs in. Actual delivery needs a notification service."
            checked={preferences.loginAlerts}
            onChange={(value) => updatePreference("loginAlerts", value)}
          />
        </div>

        <div className="mt-6 border-t border-white/[0.06] pt-5">
          <div className="mb-4 flex items-center gap-3">
            <Clock3 size={17} className="text-blue-400" />
            <div>
              <h4 className="text-xs font-semibold text-slate-200">Session management</h4>
              <p className="mt-1 text-[10px] text-slate-500">Set the preferred inactivity timeout for administrator sessions.</p>
            </div>
          </div>

          <div className="grid gap-4 sm:grid-cols-[minmax(0,260px)_1fr]">
            <div>
              <label className="mb-2 block text-xs font-semibold text-slate-300">Session duration preference</label>
              <select
                value={preferences.sessionDuration}
                onChange={(event) => updatePreference("sessionDuration", event.target.value)}
                className="h-11 w-full rounded-lg border border-white/[0.09] bg-[#080D16] px-3 text-xs text-white outline-none focus:border-blue-500/60"
              >
                <option value="15">15 minutes</option>
                <option value="30">30 minutes</option>
                <option value="60">1 hour</option>
                <option value="120">2 hours</option>
                <option value="480">8 hours</option>
              </select>
            </div>
            <div className="rounded-xl border border-white/[0.07] bg-white/[0.02] p-4">
              <div className="flex items-center gap-2 text-xs font-semibold text-slate-200"><ShieldCheck size={14} className="text-emerald-400" /> Current browser session</div>
              <p className="mt-2 text-[10px] leading-5 text-slate-500">You are managing the current signed-in browser session. A list of all active devices, remote session revocation and enforced idle timeouts require backend session storage.</p>
              <div className="mt-3 flex flex-wrap items-center gap-2">
                <span className="rounded-full bg-emerald-500/10 px-2.5 py-1 text-[9px] font-semibold text-emerald-300">Current session active</span>
                <span className="text-[9px] text-slate-600">Timeout policy: {preferences.sessionDuration === "60" ? "1 hour" : preferences.sessionDuration === "120" ? "2 hours" : preferences.sessionDuration === "480" ? "8 hours" : `${preferences.sessionDuration} minutes`}</span>
              </div>
            </div>
          </div>
          <p className="mt-3 text-[10px] text-slate-600">This timeout is a saved preference only. Actual session expiration and revocation require backend authentication support.</p>
        </div>

        <div className="mt-6 flex flex-wrap items-center justify-between gap-3 border-t border-white/[0.06] pt-5">
          <p className="text-[10px] text-slate-500">
            {settingsSaved
              ? "Your preferences have been saved."
              : "Changes are not saved until you click Save settings."}
          </p>

          <div className="flex flex-wrap gap-2">
            <button
              onClick={() => {
                setPreferences({ ...defaultPreferences });
                setSettingsSaved(false);
                setActionMessage("Default platform preferences restored. Save settings to keep them.");
              }}
              className="rounded-lg border border-white/[0.09] px-4 py-2.5 text-xs font-semibold text-slate-300 transition hover:bg-white/[0.05]"
            >
              Reset defaults
            </button>
            <button
              onClick={saveSettings}
              className="flex items-center gap-2 rounded-lg bg-blue-600 px-5 py-2.5 text-xs font-semibold text-white transition hover:bg-blue-500"
            >
              <Save size={14} /> Save settings
            </button>
          </div>
        </div>
      </section>

      <section className="mt-5 rounded-xl border border-white/[0.07] bg-[#0D1521] p-5 sm:p-6">
        <h3 className="text-sm font-semibold">
          Platform configuration roadmap
        </h3>

        <div className="mt-5 space-y-4">
          {[
            "Email and notification service integration",
            "Enforced session expiration and remote session revocation",
            "Organization onboarding API",
            "Global video storage configuration",
            "Platform API and integration settings",
          ].map((setting) => (
            <div
              key={setting}
              className="flex items-center justify-between gap-3 border-b border-white/[0.05] pb-4 last:border-0 last:pb-0"
            >
              <p className="text-xs text-slate-300">{setting}</p>
              <span className="shrink-0 rounded-full bg-amber-500/10 px-2.5 py-1 text-[9px] font-semibold text-amber-400">
                Backend integration
              </span>
            </div>
          ))}
        </div>
      </section>
    </>
  );

  // ------------------------------------------------------
  // PAGE ROUTING
  // ------------------------------------------------------

  const pageContent: Record<string, () => ReactNode> = {
    Overview: renderOverview,
    Organizations: renderOrganizations,
    Administrators: renderAdministrators,
    "Subscriptions & Billing": renderSubscriptions,
    "Platform Analytics": renderAnalytics,
    "Platform Integrations": renderIntegrations,
    "System Health": renderSystemHealth,
    "Audit Logs": renderAuditLogs,
    "Security & Access": renderSecurity,
    "Platform Settings": renderSettings,
  };

  // ------------------------------------------------------
  // MAIN JSX
  // ------------------------------------------------------

  return (
    <div className="min-h-screen bg-[#080D16] text-white">
      {sidebarOpen && (
        <button
          aria-label="Close sidebar"
          onClick={() => setSidebarOpen(false)}
          className="fixed inset-0 z-30 bg-black/60 lg:hidden"
        />
      )}

      {/* SIDEBAR */}

      <aside
        className={`fixed inset-y-0 left-0 z-40 flex w-[255px] flex-col border-r border-white/[0.07] bg-[#0B121E] transition-transform duration-300 ${
          sidebarOpen ? "translate-x-0" : "-translate-x-full"
        } lg:translate-x-0`}
      >
        <div className="flex h-[76px] items-center gap-3 border-b border-white/[0.07] px-5">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl border border-blue-400/20 bg-blue-500/10 text-blue-400">
            <ShieldCheck size={22} />
          </div>

          <div className="min-w-0">
            <h1 className="text-sm font-bold tracking-tight">
              NEXUS <span className="text-blue-400">Vision</span>
            </h1>
            <p className="mt-1 text-[8px] font-semibold tracking-[2px] text-slate-500">
              PLATFORM CONTROL
            </p>
          </div>

          <button
            onClick={() => setSidebarOpen(false)}
            className="ml-auto text-slate-500 lg:hidden"
          >
            <X size={18} />
          </button>
        </div>

        <div className="mx-4 mt-5 rounded-xl border border-blue-500/15 bg-blue-500/[0.06] p-3">
          <div className="flex items-center gap-2">
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-blue-500/15 text-blue-400">
              <Shield size={15} />
            </div>

            <div>
              <p className="text-[10px] font-bold text-blue-300">
                SUPER ADMIN
              </p>
              <p className="mt-0.5 text-[9px] text-slate-500">
                Global platform access
              </p>
            </div>
          </div>
        </div>

        <nav className="mt-6 flex-1 overflow-y-auto px-3 pb-4">
          {["PLATFORM", "MONITORING", "SECURITY", "SYSTEM"].map(
            (section) => (
              <div key={section} className="mb-5">
                <p className="mb-2 px-3 text-[9px] font-bold tracking-[1.5px] text-slate-600">
                  {section}
                </p>

                <div className="space-y-1">
                  {navigation
                    .filter((item) => item.section === section)
                    .map((item) => {
                      const Icon = item.icon;
                      const active = activePage === item.label;

                      return (
                        <button
                          key={item.label}
                          onClick={() => {
                            setActivePage(item.label);
                            setSidebarOpen(false);
                          }}
                          className={`flex w-full items-center gap-3 rounded-lg px-3 py-2.5 text-left text-xs font-medium transition ${
                            active
                              ? "border border-blue-500/15 bg-blue-500/10 text-blue-300"
                              : "text-slate-400 hover:bg-white/[0.04] hover:text-white"
                          }`}
                        >
                          <Icon
                            size={16}
                            className={
                              active ? "text-blue-400" : "text-slate-500"
                            }
                          />

                          {item.label}

                          {active && (
                            <span className="ml-auto h-1.5 w-1.5 rounded-full bg-blue-400" />
                          )}
                        </button>
                      );
                    })}
                </div>
              </div>
            )
          )}
        </nav>

        <div className="border-t border-white/[0.07] p-4">
          <div className="flex items-center gap-3">
            <div className="flex h-9 w-9 items-center justify-center rounded-full border border-blue-400/20 bg-blue-500/10 text-xs font-bold text-blue-300">
              {user?.name?.slice(0, 1).toUpperCase() || "S"}
            </div>

            <div className="min-w-0 flex-1">
              <p className="truncate text-xs font-semibold text-slate-200">
                {user?.name || "Super Admin"}
              </p>
              <p className="mt-1 text-[9px] text-slate-500">
                Platform administrator
              </p>
            </div>

            <button
              onClick={handleLogout}
              title="Logout"
              className="rounded-lg p-2 text-slate-500 transition hover:bg-red-500/10 hover:text-red-400"
            >
              <LogOut size={16} />
            </button>
          </div>
        </div>
      </aside>

      {/* MAIN CONTENT */}

      <div className="min-h-screen lg:pl-[255px]">
        <header className="sticky top-0 z-20 flex h-[76px] items-center justify-between border-b border-white/[0.07] bg-[#080D16]/95 px-4 backdrop-blur-xl sm:px-7 lg:px-9">
          <div className="flex items-center gap-3">
            <button
              onClick={() => setSidebarOpen(true)}
              className="rounded-lg p-2 text-slate-400 hover:bg-white/5 lg:hidden"
            >
              <Menu size={19} />
            </button>

            <div>
              <p className="text-xs font-semibold text-slate-200">
                {activePage}
              </p>
              <p className="mt-1 text-[9px] text-slate-600">
                NEXUS Vision / Platform / {activePage}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 sm:gap-4">
            <div className="hidden items-center gap-2 rounded-lg border border-white/[0.07] bg-white/[0.02] px-3 py-2 md:flex">
              <Command size={13} className="text-slate-500" />
              <span className="text-[10px] text-slate-500">
                Platform console
              </span>
            </div>

            {/* HELP POPOVER */}

            <div className="relative">
              <button
                title="Help"
                onClick={() => {
                  setHelpOpen((previous) => !previous);
                  setNotificationsOpen(false);
                }}
                className={`rounded-lg p-2 transition ${
                  helpOpen
                    ? "bg-blue-500/10 text-blue-400"
                    : "text-slate-500 hover:bg-white/5 hover:text-white"
                }`}
              >
                <CircleHelp size={17} />
              </button>

              {helpOpen && (
                <div className="absolute right-0 top-12 z-50 w-72 rounded-xl border border-white/[0.1] bg-[#101A29] p-4 shadow-2xl">
                  <div className="flex items-center justify-between">
                    <p className="text-xs font-semibold text-white">
                      Platform help
                    </p>
                    <button
                      onClick={() => setHelpOpen(false)}
                      className="text-slate-500 hover:text-white"
                    >
                      <X size={14} />
                    </button>
                  </div>

                  <p className="mt-2 text-[11px] leading-5 text-slate-400">
                    Use the sidebar to manage organizations, administrator
                    records, analytics, system health and platform settings.
                  </p>

                  <div className="mt-4 space-y-2">
                    <button
                      onClick={() => {
                        setActivePage("Organizations");
                        setHelpOpen(false);
                      }}
                      className="flex w-full items-center gap-2 rounded-lg bg-white/[0.03] p-3 text-left text-[11px] text-slate-300 hover:bg-white/[0.06]"
                    >
                      <Building2 size={14} className="text-blue-400" />
                      Organization management
                    </button>

                    <button
                      onClick={() => {
                        setActivePage("Audit Logs");
                        setHelpOpen(false);
                      }}
                      className="flex w-full items-center gap-2 rounded-lg bg-white/[0.03] p-3 text-left text-[11px] text-slate-300 hover:bg-white/[0.06]"
                    >
                      <ClipboardList size={14} className="text-blue-400" />
                      Audit log guide
                    </button>
                  </div>
                </div>
              )}
            </div>

            {/* NOTIFICATIONS POPOVER */}

            <div className="relative">
              <button
                title="Notifications"
                onClick={() => {
                  setNotificationsOpen((previous) => !previous);
                  setHelpOpen(false);
                }}
                className={`relative rounded-lg p-2 transition ${
                  notificationsOpen
                    ? "bg-blue-500/10 text-blue-400"
                    : "text-slate-500 hover:bg-white/5 hover:text-white"
                }`}
              >
                <Bell size={17} />

                {pendingOrganizations > 0 && (
                  <span className="absolute right-1 top-1 h-2 w-2 rounded-full bg-amber-400" />
                )}
              </button>

              {notificationsOpen && (
                <div className="absolute right-0 top-12 z-50 w-80 rounded-xl border border-white/[0.1] bg-[#101A29] p-4 shadow-2xl">
                  <div className="flex items-center justify-between">
                    <p className="text-xs font-semibold text-white">
                      Notifications
                    </p>
                    <button
                      onClick={() => setNotificationsOpen(false)}
                      className="text-slate-500 hover:text-white"
                    >
                      <X size={14} />
                    </button>
                  </div>

                  {pendingOrganizations > 0 ? (
                    <button
                      onClick={() => {
                        setActivePage("Organizations");
                        setStatusFilter("Pending");
                        setNotificationsOpen(false);
                      }}
                      className="mt-4 flex w-full gap-3 rounded-lg border border-amber-500/15 bg-amber-500/[0.05] p-3 text-left"
                    >
                      <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-amber-500/10 text-amber-400">
                        <AlertTriangle size={15} />
                      </div>

                      <div>
                        <p className="text-xs font-semibold text-amber-300">
                          Pending approvals
                        </p>
                        <p className="mt-1 text-[10px] leading-5 text-slate-400">
                          {pendingOrganizations} organization(s) are waiting
                          for approval.
                        </p>
                      </div>
                    </button>
                  ) : (
                    <div className="py-8 text-center">
                      <Check
                        size={24}
                        className="mx-auto text-emerald-400"
                      />
                      <p className="mt-3 text-xs font-semibold text-slate-300">
                        You're all caught up
                      </p>
                      <p className="mt-1 text-[10px] text-slate-500">
                        No pending organization approvals.
                      </p>
                    </div>
                  )}

                  {auditLogs.length > 0 && (
                    <button
                      onClick={() => {
                        setActivePage("Audit Logs");
                        setNotificationsOpen(false);
                      }}
                      className="mt-3 w-full rounded-lg bg-white/[0.03] p-3 text-left text-[10px] text-blue-400 hover:bg-white/[0.06]"
                    >
                      View recent platform activity
                    </button>
                  )}
                </div>
              )}
            </div>

            <div className="hidden h-7 w-px bg-white/[0.08] sm:block" />

            <div className="hidden text-right sm:block">
              <p className="text-[11px] font-semibold text-slate-200">
                {user?.name || "Super Admin"}
              </p>
              <p className="mt-1 text-[9px] text-slate-500">
                Super Administrator
              </p>
            </div>

            <div className="flex h-8 w-8 items-center justify-center rounded-full bg-blue-500/15 text-xs font-bold text-blue-300">
              {user?.name?.slice(0, 1).toUpperCase() || "S"}
            </div>
          </div>
        </header>

        <main className="mx-auto max-w-[1600px] px-4 py-7 sm:px-7 sm:py-9 lg:px-9">
          {actionMessage && (
            <div className="mb-5 flex items-center justify-between gap-3 rounded-lg border border-emerald-500/20 bg-emerald-500/[0.06] px-4 py-3">
              <div className="flex items-center gap-2 text-xs text-emerald-300">
                <Check size={15} />
                {actionMessage}
              </div>

              <button
                onClick={() => setActionMessage("")}
                className="text-emerald-400 hover:text-white"
                aria-label="Dismiss message"
              >
                <X size={15} />
              </button>
            </div>
          )}

          {pageContent[activePage]()}

          <footer className="mt-12 flex flex-wrap items-center justify-between gap-3 border-t border-white/[0.06] pt-5 text-[10px] text-slate-600">
            <p>© 2026 NEXUS Vision · Platform Administration</p>
            <p>Development environment · Frontend prototype</p>
          </footer>
        </main>
      </div>

      {/* PLATFORM INTEGRATION CONFIGURATION MODAL */}
      {integrationModal && (
        <div className="fixed inset-0 z-[60] flex items-center justify-center overflow-y-auto bg-black/75 p-4 backdrop-blur-sm">
          <form onSubmit={(event) => { event.preventDefault(); saveIntegration(); }} className="my-auto w-full max-w-[520px] rounded-2xl border border-white/[0.1] bg-[#101A29] shadow-2xl">
            <div className="flex items-center justify-between border-b border-white/[0.07] p-5"><div><h3 className="text-base font-bold">Configure {integrationModal.name}</h3><p className="mt-1 text-[11px] text-slate-500">Save the service endpoint and credential hint.</p></div><button type="button" onClick={() => setIntegrationModal(null)} className="rounded-lg p-2 text-slate-400 hover:bg-white/[0.06]"><X size={17} /></button></div>
            <div className="space-y-4 p-5"><div><label className="mb-2 block text-xs font-medium text-slate-300">Service endpoint / URL</label><input value={integrationEndpoint} onChange={(event) => setIntegrationEndpoint(event.target.value)} placeholder="https://api.example.com" className="h-11 w-full rounded-lg border border-white/[0.09] bg-[#080D16] px-3 text-xs text-white outline-none focus:border-blue-500/60" /></div>
              {integrationModal.id !== "webhooks" && <div><label className="mb-2 block text-xs font-medium text-slate-300">API key / access token</label><div className="flex gap-2"><input type={integrationShowKey ? "text" : "password"} value={integrationApiKey} onChange={(event) => setIntegrationApiKey(event.target.value)} placeholder={integrationModal.keyHint ? "Leave blank to keep existing credential" : "Enter credential (not saved in browser)"} className="h-11 min-w-0 flex-1 rounded-lg border border-white/[0.09] bg-[#080D16] px-3 text-xs text-white outline-none focus:border-blue-500/60" /><button type="button" onClick={() => setIntegrationShowKey((value) => !value)} className="rounded-lg border border-white/[0.09] px-3 text-slate-400 hover:bg-white/[0.05]"><Eye size={16} /></button></div><p className="mt-2 text-[10px] text-slate-500">For this frontend prototype, only the last four characters are represented as a hint. The entered secret is not stored.</p></div>}
              {integrationError && <p className="rounded-lg border border-red-500/20 bg-red-500/[0.06] px-3 py-2 text-[11px] text-red-300">{integrationError}</p>}
              <div className="rounded-lg border border-amber-500/15 bg-amber-500/[0.04] p-3 text-[10px] leading-5 text-slate-400">Saving configures the frontend record only. It does not contact the service or verify credentials.</div>
            </div>
            <div className="flex justify-end gap-2 border-t border-white/[0.07] p-5"><button type="button" onClick={() => setIntegrationModal(null)} className="rounded-lg border border-white/[0.09] px-4 py-2.5 text-xs font-semibold text-slate-300 hover:bg-white/[0.05]">Cancel</button><button type="submit" className="rounded-lg bg-blue-600 px-5 py-2.5 text-xs font-semibold text-white hover:bg-blue-500">Save configuration</button></div>
          </form>
        </div>
      )}

      {/* CREATE ORGANIZATION MODAL */}

      {createModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center overflow-y-auto bg-black/70 p-4 backdrop-blur-sm">
          <div className="my-auto w-full max-w-[480px] rounded-2xl border border-white/[0.1] bg-[#101A29] shadow-2xl">
            <div className="flex items-center justify-between border-b border-white/[0.07] p-5">
              <div>
                <h3 className="text-base font-bold">
                  Create organization
                </h3>
                <p className="mt-1 text-[11px] text-slate-500">
                  Register a new workspace on NEXUS Vision.
                </p>
              </div>

              <button
                onClick={() => {
                  setCreateModalOpen(false);
                  setFormError("");
                }}
                className="rounded-lg p-2 text-slate-500 hover:bg-white/5 hover:text-white"
              >
                <X size={18} />
              </button>
            </div>

            <form
              onSubmit={handleCreateOrganization}
              className="space-y-5 p-5"
            >
              <div>
                <label className="mb-2 block text-xs font-medium text-slate-300">
                  Organization name *
                </label>

                <input
                  autoFocus
                  required
                  value={organizationName}
                  onChange={(event) =>
                    setOrganizationName(event.target.value)
                  }
                  placeholder="e.g. City Police Department"
                  className="h-11 w-full rounded-lg border border-white/[0.09] bg-[#080D16] px-3 text-xs text-white outline-none placeholder:text-slate-600 focus:border-blue-500/60"
                />
              </div>

              <div>
                <label className="mb-2 block text-xs font-medium text-slate-300">
                  Administrator email *
                </label>

                <input
                  required
                  type="email"
                  value={adminEmail}
                  onChange={(event) => setAdminEmail(event.target.value)}
                  placeholder="admin@organization.com"
                  className="h-11 w-full rounded-lg border border-white/[0.09] bg-[#080D16] px-3 text-xs text-white outline-none placeholder:text-slate-600 focus:border-blue-500/60"
                />
              </div>

              <div>
                <label className="mb-2 block text-xs font-medium text-slate-300">
                  Subscription plan
                </label>

                <select
                  value={plan}
                  onChange={(event) => setPlan(event.target.value)}
                  className="h-11 w-full rounded-lg border border-white/[0.09] bg-[#080D16] px-3 text-xs text-white outline-none focus:border-blue-500/60"
                >
                  <option>Starter</option>
                  <option>Professional</option>
                  <option>Enterprise</option>
                </select>
              </div>

              {formError && (
                <div className="rounded-lg border border-red-500/20 bg-red-500/[0.06] px-3 py-2.5 text-xs text-red-300">
                  {formError}
                </div>
              )}

              <div className="rounded-lg border border-blue-500/15 bg-blue-500/[0.05] p-3">
                <p className="text-[10px] leading-5 text-slate-400">
                  The organization will be created with Pending status. A
                  Super Admin must approve it before the organization is
                  activated. Administrator invitations and account
                  provisioning require backend integration.
                </p>
              </div>

              <div className="flex justify-end gap-2 border-t border-white/[0.07] pt-4">
                <button
                  type="button"
                  onClick={() => {
                    setCreateModalOpen(false);
                    setFormError("");
                  }}
                  className="rounded-lg border border-white/[0.09] px-4 py-2.5 text-xs font-semibold text-slate-300 hover:bg-white/5"
                >
                  Cancel
                </button>

                <button
                  type="submit"
                  className="flex items-center gap-2 rounded-lg bg-blue-600 px-4 py-2.5 text-xs font-semibold text-white hover:bg-blue-500"
                >
                  <Plus size={14} /> Create organization
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ORGANIZATION DETAILS MODAL */}

      {selectedOrganization && (
        <div className="fixed inset-0 z-50 flex items-center justify-center overflow-y-auto bg-black/70 p-4 backdrop-blur-sm">
          <div className="my-auto w-full max-w-[450px] rounded-2xl border border-white/[0.1] bg-[#101A29] shadow-2xl">
            <div className="flex items-center justify-between border-b border-white/[0.07] p-5">
              <div>
                <p className="text-[10px] font-semibold uppercase tracking-wider text-blue-400">
                  Organization details
                </p>
                <h3 className="mt-2 text-base font-bold">
                  {selectedOrganization.name}
                </h3>
              </div>

              <button
                onClick={() => setSelectedOrganization(null)}
                className="rounded-lg p-2 text-slate-500 hover:bg-white/5 hover:text-white"
              >
                <X size={18} />
              </button>
            </div>

            <div className="space-y-4 p-5">
              <div className="flex items-center justify-between">
                <span className="text-xs text-slate-500">
                  Organization ID
                </span>
                <span className="text-xs text-slate-200">
                  {selectedOrganization.id}
                </span>
              </div>

              <div className="flex items-center justify-between gap-3">
                <span className="text-xs text-slate-500">
                  Administrator
                </span>
                <span className="break-all text-right text-xs text-slate-200">
                  {selectedOrganization.adminEmail}
                </span>
              </div>

              <div className="flex items-center justify-between">
                <span className="text-xs text-slate-500">
                  Subscription
                </span>
                <span className="text-xs text-slate-200">
                  {selectedOrganization.plan}
                </span>
              </div>

              <div className="flex items-center justify-between">
                <span className="text-xs text-slate-500">Users</span>
                <span className="text-xs text-slate-200">
                  {selectedOrganization.users}
                </span>
              </div>

              <div className="flex items-center justify-between">
                <span className="text-xs text-slate-500">
                  Video sources
                </span>
                <span className="text-xs text-slate-200">
                  {selectedOrganization.cameras}
                </span>
              </div>

              <div className="flex items-center justify-between">
                <span className="text-xs text-slate-500">Created</span>
                <span className="text-xs text-slate-200">
                  {selectedOrganization.createdAt}
                </span>
              </div>

              <div className="flex items-center justify-between">
                <span className="text-xs text-slate-500">
                  Current status
                </span>
                <StatusBadge status={selectedOrganization.status} />
              </div>

              <div className="border-t border-white/[0.07] pt-4">
                <p className="mb-3 text-[10px] font-semibold uppercase tracking-wider text-slate-500">
                  Organization approval and access
                </p>

                {selectedOrganization.status === "Pending" && (
                  <button
                    onClick={() =>
                      updateOrganizationStatus(
                        selectedOrganization.id,
                        "Active"
                      )
                    }
                    className="mb-3 flex w-full items-center justify-center gap-2 rounded-lg bg-emerald-600 py-2.5 text-xs font-semibold text-white transition hover:bg-emerald-500"
                  >
                    <Check size={15} /> Approve organization
                  </button>
                )}

                {selectedOrganization.status === "Active" && (
                  <button
                    onClick={() =>
                      updateOrganizationStatus(
                        selectedOrganization.id,
                        "Suspended"
                      )
                    }
                    className="mb-3 flex w-full items-center justify-center gap-2 rounded-lg border border-red-500/20 bg-red-500/10 py-2.5 text-xs font-semibold text-red-300 transition hover:bg-red-500/20"
                  >
                    <Shield size={15} /> Suspend organization
                  </button>
                )}

                {selectedOrganization.status === "Suspended" && (
                  <button
                    onClick={() =>
                      updateOrganizationStatus(
                        selectedOrganization.id,
                        "Active"
                      )
                    }
                    className="mb-3 flex w-full items-center justify-center gap-2 rounded-lg bg-emerald-600 py-2.5 text-xs font-semibold text-white transition hover:bg-emerald-500"
                  >
                    <Check size={15} /> Reactivate organization
                  </button>
                )}

                <button
                  onClick={() =>
                    updateOrganizationStatus(
                      selectedOrganization.id,
                      "Pending"
                    )
                  }
                  disabled={selectedOrganization.status === "Pending"}
                  className="w-full rounded-lg border border-white/[0.09] px-3 py-2.5 text-xs font-semibold text-slate-300 transition hover:bg-white/5 disabled:cursor-not-allowed disabled:opacity-40"
                >
                  Move to Pending review
                </button>
              </div>

              <div className="border-t border-white/[0.07] pt-4">
                <p className="mb-3 text-[10px] font-semibold uppercase tracking-wider text-red-400">
                  Danger zone
                </p>

                <button
                  onClick={() =>
                    handleDeleteOrganization(selectedOrganization)
                  }
                  className="flex w-full items-center justify-center gap-2 rounded-lg border border-red-500/25 bg-red-500/[0.06] py-2.5 text-xs font-semibold text-red-300 transition hover:bg-red-500/15"
                >
                  <X size={15} /> Delete organization
                </button>

                <p className="mt-2 text-[10px] leading-5 text-slate-600">
                  Deleting removes this organization from the current demo
                  records. This cannot be undone.
                </p>
              </div>
            </div>

            <div className="border-t border-white/[0.07] p-5">
              <button
                onClick={() => setSelectedOrganization(null)}
                className="w-full rounded-lg bg-blue-600 py-2.5 text-xs font-semibold text-white hover:bg-blue-500"
              >
                Done
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ADD / EDIT ADMINISTRATOR MODAL */}

      {adminModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center overflow-y-auto bg-black/70 p-4 backdrop-blur-sm">
          <div className="my-auto w-full max-w-[500px] rounded-2xl border border-white/[0.1] bg-[#101A29] shadow-2xl">
            <div className="flex items-center justify-between border-b border-white/[0.07] p-5">
              <div>
                <p className="text-[10px] font-semibold uppercase tracking-wider text-blue-400">
                  Access management
                </p>
                <h3 className="mt-2 text-base font-bold">
                  {editingAdmin ? "Edit administrator" : adminInviteMode ? "Invite administrator" : "Add administrator"}
                </h3>
                <p className="mt-1 text-[11px] text-slate-500">
                  {adminInviteMode ? "Prepare an administrator invitation draft." : "Manage a local demo contact record."}
                </p>
              </div>
              <button
                onClick={() => {
                  setAdminModalOpen(false);
                  setEditingAdmin(null);
                  setAdminFormError("");
                  setAdminInviteMode(false);
                }}
                className="rounded-lg p-2 text-slate-500 hover:bg-white/5 hover:text-white"
              >
                <X size={18} />
              </button>
            </div>

            <form onSubmit={saveAdministrator} className="space-y-4 p-5">
              <div>
                <label className="mb-2 block text-xs font-medium text-slate-300">
                  Full name *
                </label>
                <input
                  autoFocus
                  required
                  value={adminName}
                  onChange={(event) => setAdminName(event.target.value)}
                  placeholder="e.g. Alex Morgan"
                  className="h-11 w-full rounded-lg border border-white/[0.09] bg-[#080D16] px-3 text-xs text-white outline-none placeholder:text-slate-600 focus:border-blue-500/60"
                />
              </div>

              <div>
                <label className="mb-2 block text-xs font-medium text-slate-300">
                  Email address *
                </label>
                <input
                  required
                  type="email"
                  value={adminEmailInput}
                  onChange={(event) => setAdminEmailInput(event.target.value)}
                  placeholder="admin@organization.com"
                  className="h-11 w-full rounded-lg border border-white/[0.09] bg-[#080D16] px-3 text-xs text-white outline-none placeholder:text-slate-600 focus:border-blue-500/60"
                />
              </div>

              <div>
                <label className="mb-2 block text-xs font-medium text-slate-300">
                  Organization
                </label>
                <select
                  value={adminOrganizationId}
                  onChange={(event) => setAdminOrganizationId(event.target.value)}
                  className="h-11 w-full rounded-lg border border-white/[0.09] bg-[#080D16] px-3 text-xs text-white outline-none focus:border-blue-500/60"
                >
                  <option value="">Unassigned</option>
                  {organizations.map((organization) => (
                    <option key={organization.id} value={organization.id}>
                      {organization.name}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="mb-2 block text-xs font-medium text-slate-300">
                  Access role *
                </label>
                <select
                  value={adminRole}
                  onChange={(event) => setAdminRole(event.target.value)}
                  className="h-11 w-full rounded-lg border border-white/[0.09] bg-[#080D16] px-3 text-xs text-white outline-none focus:border-blue-500/60"
                >
                  {!platformRoles.some((role) => role.name === adminRole) && (
                    <option value={adminRole}>{adminRole} (legacy assignment)</option>
                  )}
                  {platformRoles.map((role) => (
                    <option key={role.id} value={role.name}>{role.name}</option>
                  ))}
                </select>
              </div>

              <div>
                <label className="mb-2 block text-xs font-medium text-slate-300">
                  Record status
                </label>
                <select
                  value={adminStatus}
                  onChange={(event) =>
                    setAdminStatus(event.target.value as AdministratorStatus)
                  }
                  className="h-11 w-full rounded-lg border border-white/[0.09] bg-[#080D16] px-3 text-xs text-white outline-none focus:border-blue-500/60"
                >
                  <option value="Active">Active</option>
                  <option value="Pending">Pending</option>
                  <option value="Suspended">Suspended</option>
                </select>
              </div>

              {adminFormError && (
                <div className="rounded-lg border border-red-500/20 bg-red-500/[0.06] px-3 py-2.5 text-xs text-red-300">
                  {adminFormError}
                </div>
              )}

              <div className="rounded-lg border border-amber-500/15 bg-amber-500/[0.04] p-3">
                <p className="text-[10px] leading-5 text-amber-200/80">
                  {adminInviteMode ? "This creates a pending invitation record in this browser only. No email is sent and no login account is provisioned." : "Saving changes updates only this browser's demo directory. It does not create or modify a real user account."}
                </p>
              </div>

              <div className="flex justify-end gap-2 border-t border-white/[0.07] pt-4">
                <button
                  type="button"
                  onClick={() => {
                    setAdminModalOpen(false);
                    setEditingAdmin(null);
                    setAdminFormError("");
                    setAdminInviteMode(false);
                  }}
                  className="rounded-lg border border-white/[0.09] px-4 py-2.5 text-xs font-semibold text-slate-300 hover:bg-white/5"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="flex items-center gap-2 rounded-lg bg-blue-600 px-4 py-2.5 text-xs font-semibold text-white hover:bg-blue-500"
                >
                  <Save size={14} />
                  {editingAdmin ? "Save changes" : adminInviteMode ? "Create invitation draft" : "Create record"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ADMINISTRATOR DETAILS MODAL */}

      {selectedAdmin && (
        <div className="fixed inset-0 z-50 flex items-center justify-center overflow-y-auto bg-black/70 p-4 backdrop-blur-sm">
          <div className="my-auto w-full max-w-[460px] rounded-2xl border border-white/[0.1] bg-[#101A29] shadow-2xl">
            <div className="flex items-center justify-between border-b border-white/[0.07] p-5">
              <div>
                <p className="text-[10px] font-semibold uppercase tracking-wider text-blue-400">
                  Administrator record · {selectedAdmin.id}
                </p>
                <h3 className="mt-2 text-base font-bold">
                  {selectedAdmin.name}
                </h3>
              </div>
              <button
                onClick={() => setSelectedAdmin(null)}
                className="rounded-lg p-2 text-slate-500 hover:bg-white/5 hover:text-white"
              >
                <X size={18} />
              </button>
            </div>

            <div className="space-y-5 p-5">
              <div className="flex items-center gap-3">
                <div className="flex h-12 w-12 items-center justify-center rounded-full bg-violet-500/10 text-lg font-bold text-violet-300">
                  {selectedAdmin.name.slice(0, 1).toUpperCase()}
                </div>
                <div className="min-w-0">
                  <p className="break-all text-sm font-semibold text-white">
                    {selectedAdmin.email}
                  </p>
                  <p className="mt-1 text-[10px] text-slate-500">
                    {selectedAdmin.role}
                  </p>
                </div>
              </div>

              <div className="space-y-3 rounded-xl border border-white/[0.06] bg-white/[0.02] p-4">
                {[
                  ["Administrator ID", selectedAdmin.id],
                  [
                    "Organization",
                    organizations.find((org) => org.id === selectedAdmin.organizationId)?.name ||
                      "Unassigned",
                  ],
                  ["Organization ID", selectedAdmin.organizationId || "—"],
                  ["Access role", selectedAdmin.role],
                  ["Created", selectedAdmin.createdAt],
                  ["Last active", selectedAdmin.lastActive],
                ].map(([label, value]) => (
                  <div key={label} className="flex justify-between gap-3">
                    <span className="text-xs text-slate-500">{label}</span>
                    <span className="break-all text-right text-xs text-slate-200">
                      {value}
                    </span>
                  </div>
                ))}
                <div className="flex items-center justify-between">
                  <span className="text-xs text-slate-500">Record status</span>
                  <StatusBadge status={selectedAdmin.status} />
                </div>
              </div>

              <div className="rounded-lg border border-amber-500/15 bg-amber-500/[0.04] p-3">
                <p className="text-[10px] leading-5 text-amber-200/80">
                  This is a locally stored demo contact record, not a provisioned login account. Account creation, invitations, authentication and real access enforcement require backend integration.
                </p>
              </div>

              <div className="grid grid-cols-2 gap-2">
                <button
                  onClick={() => {
                    setSelectedAdmin(null);
                    openAdminModal(selectedAdmin);
                  }}
                  className="flex items-center justify-center gap-2 rounded-lg border border-white/[0.09] py-2.5 text-xs font-semibold text-slate-200 hover:bg-white/5"
                >
                  <Settings size={14} /> Edit record
                </button>
                <button
                  onClick={() =>
                    updateAdministratorStatus(
                      selectedAdmin,
                      selectedAdmin.status === "Active" ? "Suspended" : "Active"
                    )
                  }
                  className="flex items-center justify-center gap-2 rounded-lg bg-blue-600 py-2.5 text-xs font-semibold text-white hover:bg-blue-500"
                >
                  <Shield size={14} />
                  {selectedAdmin.status === "Active" ? "Suspend" : "Activate"}
                </button>
              </div>

              <button
                onClick={() => requestAdministratorPasswordReset(selectedAdmin)}
                className="flex w-full items-center justify-center gap-2 rounded-lg border border-amber-500/25 bg-amber-500/[0.06] py-2.5 text-xs font-semibold text-amber-200 hover:bg-amber-500/10"
              >
                <Lock size={14} /> Record password-reset request
              </button>
              <p className="text-center text-[10px] leading-4 text-slate-500">
                Demo only: this records the request in the audit log. A real reset email requires an authentication backend.
              </p>
              <button
                onClick={() => deleteAdministrator(selectedAdmin)}
                className="flex w-full items-center justify-center gap-2 rounded-lg border border-red-500/25 bg-red-500/[0.06] py-2.5 text-xs font-semibold text-red-300 hover:bg-red-500/15"
              >
                <Trash2 size={14} /> Delete contact record
              </button>
              <button
                onClick={() => setSelectedAdmin(null)}
                className="w-full rounded-lg bg-white/[0.05] py-2.5 text-xs font-semibold text-slate-300 hover:bg-white/[0.08]"
              >
                Close details
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
