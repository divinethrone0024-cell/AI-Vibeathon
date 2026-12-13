
import { useEffect, useMemo, useState, type FormEvent, type ReactNode } from "react";
import {
  Activity,
  Bell,
  Check,
  ChevronRight,
  Clock3,
  Database,
  Monitor,
  RotateCcw,
  Save,
  Settings2,
  Shield,
  SlidersHorizontal,
  Volume2,
  Wifi,
  CalendarDays,
  Lock,
  Video,
  Headphones,
} from "lucide-react";
import type { LucideIcon } from "lucide-react";
import { getCurrentUser } from "../../auth/auth";

type Section =
  | "Workspace"
  | "Notifications"
  | "Security"
  | "Monitoring"
  | "Subscription & Validity"
  | "System";

type OrganizationPreferences = {
  workspace: {
    timezone: string;
    defaultCameraLayout: string;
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
  monitoring: {
    detectionConfidence: number;
    autoStart: boolean;
    audioAnalysis: boolean;
    saveSnapshots: boolean;
  };
};

const STORAGE_KEY = "nexus-organization-settings";

const DEFAULT_SETTINGS: OrganizationPreferences = {
  workspace: {
    timezone: "Asia/Kolkata",
    defaultCameraLayout: "Grid",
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
  monitoring: {
    detectionConfidence: 75,
    autoStart: false,
    audioAnalysis: true,
    saveSnapshots: true,
  },
};

function loadSettings(): OrganizationPreferences {
  try {
    const saved = localStorage.getItem(STORAGE_KEY);

    if (!saved) return DEFAULT_SETTINGS;

    const parsed = JSON.parse(saved);

    return {
      workspace: {
        ...DEFAULT_SETTINGS.workspace,
        ...parsed.workspace,
      },
      notifications: {
        ...DEFAULT_SETTINGS.notifications,
        ...parsed.notifications,
      },
      security: {
        ...DEFAULT_SETTINGS.security,
        ...parsed.security,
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

function SettingsCard({ children }: { children: ReactNode }) {
  return (
    <section className="rounded-xl border border-white/[0.07] bg-[#0D131D] p-5 md:p-6">
      {children}
    </section>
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

function Toggle({
  checked,
  onChange,
}: {
  checked: boolean;
  onChange: (value: boolean) => void;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      onClick={() => onChange(!checked)}
      className={`relative h-6 w-11 shrink-0 rounded-full transition-colors ${
        checked ? "bg-blue-600" : "bg-slate-700"
      }`}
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
      <div>
        <p className="text-sm font-medium text-slate-200">{title}</p>
        <p className="mt-1 text-xs leading-relaxed text-slate-500">
          {description}
        </p>
      </div>
      <Toggle checked={checked} onChange={onChange} />
    </div>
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
      <span className="text-right text-xs font-semibold text-slate-200">
        {value}
      </span>
    </div>
  );
}

export default function OrganizationSettings() {
  const currentUser = getCurrentUser();

  const sections: {
    name: Section;
    description: string;
    icon: LucideIcon;
  }[] = useMemo(
    () => [
      {
        name: "Workspace",
        description: "Regional and workspace preferences",
        icon: SlidersHorizontal,
      },
      {
        name: "Notifications",
        description: "Alerts and notification preferences",
        icon: Bell,
      },
      {
        name: "Security",
        description: "Session and security preferences",
        icon: Shield,
      },
      {
        name: "Monitoring",
        description: "Video and audio monitoring defaults",
        icon: Activity,
      },
      {
        name: "Subscription & Validity",
        description: "Plan, expiry and renewal information",
        icon: CalendarDays,
      },
      {
        name: "System",
        description: "Application and browser information",
        icon: Database,
      },
    ],
    []
  );

  const [settings, setSettings] =
    useState<OrganizationPreferences>(loadSettings);

  const [activeSection, setActiveSection] =
    useState<Section>("Workspace");

  const [saved, setSaved] = useState(true);
  const [saveMessage, setSaveMessage] = useState("");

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

        total += (
          key.length + (localStorage.getItem(key) ?? "").length
        ) * 2;
      }

      if (total < 1024) return `${total} B`;
      if (total < 1024 * 1024) {
        return `${(total / 1024).toFixed(1)} KB`;
      }

      return `${(total / (1024 * 1024)).toFixed(2)} MB`;
    } catch {
      return "Unavailable";
    }
  }, [saveMessage]);

  const currentSection = sections.find(
    (section) => section.name === activeSection
  );

  const updateSettings = <K extends keyof OrganizationPreferences>(
    section: K,
    values: Partial<OrganizationPreferences[K]>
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

    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(settings));
      setSaved(true);
      setSaveMessage("Organization settings saved successfully.");
    } catch {
      setSaveMessage("Unable to save settings. Check browser storage.");
    }
  };

  const handleReset = () => {
    if (!window.confirm("Reset organization settings to default values?")) {
      return;
    }

    setSettings(DEFAULT_SETTINGS);

    try {
      localStorage.removeItem(STORAGE_KEY);
      setSaved(true);
      setSaveMessage("Organization settings restored to defaults.");
    } catch {
      setSaved(false);
      setSaveMessage("Unable to reset settings.");
    }
  };

  const renderWorkspace = () => (
    <SettingsCard>
      <SectionHeading
        title="Workspace preferences"
        description="Configure regional and display preferences for your organization."
      />

      <div className="space-y-5">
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

        <div>
          <label className="mb-2 block text-xs font-medium text-slate-300">
            Default camera layout
          </label>
          <select
            value={settings.workspace.defaultCameraLayout}
            onChange={(e) =>
              updateSettings("workspace", {
                defaultCameraLayout: e.target.value,
              })
            }
            className="w-full rounded-lg border border-white/[0.08] bg-[#090D14] px-3 py-3 text-sm text-slate-200 outline-none focus:border-blue-500/50"
          >
            <option value="Grid">Grid view</option>
            <option value="List">List view</option>
            <option value="Single">Single camera view</option>
          </select>
        </div>
      </div>
    </SettingsCard>
  );

  const renderNotifications = () => (
    <SettingsCard>
      <SectionHeading
        title="Notification preferences"
        description="Choose which events should generate notifications."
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
        description="Receive workflow execution and failure updates."
        checked={settings.notifications.workflow}
        onChange={(value) =>
          updateSettings("notifications", { workflow: value })
        }
      />

      <div className="mt-4 border-t border-white/[0.06] pt-2">
        <SettingRow
          title="Notification sounds"
          description="Enable audio feedback for supported notifications."
          checked={settings.notifications.sound}
          onChange={(value) =>
            updateSettings("notifications", { sound: value })
          }
        />
      </div>

      <div className="mt-3 flex items-start gap-2 rounded-lg bg-white/[0.025] p-3 text-[11px] text-slate-500">
        <Volume2 size={15} className="mt-0.5 shrink-0" />
        Actual notification delivery requires notification-service integration.
      </div>
    </SettingsCard>
  );

  const renderSecurity = () => (
    <>
      <SettingsCard>
        <SectionHeading
          title="Session preferences"
          description="Choose your preferred application session timeout."
        />

        <label className="mb-2 block text-xs font-medium text-slate-300">
          Session timeout
        </label>

        <select
          value={settings.security.sessionTimeout}
          onChange={(e) =>
            updateSettings("security", {
              sessionTimeout: e.target.value,
            })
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
          This is a saved preference. Actual session enforcement requires
          backend authentication support.
        </p>
      </SettingsCard>

      <SettingsCard>
        <SectionHeading
          title="Security preferences"
          description="Choose additional safeguards for organization workflows."
        />

        <SettingRow
          title="Confirm destructive actions"
          description="Ask for confirmation before deleting important records."
          checked={settings.security.requireConfirmation}
          onChange={(value) =>
            updateSettings("security", {
              requireConfirmation: value,
            })
          }
        />

        <SettingRow
          title="Activity logging preference"
          description="Enable recording of supported user actions."
          checked={settings.security.logActivity}
          onChange={(value) =>
            updateSettings("security", { logActivity: value })
          }
        />
      </SettingsCard>
    </>
  );

  const renderMonitoring = () => (
    <>
      <SettingsCard>
        <SectionHeading
          title="Detection preferences"
          description="Configure preferred detection settings for monitoring."
        />

        <div className="mb-5">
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
          description="Choose preferred video and audio monitoring behavior."
        />

        <SettingRow
          title="Auto-start monitoring"
          description="Prefer starting monitoring when entering Live Monitoring."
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
          These preferences will affect actual monitoring behavior once the
          monitoring modules are connected to this settings configuration.
        </div>
      </SettingsCard>
    </>
  );

  const renderSubscription = () => (
    <SettingsCard>
      <SectionHeading
        title="Subscription & validity"
        description="Review your organization's assigned plan and subscription validity."
      />

      <div className="mb-5 flex items-start gap-3 rounded-lg border border-blue-500/15 bg-blue-500/[0.05] p-4">
        <CalendarDays size={21} className="mt-0.5 text-blue-400" />
        <div>
          <p className="text-sm font-semibold text-slate-200">
            Subscription overview
          </p>
          <p className="mt-1 text-xs leading-relaxed text-slate-500">
            Your subscription information will be displayed here when the
            Super Admin subscription module is connected.
          </p>
        </div>
      </div>

      <InfoRow
        label="Organization"
        value={currentUser?.organization ?? "Unknown"}
      />

      <InfoRow
        label="Organization ID"
        value={currentUser?.organizationId ?? "Not available"}
      />

      <InfoRow label="Assigned plan" value="Not configured" />

      <InfoRow label="Activation date" value="Not configured" />

      <InfoRow label="Expiry date" value="Not configured" />

      <InfoRow
        label="Remaining validity"
        value="Awaiting subscription data"
      />

      <InfoRow label="Subscription status" value="Not connected" />

      <div className="mt-5 rounded-lg border border-amber-500/15 bg-amber-500/[0.05] p-4">
        <div className="flex items-center gap-2 text-amber-400">
          <Clock3 size={16} />
          <p className="text-xs font-semibold">Renewal information</p>
        </div>

        <p className="mt-2 text-xs leading-relaxed text-slate-400">
          For subscription renewal, validity extension or plan changes,
          contact your platform Super Admin. Only authorized Super Admins
          can modify subscription details.
        </p>
      </div>

      <p className="mt-4 text-[10px] leading-relaxed text-slate-600">
        Subscription dates and expiry status are currently placeholders.
        Actual values must come from the subscription records maintained
        by the platform.
      </p>
    </SettingsCard>
  );

  const renderSystem = () => (
    <>
      <SettingsCard>
        <SectionHeading
          title="Application information"
          description="Information about your NEXUS Vision session."
        />

        <InfoRow label="Application" value="NEXUS Vision" />

        <InfoRow
          label="Environment"
          value="Frontend development build"
        />

        <InfoRow
          label="Backend connection"
          value="Not connected"
        />

        <InfoRow
          label="Signed-in user"
          value={currentUser?.name ?? "Not authenticated"}
          description={currentUser?.email ?? ""}
        />

        <InfoRow
          label="Organization"
          value={currentUser?.organization ?? "Unknown"}
        />

        <InfoRow
          label="Current role"
          value={currentUser?.role?.replaceAll("_", " ") ?? "Unknown"}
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

          <div>
            <p className="text-xs text-slate-400">Local storage usage</p>
            <p className="mt-1 text-xl font-bold text-white">
              {storageUsage}
            </p>
          </div>
        </div>

        <p className="mt-3 text-[10px] text-slate-600">
          This is an approximate browser storage estimate, not server storage.
        </p>
      </SettingsCard>
    </>
  );

  const renderSection = () => {
    switch (activeSection) {
      case "Workspace":
        return renderWorkspace();
      case "Notifications":
        return renderNotifications();
      case "Security":
        return renderSecurity();
      case "Monitoring":
        return renderMonitoring();
      case "Subscription & Validity":
        return renderSubscription();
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
              Organization configuration
            </div>

            <h1 className="text-2xl font-bold tracking-tight text-white">
              Organization Settings
            </h1>

            <p className="mt-2 text-sm text-slate-500">
              Manage workspace preferences, security and monitoring settings.
            </p>

            <p className="mt-2 text-[11px] text-slate-600">
              {currentUser?.organization ?? "Organization"} ·{" "}
              {currentUser?.name ?? "Unknown user"}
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
              form="organization-settings-form"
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
              Organization preferences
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
                      <p className="text-xs font-semibold">
                        {section.name}
                      </p>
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
                Preferences are currently stored in this browser. Backend
                synchronization is required for multi-user configuration.
              </p>
            </div>
          </aside>

          <form
            id="organization-settings-form"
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
                  Remember to save your organization preferences.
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
