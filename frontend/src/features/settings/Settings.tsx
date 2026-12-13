
import { useEffect, useMemo, useState, type FormEvent } from "react";
import {
  Activity,
  Bell,
  Check,
  ChevronRight,
  Clock3,
  Database,
  Globe,
  RotateCcw,
  Save,
  Settings2,
  Shield,
  SlidersHorizontal,
  User,
  Volume2,
  Wifi,
  Building2,
  CreditCard,
  Users,
  Server,
  Layers3,
  CalendarDays,
  Lock,
} from "lucide-react";
import { getCurrentUser } from "../../auth/auth";

type SettingsSection =
  | "Workspace"
  | "Platform"
  | "Organizations"
  | "Notifications"
  | "Security"
  | "Global Security"
  | "Monitoring"
  | "Subscription & Validity"
  | "Subscription & Plans"
  | "System";

type AppSettings = {
  workspace: {
    name: string;
    description: string;
    timezone: string;
  };
  platform: {
    name: string;
    supportEmail: string;
    defaultTimezone: string;
    maintenanceMode: boolean;
  };
  organizations: {
    allowRegistration: boolean;
    requireApproval: boolean;
    defaultStatus: string;
    defaultUserLimit: number;
    defaultCameraLimit: number;
  };
  notifications: {
    alerts: boolean;
    incidents: boolean;
    system: boolean;
    workflow: boolean;
    sound: boolean;
  };
  security: {
    sessionTimeout: string;
    requireConfirmation: boolean;
    logActivity: boolean;
  };
  globalSecurity: {
    enforceSessionTimeout: boolean;
    requireStrongPasswords: boolean;
    enforceTwoFactor: boolean;
    auditAllActions: boolean;
  };
  monitoring: {
    defaultView: string;
    detectionConfidence: number;
    autoStart: boolean;
    audioAnalysis: boolean;
    saveSnapshots: boolean;
  };
};

const STORAGE_KEY = "nexus-app-settings";

const DEFAULT_SETTINGS: AppSettings = {
  workspace: {
    name: "Police Operations",
    description: "Primary workspace for NEXUS Vision.",
    timezone: "Asia/Kolkata",
  },
  platform: {
    name: "NEXUS Vision",
    supportEmail: "support@nexus.com",
    defaultTimezone: "Asia/Kolkata",
    maintenanceMode: false,
  },
  organizations: {
    allowRegistration: false,
    requireApproval: true,
    defaultStatus: "active",
    defaultUserLimit: 25,
    defaultCameraLimit: 50,
  },
  notifications: {
    alerts: true,
    incidents: true,
    system: true,
    workflow: true,
    sound: false,
  },
  security: {
    sessionTimeout: "30",
    requireConfirmation: true,
    logActivity: true,
  },
  globalSecurity: {
    enforceSessionTimeout: true,
    requireStrongPasswords: true,
    enforceTwoFactor: false,
    auditAllActions: true,
  },
  monitoring: {
    defaultView: "Grid",
    detectionConfidence: 75,
    autoStart: false,
    audioAnalysis: true,
    saveSnapshots: true,
  },
};

function loadSettings(): AppSettings {
  try {
    const saved = localStorage.getItem(STORAGE_KEY);

    if (!saved) return DEFAULT_SETTINGS;

    const parsed = JSON.parse(saved);

    return {
      workspace: {
        ...DEFAULT_SETTINGS.workspace,
        ...parsed.workspace,
      },
      platform: {
        ...DEFAULT_SETTINGS.platform,
        ...parsed.platform,
      },
      organizations: {
        ...DEFAULT_SETTINGS.organizations,
        ...parsed.organizations,
      },
      notifications: {
        ...DEFAULT_SETTINGS.notifications,
        ...parsed.notifications,
      },
      security: {
        ...DEFAULT_SETTINGS.security,
        ...parsed.security,
      },
      globalSecurity: {
        ...DEFAULT_SETTINGS.globalSecurity,
        ...parsed.globalSecurity,
      },
      monitoring: {
        ...DEFAULT_SETTINGS.monitoring,
        ...parsed.monitoring,
      },
    };
  } catch {
    return DEFAULT_SETTINGS;
  }
}

function Toggle({
  checked,
  onChange,
  disabled = false,
}: {
  checked: boolean;
  onChange: (value: boolean) => void;
  disabled?: boolean;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      disabled={disabled}
      onClick={() => onChange(!checked)}
      className={`relative h-6 w-11 shrink-0 rounded-full transition-colors ${
        checked ? "bg-blue-600" : "bg-slate-700"
      } ${disabled ? "cursor-not-allowed opacity-50" : ""}`}
    >
      <span
        className={`absolute top-1 h-4 w-4 rounded-full bg-white transition-transform ${
          checked ? "translate-x-6" : "translate-x-1"
        }`}
      />
    </button>
  );
}

function SettingRow({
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
    <div className="flex items-center justify-between gap-5 border-b border-white/[0.06] py-4 last:border-0">
      <div className="min-w-0">
        <p className="text-sm font-medium text-slate-200">{title}</p>
        <p className="mt-1 text-xs leading-relaxed text-slate-500">
          {description}
        </p>
      </div>
      <Toggle checked={checked} onChange={onChange} />
    </div>
  );
}

function SectionHeading({
  title,
  description,
}: {
  title: string;
  description: string;
}) {
  return (
    <div className="mb-5">
      <h3 className="text-sm font-semibold text-white">{title}</h3>
      <p className="mt-1 text-xs text-slate-500">{description}</p>
    </div>
  );
}

function SettingsCard({ children }: { children: React.ReactNode }) {
  return (
    <section className="rounded-xl border border-white/[0.07] bg-[#0D131D] p-5 md:p-6">
      {children}
    </section>
  );
}

function InfoRow({
  label,
  value,
  description,
}: {
  label: string;
  value: string;
  description?: string;
}) {
  return (
    <div className="flex items-center justify-between gap-4 border-b border-white/[0.06] py-4 last:border-0">
      <div>
        <p className="text-xs font-medium text-slate-300">{label}</p>
        {description && (
          <p className="mt-1 text-[10px] text-slate-500">{description}</p>
        )}
      </div>
      <span className="text-xs font-semibold text-slate-200">{value}</span>
    </div>
  );
}

export default function Settings() {
  const currentUser = getCurrentUser();
  const isSuperAdmin = currentUser?.role === "super_admin";
  const isOrganizationAdmin = currentUser?.role === "organization_admin";

  const sections = useMemo(() => {
    if (isSuperAdmin) {
      return [
        {
          name: "Platform" as const,
          description: "Global platform identity and preferences",
          icon: Globe,
        },
        {
          name: "Organizations" as const,
          description: "Organization registration and defaults",
          icon: Building2,
        },
        {
          name: "Notifications" as const,
          description: "Platform-wide notification preferences",
          icon: Bell,
        },
        {
          name: "Global Security" as const,
          description: "Platform-wide security policies",
          icon: Shield,
        },
        {
          name: "Subscription & Plans" as const,
          description: "Plan defaults and subscription policies",
          icon: CreditCard,
        },
        {
          name: "System" as const,
          description: "Application and browser information",
          icon: Database,
        },
      ];
    }

    if (isOrganizationAdmin) {
      return [
        {
          name: "Workspace" as const,
          description: "Organization identity and regional preferences",
          icon: User,
        },
        {
          name: "Notifications" as const,
          description: "Manage alerts and notification preferences",
          icon: Bell,
        },
        {
          name: "Security" as const,
          description: "Organization session preferences",
          icon: Shield,
        },
        {
          name: "Monitoring" as const,
          description: "Configure monitoring defaults",
          icon: Activity,
        },
        {
          name: "Subscription & Validity" as const,
          description: "View organization plan and validity",
          icon: CalendarDays,
        },
        {
          name: "System" as const,
          description: "Application and local storage information",
          icon: Database,
        },
      ];
    }

    return [
      {
        name: "Notifications" as const,
        description: "Manage notification preferences",
        icon: Bell,
      },
      {
        name: "System" as const,
        description: "Application and local storage information",
        icon: Database,
      },
    ];
  }, [isSuperAdmin, isOrganizationAdmin]);

  const [settings, setSettings] = useState<AppSettings>(loadSettings);
  const [activeSection, setActiveSection] =
    useState<SettingsSection>(isSuperAdmin ? "Platform" : isOrganizationAdmin ? "Workspace" : "Notifications");
  const [saveMessage, setSaveMessage] = useState("");
  const [saved, setSaved] = useState(true);

  useEffect(() => {
    if (!saveMessage) return;

    const timer = window.setTimeout(() => {
      setSaveMessage("");
    }, 3000);

    return () => window.clearTimeout(timer);
  }, [saveMessage]);

  const storageUsage = useMemo(() => {
    try {
      let total = 0;

      for (let i = 0; i < localStorage.length; i++) {
        const key = localStorage.key(i);
        if (!key) continue;

        const value = localStorage.getItem(key) ?? "";
        total += (key.length + value.length) * 2;
      }

      if (total < 1024) return `${total} B`;
      if (total < 1024 * 1024) return `${(total / 1024).toFixed(1)} KB`;

      return `${(total / (1024 * 1024)).toFixed(2)} MB`;
    } catch {
      return "Unavailable";
    }
  }, [saveMessage]);

  const currentSection = sections.find(
    (section) => section.name === activeSection
  );

  const updateSettings = <K extends keyof AppSettings>(
    section: K,
    values: Partial<AppSettings[K]>
  ) => {
    setSettings((previous) => ({
      ...previous,
      [section]: {
        ...previous[section],
        ...values,
      },
    }));

    setSaved(false);
    setSaveMessage("");
  };

  const handleSave = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();

    if (isOrganizationAdmin && !settings.workspace.name.trim()) {
      setSaveMessage("Workspace name cannot be empty.");
      return;
    }

    if (isSuperAdmin && !settings.platform.name.trim()) {
      setSaveMessage("Platform name cannot be empty.");
      return;
    }

    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(settings));
      setSaved(true);
      setSaveMessage("Settings saved successfully.");
    } catch {
      setSaveMessage("Unable to save settings. Check browser storage.");
    }
  };

  const handleReset = () => {
    const confirmed = window.confirm(
      "Reset settings to their default values?"
    );

    if (!confirmed) return;

    setSettings(DEFAULT_SETTINGS);

    try {
      localStorage.removeItem(STORAGE_KEY);
      setSaved(true);
      setSaveMessage("Settings restored to defaults.");
    } catch {
      setSaved(false);
      setSaveMessage("Unable to reset settings.");
    }
  };

  const renderWorkspace = () => (
    <>
      <SettingsCard>
        <SectionHeading
          title="Workspace information"
          description="Manage the identity and basic information of your organization."
        />

        <div className="space-y-5">
          <div>
            <label className="mb-2 block text-xs font-medium text-slate-300">
              Workspace name
            </label>
            <input
              value={settings.workspace.name}
              onChange={(e) =>
                updateSettings("workspace", { name: e.target.value })
              }
              placeholder="Enter workspace name"
              className="w-full rounded-lg border border-white/[0.08] bg-[#090D14] px-3 py-3 text-sm text-white outline-none focus:border-blue-500/50"
            />
          </div>

          <div>
            <label className="mb-2 block text-xs font-medium text-slate-300">
              Description
            </label>
            <textarea
              rows={3}
              value={settings.workspace.description}
              onChange={(e) =>
                updateSettings("workspace", {
                  description: e.target.value,
                })
              }
              className="w-full resize-none rounded-lg border border-white/[0.08] bg-[#090D14] px-3 py-3 text-sm text-white outline-none focus:border-blue-500/50"
            />
          </div>

          <div>
            <label className="mb-2 block text-xs font-medium text-slate-300">
              Timezone
            </label>
            <select
              value={settings.workspace.timezone}
              onChange={(e) =>
                updateSettings("workspace", { timezone: e.target.value })
              }
              className="w-full rounded-lg border border-white/[0.08] bg-[#090D14] px-3 py-3 text-sm text-slate-200 outline-none focus:border-blue-500/50"
            >
              <option value="Asia/Kolkata">India Standard Time (IST)</option>
              <option value="UTC">UTC</option>
              <option value="America/New_York">Eastern Time</option>
              <option value="Europe/London">London Time</option>
              <option value="Asia/Dubai">Gulf Standard Time</option>
              <option value="Asia/Singapore">Singapore Time</option>
            </select>
          </div>
        </div>
      </SettingsCard>

      <SettingsCard>
        <SectionHeading
          title="Workspace status"
          description="Current organization workspace configuration."
        />
        <div className="grid gap-4 sm:grid-cols-2">
          <div className="rounded-lg border border-white/[0.06] bg-white/[0.02] p-4">
            <p className="text-[10px] uppercase tracking-wider text-slate-500">
              Workspace
            </p>
            <p className="mt-2 truncate text-sm font-semibold text-slate-200">
              {settings.workspace.name || "Unnamed workspace"}
            </p>
          </div>
          <div className="rounded-lg border border-white/[0.06] bg-white/[0.02] p-4">
            <p className="text-[10px] uppercase tracking-wider text-slate-500">
              Timezone
            </p>
            <p className="mt-2 text-sm font-semibold text-slate-200">
              {settings.workspace.timezone}
            </p>
          </div>
        </div>
      </SettingsCard>
    </>
  );

  const renderNotifications = () => (
    <>
      <SettingsCard>
        <SectionHeading
          title="Notification preferences"
          description="Choose which application events should generate notifications."
        />
        <SettingRow
          title="Alert notifications"
          description="Receive notifications when a detection alert is generated."
          checked={settings.notifications.alerts}
          onChange={(value) =>
            updateSettings("notifications", { alerts: value })
          }
        />
        <SettingRow
          title="Incident notifications"
          description="Receive updates when incidents are created or modified."
          checked={settings.notifications.incidents}
          onChange={(value) =>
            updateSettings("notifications", { incidents: value })
          }
        />
        <SettingRow
          title="System notifications"
          description="Receive application and system status notifications."
          checked={settings.notifications.system}
          onChange={(value) =>
            updateSettings("notifications", { system: value })
          }
        />
        <SettingRow
          title="Workflow notifications"
          description="Receive updates about workflow execution and failures."
          checked={settings.notifications.workflow}
          onChange={(value) =>
            updateSettings("notifications", { workflow: value })
          }
        />
      </SettingsCard>

      <SettingsCard>
        <SectionHeading
          title="Sound preferences"
          description="Control audio feedback from the application."
        />
        <SettingRow
          title="Notification sounds"
          description="Enable sound feedback for supported notifications."
          checked={settings.notifications.sound}
          onChange={(value) =>
            updateSettings("notifications", { sound: value })
          }
        />
        <div className="mt-3 flex items-start gap-2 rounded-lg bg-white/[0.025] p-3 text-[11px] leading-relaxed text-slate-500">
          <Volume2 size={15} className="mt-0.5 shrink-0" />
          Sound preferences are stored locally. Actual notification delivery
          requires notification-service integration.
        </div>
      </SettingsCard>
    </>
  );

  const renderSecurity = () => (
    <>
      <SettingsCard>
        <SectionHeading
          title="Session preferences"
          description="Configure the preferred session timeout for the application."
        />
        <label className="mb-2 block text-xs font-medium text-slate-300">
          Preferred session timeout
        </label>
        <select
          value={settings.security.sessionTimeout}
          onChange={(e) =>
            updateSettings("security", { sessionTimeout: e.target.value })
          }
          className="w-full rounded-lg border border-white/[0.08] bg-[#090D14] px-3 py-3 text-sm text-slate-200 outline-none focus:border-blue-500/50"
        >
          <option value="15">15 minutes</option>
          <option value="30">30 minutes</option>
          <option value="60">1 hour</option>
          <option value="120">2 hours</option>
          <option value="480">8 hours</option>
        </select>
        <p className="mt-2 text-[10px] text-slate-600">
          This is a saved preference only. Authentication and session
          enforcement must be implemented by the backend.
        </p>
      </SettingsCard>

      <SettingsCard>
        <SectionHeading
          title="Security preferences"
          description="Choose additional safeguards for application workflows."
        />
        <SettingRow
          title="Require confirmation for destructive actions"
          description="Prefer confirmation before deleting or clearing important records."
          checked={settings.security.requireConfirmation}
          onChange={(value) =>
            updateSettings("security", { requireConfirmation: value })
          }
        />
        <SettingRow
          title="Activity logging preference"
          description="Enable the preference to record supported user actions."
          checked={settings.security.logActivity}
          onChange={(value) =>
            updateSettings("security", { logActivity: value })
          }
        />
      </SettingsCard>
    </>
  );

  const renderPlatform = () => (
    <>
      <SettingsCard>
        <SectionHeading
          title="Platform identity"
          description="Configure the global identity of the NEXUS Vision platform."
        />
        <div className="space-y-5">
          <div>
            <label className="mb-2 block text-xs font-medium text-slate-300">
              Platform name
            </label>
            <input
              value={settings.platform.name}
              onChange={(e) =>
                updateSettings("platform", { name: e.target.value })
              }
              className="w-full rounded-lg border border-white/[0.08] bg-[#090D14] px-3 py-3 text-sm text-white outline-none focus:border-blue-500/50"
            />
          </div>
          <div>
            <label className="mb-2 block text-xs font-medium text-slate-300">
              Support email
            </label>
            <input
              type="email"
              value={settings.platform.supportEmail}
              onChange={(e) =>
                updateSettings("platform", {
                  supportEmail: e.target.value,
                })
              }
              className="w-full rounded-lg border border-white/[0.08] bg-[#090D14] px-3 py-3 text-sm text-white outline-none focus:border-blue-500/50"
            />
          </div>
          <div>
            <label className="mb-2 block text-xs font-medium text-slate-300">
              Default platform timezone
            </label>
            <select
              value={settings.platform.defaultTimezone}
              onChange={(e) =>
                updateSettings("platform", {
                  defaultTimezone: e.target.value,
                })
              }
              className="w-full rounded-lg border border-white/[0.08] bg-[#090D14] px-3 py-3 text-sm text-slate-200 outline-none focus:border-blue-500/50"
            >
              <option value="Asia/Kolkata">India Standard Time</option>
              <option value="UTC">UTC</option>
              <option value="Europe/London">London</option>
              <option value="America/New_York">Eastern Time</option>
            </select>
          </div>
        </div>
      </SettingsCard>

      <SettingsCard>
        <SectionHeading
          title="Platform operations"
          description="Global application operation preferences."
        />
        <SettingRow
          title="Maintenance mode"
          description="Save a maintenance-mode preference for future platform-wide enforcement."
          checked={settings.platform.maintenanceMode}
          onChange={(value) =>
            updateSettings("platform", { maintenanceMode: value })
          }
        />
        <p className="mt-3 rounded-lg bg-amber-500/[0.06] p-3 text-[11px] leading-relaxed text-amber-400">
          This is currently a frontend preference. It does not block user
          access until connected to backend enforcement.
        </p>
      </SettingsCard>
    </>
  );

  const renderOrganizations = () => (
    <>
      <SettingsCard>
        <SectionHeading
          title="Organization registration"
          description="Configure how new organizations should be onboarded."
        />
        <SettingRow
          title="Allow organization registration"
          description="Allow new organizations to submit registration requests."
          checked={settings.organizations.allowRegistration}
          onChange={(value) =>
            updateSettings("organizations", { allowRegistration: value })
          }
        />
        <SettingRow
          title="Require manual approval"
          description="New organizations must be approved by a Super Admin."
          checked={settings.organizations.requireApproval}
          onChange={(value) =>
            updateSettings("organizations", { requireApproval: value })
          }
        />
        <div className="mt-4">
          <label className="mb-2 block text-xs font-medium text-slate-300">
            Default organization status
          </label>
          <select
            value={settings.organizations.defaultStatus}
            onChange={(e) =>
              updateSettings("organizations", {
                defaultStatus: e.target.value,
              })
            }
            className="w-full rounded-lg border border-white/[0.08] bg-[#090D14] px-3 py-3 text-sm text-slate-200 outline-none focus:border-blue-500/50"
          >
            <option value="active">Active</option>
            <option value="pending">Pending approval</option>
            <option value="suspended">Suspended</option>
          </select>
        </div>
      </SettingsCard>

      <SettingsCard>
        <SectionHeading
          title="Default organization limits"
          description="Suggested limits for newly created organizations."
        />
        <div className="grid gap-5 sm:grid-cols-2">
          <div>
            <label className="mb-2 block text-xs font-medium text-slate-300">
              Default user limit
            </label>
            <input
              type="number"
              min="1"
              value={settings.organizations.defaultUserLimit}
              onChange={(e) =>
                updateSettings("organizations", {
                  defaultUserLimit: Math.max(1, Number(e.target.value)),
                })
              }
              className="w-full rounded-lg border border-white/[0.08] bg-[#090D14] px-3 py-3 text-sm text-white outline-none focus:border-blue-500/50"
            />
          </div>
          <div>
            <label className="mb-2 block text-xs font-medium text-slate-300">
              Default camera limit
            </label>
            <input
              type="number"
              min="1"
              value={settings.organizations.defaultCameraLimit}
              onChange={(e) =>
                updateSettings("organizations", {
                  defaultCameraLimit: Math.max(1, Number(e.target.value)),
                })
              }
              className="w-full rounded-lg border border-white/[0.08] bg-[#090D14] px-3 py-3 text-sm text-white outline-none focus:border-blue-500/50"
            />
          </div>
        </div>
        <p className="mt-3 text-[10px] text-slate-500">
          These values are saved as defaults only. They do not update existing
          organization records until backend integration is implemented.
        </p>
      </SettingsCard>
    </>
  );

  const renderGlobalSecurity = () => (
    <>
      <SettingsCard>
        <SectionHeading
          title="Global security policies"
          description="Set the platform-wide security policy preferences."
        />
        <SettingRow
          title="Enforce session timeout"
          description="Require platform sessions to follow the configured timeout."
          checked={settings.globalSecurity.enforceSessionTimeout}
          onChange={(value) =>
            updateSettings("globalSecurity", {
              enforceSessionTimeout: value,
            })
          }
        />
        <SettingRow
          title="Require strong passwords"
          description="Set a platform-wide strong password policy."
          checked={settings.globalSecurity.requireStrongPasswords}
          onChange={(value) =>
            updateSettings("globalSecurity", {
              requireStrongPasswords: value,
            })
          }
        />
        <SettingRow
          title="Require two-factor authentication"
          description="Prefer mandatory two-factor authentication for platform users."
          checked={settings.globalSecurity.enforceTwoFactor}
          onChange={(value) =>
            updateSettings("globalSecurity", {
              enforceTwoFactor: value,
            })
          }
        />
        <SettingRow
          title="Audit all actions"
          description="Set the preference to audit supported platform actions."
          checked={settings.globalSecurity.auditAllActions}
          onChange={(value) =>
            updateSettings("globalSecurity", {
              auditAllActions: value,
            })
          }
        />
      </SettingsCard>
      <SettingsCard>
        <SectionHeading
          title="Security scope"
          description="These policies are intended to apply across the platform."
        />
        <InfoRow
          label="Administrator"
          value="Super Admin"
          description="Only the platform administrator should manage global policies."
        />
        <InfoRow
          label="Enforcement"
          value="Backend required"
          description="Saved preferences are not security enforcement."
        />
      </SettingsCard>
    </>
  );

  const renderMonitoring = () => (
    <>
      <SettingsCard>
        <SectionHeading
          title="Monitoring defaults"
          description="Choose the default behavior for video and audio monitoring."
        />
        <div className="mb-5">
          <label className="mb-2 block text-xs font-medium text-slate-300">
            Default camera layout
          </label>
          <select
            value={settings.monitoring.defaultView}
            onChange={(e) =>
              updateSettings("monitoring", { defaultView: e.target.value })
            }
            className="w-full rounded-lg border border-white/[0.08] bg-[#090D14] px-3 py-3 text-sm text-slate-200 outline-none focus:border-blue-500/50"
          >
            <option value="Grid">Grid view</option>
            <option value="List">List view</option>
            <option value="Single">Single camera view</option>
          </select>
        </div>
        <div>
          <div className="mb-3 flex items-center justify-between">
            <label className="text-xs font-medium text-slate-300">
              Detection confidence threshold
            </label>
            <span className="rounded-md bg-blue-500/10 px-2 py-1 text-xs font-semibold text-blue-400">
              {settings.monitoring.detectionConfidence}%
            </span>
          </div>
          <input
            type="range"
            min="10"
            max="100"
            step="5"
            value={settings.monitoring.detectionConfidence}
            onChange={(e) =>
              updateSettings("monitoring", {
                detectionConfidence: Number(e.target.value),
              })
            }
            className="w-full accent-blue-500"
          />
          <div className="mt-2 flex justify-between text-[10px] text-slate-600">
            <span>10% · More detections</span>
            <span>100% · Higher confidence</span>
          </div>
        </div>
      </SettingsCard>
      <SettingsCard>
        <SectionHeading
          title="Monitoring behavior"
          description="Set preferences for monitoring-related features."
        />
        <SettingRow
          title="Auto-start monitoring"
          description="Prefer starting monitoring automatically when entering the monitoring module."
          checked={settings.monitoring.autoStart}
          onChange={(value) =>
            updateSettings("monitoring", { autoStart: value })
          }
        />
        <SettingRow
          title="Audio analysis"
          description="Enable audio analysis as a preferred monitoring capability."
          checked={settings.monitoring.audioAnalysis}
          onChange={(value) =>
            updateSettings("monitoring", { audioAnalysis: value })
          }
        />
        <SettingRow
          title="Save detection snapshots"
          description="Prefer saving snapshots for supported detection events."
          checked={settings.monitoring.saveSnapshots}
          onChange={(value) =>
            updateSettings("monitoring", { saveSnapshots: value })
          }
        />
        <div className="mt-3 rounded-lg bg-white/[0.025] p-3 text-[11px] leading-relaxed text-slate-500">
          These are configuration preferences. They will affect monitoring
          behavior once the relevant modules are connected to this settings
          configuration.
        </div>
      </SettingsCard>
    </>
  );

  const renderSubscriptionValidity = () => (
    <SettingsCard>
      <SectionHeading
        title="Organization subscription"
        description="Review your organization's subscription and service validity."
      />
      <div className="mb-4 flex items-start gap-3 rounded-lg border border-blue-500/15 bg-blue-500/[0.05] p-4">
        <CreditCard size={20} className="mt-0.5 text-blue-400" />
        <div>
          <p className="text-sm font-semibold text-slate-200">
            Subscription overview
          </p>
          <p className="mt-1 text-xs leading-relaxed text-slate-500">
            Subscription information will appear here once the organization
            subscription module is connected.
          </p>
        </div>
      </div>
      <InfoRow label="Organization" value={currentUser?.organization ?? "Unknown"} />
      <InfoRow
        label="Organization ID"
        value={currentUser?.organizationId ?? "Not available"}
      />
      <InfoRow label="Plan" value="Not configured" />
      <InfoRow label="Activation date" value="Not configured" />
      <InfoRow label="Expiry date" value="Not configured" />
      <InfoRow label="Remaining validity" value="Awaiting subscription data" />
      <InfoRow label="Subscription status" value="Not connected" />
      <p className="mt-4 rounded-lg bg-white/[0.025] p-3 text-[11px] leading-relaxed text-slate-500">
        This section is currently informational. Renewal, expiry calculation,
        and access enforcement require subscription data and backend
        integration. Organization Admins cannot change their own plan or
        validity.
      </p>
    </SettingsCard>
  );

  const renderSubscriptionPlans = () => (
    <>
      <SettingsCard>
        <SectionHeading
          title="Subscription plan defaults"
          description="Define the default policy values for new organization subscriptions."
        />
        <div className="grid gap-4 sm:grid-cols-2">
          <div className="rounded-lg border border-white/[0.06] bg-white/[0.02] p-4">
            <div className="flex items-center gap-2 text-blue-400">
              <Layers3 size={17} />
              <p className="text-xs font-semibold text-slate-200">
                Available plan types
              </p>
            </div>
            <p className="mt-3 text-sm font-bold text-white">
              Basic · Professional · Enterprise
            </p>
            <p className="mt-1 text-[10px] text-slate-500">
              Suggested plan categories
            </p>
          </div>
          <div className="rounded-lg border border-white/[0.06] bg-white/[0.02] p-4">
            <div className="flex items-center gap-2 text-blue-400">
              <Clock3 size={17} />
              <p className="text-xs font-semibold text-slate-200">
                Default billing periods
              </p>
            </div>
            <p className="mt-3 text-sm font-bold text-white">
              30 days · 3 months · 6 months · 1 year
            </p>
            <p className="mt-1 text-[10px] text-slate-500">
              Suggested validity periods
            </p>
          </div>
        </div>
        <p className="mt-4 text-[11px] leading-relaxed text-slate-500">
          These are informational plan categories. Actual plan creation,
          pricing, renewals and organization-specific limits belong in the
          Super Admin subscription management module.
        </p>
      </SettingsCard>
      <SettingsCard>
        <SectionHeading
          title="Subscription management"
          description="Platform-level subscription responsibilities."
        />
        <InfoRow
          label="Plan management"
          value="Super Admin only"
          description="Create and configure subscription plans."
        />
        <InfoRow
          label="Renewals and extensions"
          value="Super Admin only"
          description="Extend validity or renew organization subscriptions."
        />
        <InfoRow
          label="Organization limits"
          value="Plan dependent"
          description="Control user, camera and storage limits."
        />
        <InfoRow
          label="Expiry enforcement"
          value="Backend required"
          description="Enforce subscription status on protected services."
        />
      </SettingsCard>
    </>
  );

  const renderSystem = () => (
    <>
      <SettingsCard>
        <SectionHeading
          title="Application information"
          description="Basic information about this NEXUS Vision frontend."
        />
        <InfoRow label="Application" value="NEXUS Vision" description="Product name" />
        <InfoRow
          label="Module"
          value="Frontend development build"
          description="Current application environment"
        />
        <InfoRow
          label="Backend connection"
          value="Not connected"
          description="API integration status"
        />
        <InfoRow
          label="Signed-in user"
          value={currentUser?.name ?? "Not authenticated"}
          description={currentUser?.email ?? ""}
        />
        <InfoRow
          label="Current role"
          value={currentUser?.role ?? "Unknown"}
        />
      </SettingsCard>
      <SettingsCard>
        <SectionHeading
          title="Browser storage"
          description="Approximate local browser storage currently in use."
        />
        <div className="flex items-center gap-4 rounded-lg border border-white/[0.06] bg-white/[0.02] p-4">
          <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-indigo-500/10 text-indigo-400">
            <Database size={20} />
          </div>
          <div className="min-w-0 flex-1">
            <p className="text-xs text-slate-400">Local storage usage</p>
            <p className="mt-1 text-xl font-bold text-white">{storageUsage}</p>
          </div>
        </div>
        <p className="mt-3 text-[10px] leading-relaxed text-slate-600">
          This is an approximate estimate of browser local storage, not
          server-side storage or available disk capacity.
        </p>
      </SettingsCard>
    </>
  );

  const renderSection = () => {
    switch (activeSection) {
      case "Workspace":
        return renderWorkspace();
      case "Platform":
        return renderPlatform();
      case "Organizations":
        return renderOrganizations();
      case "Notifications":
        return renderNotifications();
      case "Security":
        return renderSecurity();
      case "Global Security":
        return renderGlobalSecurity();
      case "Monitoring":
        return renderMonitoring();
      case "Subscription & Validity":
        return renderSubscriptionValidity();
      case "Subscription & Plans":
        return renderSubscriptionPlans();
      case "System":
        return renderSystem();
      default:
        return null;
    }
  };

  return (
    <div className="min-h-full bg-[#090D14] p-4 md:p-7">
      <div className="mx-auto max-w-[1400px]">
        <div className="mb-7 flex flex-wrap items-center justify-between gap-4">
          <div>
            <div className="mb-2 flex items-center gap-2 text-[10px] font-semibold uppercase tracking-[1.8px] text-blue-400">
              <Settings2 size={13} />
              {isSuperAdmin ? "Platform administration" : "Organization configuration"}
            </div>
            <h1 className="text-2xl font-bold tracking-tight text-white">
              Settings
            </h1>
            <p className="mt-2 text-sm text-slate-500">
              {isSuperAdmin
                ? "Manage global NEXUS Vision platform preferences and policies."
                : "Configure your organization workspace and application preferences."}
            </p>
            <p className="mt-2 text-[11px] text-slate-600">
              Signed in as {currentUser?.name ?? "Unknown user"} ·{" "}
              {currentUser?.role?.replaceAll("_", " ") ?? "Unknown role"}
            </p>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleReset}
              className="flex items-center gap-2 rounded-lg border border-white/[0.08] px-3 py-2.5 text-xs font-medium text-slate-300 transition hover:bg-white/[0.05]"
            >
              <RotateCcw size={14} />
              Reset defaults
            </button>
            <button
              type="submit"
              form="settings-form"
              disabled={saved}
              className="flex items-center gap-2 rounded-lg bg-blue-600 px-4 py-2.5 text-xs font-semibold text-white transition hover:bg-blue-500 disabled:cursor-not-allowed disabled:opacity-50"
            >
              {saved ? <Check size={15} /> : <Save size={15} />}
              {saved ? "Saved" : "Save changes"}
            </button>
          </div>
        </div>

        {saveMessage && (
          <div
            className={`mb-5 flex items-center gap-2 rounded-lg border px-4 py-3 text-xs ${
              saveMessage.includes("successfully") ||
              saveMessage.includes("defaults")
                ? "border-emerald-500/20 bg-emerald-500/[0.07] text-emerald-400"
                : "border-red-500/20 bg-red-500/[0.07] text-red-400"
            }`}
          >
            <Check size={15} />
            {saveMessage}
          </div>
        )}

        <div className="grid grid-cols-1 items-start gap-5 lg:grid-cols-[250px_minmax(0,1fr)]">
          <aside className="rounded-xl border border-white/[0.07] bg-[#0D131D] p-3">
            <p className="mb-3 px-3 pt-2 text-[10px] font-bold uppercase tracking-[1.6px] text-slate-600">
              {isSuperAdmin ? "Platform controls" : "Organization preferences"}
            </p>

            <div className="space-y-1">
              {sections.map((section) => {
                const Icon = section.icon;
                const active = activeSection === section.name;

                return (
                  <button
                    key={section.name}
                    type="button"
                    onClick={() => setActiveSection(section.name)}
                    className={`flex w-full items-center gap-3 rounded-lg px-3 py-3 text-left transition ${
                      active
                        ? "border border-blue-500/20 bg-blue-500/10 text-blue-400"
                        : "text-slate-400 hover:bg-white/[0.04] hover:text-white"
                    }`}
                  >
                    <Icon size={17} />
                    <div className="min-w-0 flex-1">
                      <p className="text-xs font-semibold">{section.name}</p>
                      <p className="mt-1 text-[10px] text-slate-500">
                        {section.description}
                      </p>
                    </div>
                    <ChevronRight
                      size={14}
                      className={active ? "text-blue-400" : "text-slate-600"}
                    />
                  </button>
                );
              })}
            </div>

            <div className="mt-5 rounded-lg border border-blue-500/10 bg-blue-500/[0.04] p-3">
              <div className="flex items-center gap-2 text-blue-400">
                <Wifi size={14} />
                <span className="text-[11px] font-semibold">
                  Local configuration
                </span>
              </div>
              <p className="mt-2 text-[10px] leading-relaxed text-slate-500">
                Preferences are stored in this browser. Global and organization
                settings need backend synchronization for multi-user use.
              </p>
            </div>
          </aside>

          <form
            id="settings-form"
            onSubmit={handleSave}
            className="min-w-0 space-y-5"
          >
            <div className="flex items-center gap-3 rounded-xl border border-white/[0.07] bg-[#0D131D] px-5 py-4">
              <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-blue-500/10 text-blue-400">
                {currentSection && <currentSection.icon size={19} />}
              </div>
              <div>
                <h2 className="text-sm font-semibold text-white">
                  {activeSection}
                </h2>
                <p className="mt-1 text-xs text-slate-500">
                  {currentSection?.description}
                </p>
              </div>
            </div>

            {renderSection()}

            <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-white/[0.07] bg-[#0D131D] px-5 py-4">
              <div>
                <p className="text-xs font-medium text-slate-300">
                  {saved ? "All changes saved" : "Unsaved changes"}
                </p>
                <p className="mt-1 text-[10px] text-slate-600">
                  Remember to save your preferences.
                </p>
              </div>
              <button
                type="submit"
                disabled={saved}
                className="flex items-center gap-2 rounded-lg bg-blue-600 px-4 py-2.5 text-xs font-semibold text-white transition hover:bg-blue-500 disabled:cursor-not-allowed disabled:opacity-50"
              >
                <Save size={14} />
                Save settings
              </button>
            </div>
          </form>
        </div>
      </div>
    </div>
  );
}
