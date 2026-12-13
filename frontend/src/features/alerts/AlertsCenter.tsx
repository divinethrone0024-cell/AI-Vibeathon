
import { useEffect, useMemo, useState } from "react";
import {
  Activity,
  AlertCircle,
  AlertTriangle,
  Bell,
  CheckCircle2,
  Clock3,
  Filter,
  Info,
  Search,
  ShieldAlert,
  Siren,
} from "lucide-react";
import {
  getCurrentUser,
  getRoleLabel,
  hasPermission,
  type AuthUser,
} from "../../auth/auth";

type Severity = "Critical" | "High" | "Medium" | "Low";
type AlertStatus = "New" | "Acknowledged" | "Investigating" | "Resolved";

type AlertActor = {
  name: string;
  role: string;
};

type AlertNote = {
  id: string;
  text: string;
  timestamp: string;
  actor: AlertActor;
};

type AlertEvent = {
  id: string;
  message: string;
  timestamp: string;
  actor: AlertActor;
};

type AlertItem = {
  id: string;
  organizationId: string;
  title: string;
  description: string;
  severity: Severity;
  status: AlertStatus;
  source: string;
  workflow: string;
  location: string;
  timestamp: string;
  notes: AlertNote[];
  events: AlertEvent[];
};

const STORAGE_PREFIX = "nexus-alerts-v2";

const SYSTEM_ACTOR: AlertActor = {
  name: "NEXUS System",
  role: "System",
};

function getStorageKey(organizationId: string) {
  return `${STORAGE_PREFIX}:${organizationId}`;
}

function getActor(user: AuthUser): AlertActor {
  return {
    name: user.name,
    role: getRoleLabel(user.role),
  };
}

function timeAgo(date: string) {
  const seconds = Math.max(
    0,
    Math.floor((Date.now() - new Date(date).getTime()) / 1000)
  );

  if (seconds < 60) return `${seconds}s ago`;
  if (seconds < 3600) return `${Math.floor(seconds / 60)}m ago`;
  if (seconds < 86400) return `${Math.floor(seconds / 3600)}h ago`;

  return `${Math.floor(seconds / 86400)}d ago`;
}

function createInitialAlerts(organizationId: string): AlertItem[] {
  const now = Date.now();

  const makeTime = (minutesAgo: number) =>
    new Date(now - minutesAgo * 60 * 1000).toISOString();

  const makeEvent = (
    id: string,
    message: string,
    minutesAgo: number,
    actor: AlertActor = SYSTEM_ACTOR
  ): AlertEvent => ({
    id,
    message,
    timestamp: makeTime(minutesAgo),
    actor,
  });

  const makeNote = (id: string, text: string): AlertNote => ({
    id,
    text,
    timestamp: makeTime(12),
    actor: SYSTEM_ACTOR,
  });

  return [
    {
      id: "ALT-1042",
      organizationId,
      title: "Unattended object detected",
      description:
        "An object has remained unattended in the monitored area for longer than the configured threshold.",
      severity: "Critical",
      status: "New",
      source: "CAM-04 · Main Entrance",
      workflow: "Unattended Object Detection",
      location: "Main Entrance",
      timestamp: makeTime(3),
      notes: [],
      events: [
        makeEvent("e1", "Object detected in monitored area", 5),
        makeEvent(
          "e2",
          "Object remained stationary beyond threshold",
          3
        ),
        makeEvent("e3", "Critical alert generated", 3),
      ],
    },
    {
      id: "ALT-1041",
      organizationId,
      title: "Restricted zone entry",
      description:
        "A person was detected entering a restricted monitoring zone.",
      severity: "High",
      status: "Acknowledged",
      source: "CAM-08 · Server Room",
      workflow: "Restricted Zone Monitoring",
      location: "Server Room",
      timestamp: makeTime(18),
      notes: [
        makeNote("n1", "Operator notified security team."),
      ],
      events: [
        makeEvent(
          "e1",
          "Person detected near restricted zone",
          21
        ),
        makeEvent(
          "e2",
          "Restricted zone boundary crossed",
          18
        ),
        makeEvent(
          "e3",
          "Alert acknowledged by operator",
          12
        ),
      ],
    },
    {
      id: "ALT-1040",
      organizationId,
      title: "Multiple persons detected",
      description:
        "A higher-than-usual number of people were detected in the monitored corridor.",
      severity: "Medium",
      status: "Investigating",
      source: "CAM-02 · North Corridor",
      workflow: "People Detection",
      location: "North Corridor",
      timestamp: makeTime(42),
      notes: [
        makeNote(
          "n2",
          "Checking whether this is a scheduled movement."
        ),
      ],
      events: [
        makeEvent(
          "e1",
          "People detection threshold exceeded",
          42
        ),
        makeEvent(
          "e2",
          "Operator started investigation",
          30
        ),
      ],
    },
    {
      id: "ALT-1039",
      organizationId,
      title: "Motion detected after hours",
      description:
        "Unexpected motion was detected in an area outside its normal operating period.",
      severity: "High",
      status: "New",
      source: "CAM-11 · Storage Area",
      workflow: "After-hours Monitoring",
      location: "Storage Area",
      timestamp: makeTime(75),
      notes: [],
      events: [
        makeEvent("e1", "Motion detected", 77),
        makeEvent("e2", "Alert generated", 75),
      ],
    },
    {
      id: "ALT-1038",
      organizationId,
      title: "Camera feed interruption",
      description:
        "The video stream from the monitoring source was interrupted.",
      severity: "Low",
      status: "Resolved",
      source: "CAM-06 · Parking Area",
      workflow: "Camera Health Monitor",
      location: "Parking Area",
      timestamp: makeTime(180),
      notes: [
        makeNote(
          "n3",
          "Feed restored. No further action required."
        ),
      ],
      events: [
        makeEvent(
          "e1",
          "Video stream interruption detected",
          190
        ),
        makeEvent("e2", "Camera feed restored", 180),
        makeEvent("e3", "Alert resolved", 175),
      ],
    },
  ];
}

/**
 * Normalize stored records so older records without actor metadata
 * can still be displayed safely.
 */
function normalizeAlerts(
  value: unknown,
  organizationId: string
): AlertItem[] | null {
  if (!Array.isArray(value)) return null;

  const validSeverities: Severity[] = [
    "Critical",
    "High",
    "Medium",
    "Low",
  ];

  const validStatuses: AlertStatus[] = [
    "New",
    "Acknowledged",
    "Investigating",
    "Resolved",
  ];

  const normalized: AlertItem[] = [];

  for (const item of value) {
    if (
      !item ||
      typeof item !== "object" ||
      typeof item.id !== "string" ||
      typeof item.title !== "string" ||
      typeof item.description !== "string" ||
      typeof item.timestamp !== "string" ||
      !validSeverities.includes(item.severity) ||
      !validStatuses.includes(item.status)
    ) {
      continue;
    }

    const notes: AlertNote[] = Array.isArray(item.notes)
      ? item.notes.map((note: unknown, index: number) => {
          if (typeof note === "string") {
            return {
              id: `legacy-note-${item.id}-${index}`,
              text: note,
              timestamp: item.timestamp,
              actor: SYSTEM_ACTOR,
            };
          }

          const savedNote = note as Partial<AlertNote>;

          return {
            id:
              typeof savedNote.id === "string"
                ? savedNote.id
                : `note-${item.id}-${index}`,
            text:
              typeof savedNote.text === "string"
                ? savedNote.text
                : "",
            timestamp:
              typeof savedNote.timestamp === "string"
                ? savedNote.timestamp
                : item.timestamp,
            actor:
              savedNote.actor &&
              typeof savedNote.actor.name === "string"
                ? savedNote.actor
                : SYSTEM_ACTOR,
          };
        })
      : [];

    const events: AlertEvent[] = Array.isArray(item.events)
      ? item.events.map((event: unknown, index: number) => {
          const savedEvent = event as Partial<AlertEvent>;

          return {
            id:
              typeof savedEvent.id === "string"
                ? savedEvent.id
                : `event-${item.id}-${index}`,
            message:
              typeof savedEvent.message === "string"
                ? savedEvent.message
                : "Activity recorded",
            timestamp:
              typeof savedEvent.timestamp === "string"
                ? savedEvent.timestamp
                : item.timestamp,
            actor:
              savedEvent.actor &&
              typeof savedEvent.actor.name === "string"
                ? savedEvent.actor
                : SYSTEM_ACTOR,
          };
        })
      : [];

    normalized.push({
      id: item.id,
      organizationId,
      title: item.title,
      description: item.description,
      severity: item.severity,
      status: item.status,
      source:
        typeof item.source === "string" ? item.source : "Unknown source",
      workflow:
        typeof item.workflow === "string"
          ? item.workflow
          : "Unknown workflow",
      location:
        typeof item.location === "string"
          ? item.location
          : "Unknown location",
      timestamp: item.timestamp,
      notes,
      events,
    });
  }

  return normalized;
}

function loadOrganizationAlerts(
  organizationId: string
): AlertItem[] {
  try {
    const saved = localStorage.getItem(
      getStorageKey(organizationId)
    );

    if (!saved) return createInitialAlerts(organizationId);

    const parsed: unknown = JSON.parse(saved);
    const normalized = normalizeAlerts(parsed, organizationId);

    return normalized ?? createInitialAlerts(organizationId);
  } catch {
    return createInitialAlerts(organizationId);
  }
}

const severityStyles: Record<Severity, string> = {
  Critical: "border-red-500/20 bg-red-500/10 text-red-400",
  High: "border-orange-500/20 bg-orange-500/10 text-orange-400",
  Medium: "border-amber-500/20 bg-amber-500/10 text-amber-400",
  Low: "border-sky-500/20 bg-sky-500/10 text-sky-400",
};

const statusStyles: Record<AlertStatus, string> = {
  New: "border-red-500/20 bg-red-500/10 text-red-400",
  Acknowledged: "border-blue-500/20 bg-blue-500/10 text-blue-400",
  Investigating: "border-amber-500/20 bg-amber-500/10 text-amber-400",
  Resolved: "border-emerald-500/20 bg-emerald-500/10 text-emerald-400",
};

function SeverityIcon({ severity }: { severity: Severity }) {
  if (severity === "Critical") return <Siren size={15} />;
  if (severity === "High") return <ShieldAlert size={15} />;
  if (severity === "Medium") return <AlertTriangle size={15} />;
  return <Info size={15} />;
}

export default function AlertsCenter() {
  const [currentUser] = useState<AuthUser | null>(() =>
    getCurrentUser()
  );

  const organizationId = currentUser?.organizationId ?? null;

  const [alerts, setAlerts] = useState<AlertItem[]>(() =>
    organizationId
      ? loadOrganizationAlerts(organizationId)
      : []
  );

  const [selectedId, setSelectedId] = useState<string | null>(
    alerts[0]?.id ?? null
  );
  const [search, setSearch] = useState("");
  const [severityFilter, setSeverityFilter] = useState("All");
  const [statusFilter, setStatusFilter] = useState("All");
  const [noteInput, setNoteInput] = useState("");

  const canViewAlerts =
    currentUser !== null &&
    hasPermission(currentUser.role, "alerts.view");

  const canAcknowledge =
    currentUser !== null &&
    hasPermission(currentUser.role, "alerts.acknowledge");

  const canUpdateAlerts =
    currentUser !== null &&
    hasPermission(currentUser.role, "alerts.update");

  const canResolve =
    currentUser !== null &&
    hasPermission(currentUser.role, "alerts.resolve");

  const canInvestigate =
    currentUser !== null &&
    (
      hasPermission(currentUser.role, "events.investigate") ||
      canUpdateAlerts
    );

  const canAddNotes = canUpdateAlerts || canInvestigate;

  const canResetDemoData =
    currentUser !== null &&
    hasPermission(currentUser.role, "alerts.delete");

  useEffect(() => {
    if (!organizationId || !canViewAlerts) return;

    try {
      localStorage.setItem(
        getStorageKey(organizationId),
        JSON.stringify(alerts)
      );

      // Keep the Organization Overview's recent-alert widgets in sync
      // when alerts are changed in this same browser tab.
      window.dispatchEvent(new Event("nexus-alerts-change"));
    } catch (error) {
      console.error("Unable to save organization alerts:", error);
    }
  }, [alerts, organizationId, canViewAlerts]);

  useEffect(() => {
    if (
      selectedId &&
      !alerts.some((alert) => alert.id === selectedId)
    ) {
      setSelectedId(alerts[0]?.id ?? null);
    }
  }, [alerts, selectedId]);

  const counts = useMemo(
    () => ({
      total: alerts.length,
      critical: alerts.filter(
        (alert) =>
          alert.severity === "Critical" &&
          alert.status !== "Resolved"
      ).length,
      high: alerts.filter(
        (alert) =>
          alert.severity === "High" &&
          alert.status !== "Resolved"
      ).length,
      medium: alerts.filter(
        (alert) =>
          alert.severity === "Medium" &&
          alert.status !== "Resolved"
      ).length,
      low: alerts.filter(
        (alert) =>
          alert.severity === "Low" &&
          alert.status !== "Resolved"
      ).length,
      unresolved: alerts.filter(
        (alert) => alert.status !== "Resolved"
      ).length,
      resolved: alerts.filter(
        (alert) => alert.status === "Resolved"
      ).length,
    }),
    [alerts]
  );

  const filteredAlerts = useMemo(() => {
    const query = search.trim().toLowerCase();

    return alerts
      .filter((alert) => {
        const matchesSearch =
          !query ||
          alert.id.toLowerCase().includes(query) ||
          alert.title.toLowerCase().includes(query) ||
          alert.source.toLowerCase().includes(query) ||
          alert.workflow.toLowerCase().includes(query) ||
          alert.location.toLowerCase().includes(query);

        const matchesSeverity =
          severityFilter === "All" ||
          alert.severity === severityFilter;

        const matchesStatus =
          statusFilter === "All" ||
          alert.status === statusFilter;

        return (
          matchesSearch &&
          matchesSeverity &&
          matchesStatus
        );
      })
      .sort(
        (a, b) =>
          new Date(b.timestamp).getTime() -
          new Date(a.timestamp).getTime()
      );
  }, [alerts, search, severityFilter, statusFilter]);

  const selectedAlert =
    alerts.find((alert) => alert.id === selectedId) ?? null;

  function canPerformStatusAction(status: AlertStatus): boolean {
    switch (status) {
      case "Acknowledged":
        return canAcknowledge;
      case "Investigating":
        return canInvestigate;
      case "Resolved":
        return canResolve;
      case "New":
        return canUpdateAlerts;
      default:
        return false;
    }
  }

  function updateStatus(status: AlertStatus) {
    if (
      !selectedAlert ||
      !currentUser ||
      !canPerformStatusAction(status) ||
      selectedAlert.status === status
    ) {
      return;
    }

    if (
      status === "New" &&
      selectedAlert.status === "Resolved" &&
      !canUpdateAlerts
    ) {
      return;
    }

    const eventMessage: Record<AlertStatus, string> = {
      New: "Alert reopened",
      Acknowledged: "Alert acknowledged",
      Investigating: "Investigation started",
      Resolved: "Alert marked as resolved",
    };

    const event: AlertEvent = {
      id: `e-${Date.now()}`,
      message: eventMessage[status],
      timestamp: new Date().toISOString(),
      actor: getActor(currentUser),
    };

    setAlerts((current) =>
      current.map((alert) =>
        alert.id === selectedAlert.id
          ? {
              ...alert,
              status,
              events: [...alert.events, event],
            }
          : alert
      )
    );
  }

  function addNote() {
    if (
      !selectedAlert ||
      !currentUser ||
      !canAddNotes ||
      !noteInput.trim()
    ) {
      return;
    }

    const now = new Date().toISOString();

    const note: AlertNote = {
      id: `note-${Date.now()}`,
      text: noteInput.trim(),
      timestamp: now,
      actor: getActor(currentUser),
    };

    const event: AlertEvent = {
      id: `e-${Date.now()}`,
      message: "Investigation note added",
      timestamp: now,
      actor: getActor(currentUser),
    };

    setAlerts((current) =>
      current.map((alert) =>
        alert.id === selectedAlert.id
          ? {
              ...alert,
              notes: [...alert.notes, note],
              events: [...alert.events, event],
            }
          : alert
      )
    );

    setNoteInput("");
  }

  function resetDemoData() {
    if (!organizationId || !canResetDemoData) return;

    const initial = createInitialAlerts(organizationId);

    setAlerts(initial);
    setSelectedId(initial[0]?.id ?? null);
    setSearch("");
    setSeverityFilter("All");
    setStatusFilter("All");
    setNoteInput("");
  }

  if (!canViewAlerts || !organizationId) {
    return (
      <div className="flex min-h-full items-center justify-center bg-[#090D14] p-6 text-slate-100">
        <div className="max-w-md rounded-xl border border-white/[0.08] bg-[#0D131D] p-8 text-center">
          <ShieldAlert
            size={32}
            className="mx-auto text-amber-400"
          />
          <h1 className="mt-4 text-lg font-semibold">
            Alerts access unavailable
          </h1>
          <p className="mt-2 text-sm leading-relaxed text-slate-500">
            You need an active organization session and permission
            to view alerts in this workspace.
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-full space-y-6 bg-[#090D14] p-4 text-slate-100 md:p-7">
      {/* PAGE HEADING */}
      <div className="flex flex-col justify-between gap-4 md:flex-row md:items-center">
        <div>
          <div className="flex items-center gap-2 text-xs text-slate-500">
            <span>Workspace</span>
            <span>/</span>
            <span className="text-slate-300">
              Alerts & Incidents
            </span>
          </div>

          <h1 className="mt-2 text-2xl font-semibold tracking-tight">
            Alerts & Incidents
          </h1>

          <p className="mt-1 text-sm text-slate-500">
            Monitor, investigate and manage events detected across
            your workspace.
          </p>

          <p className="mt-2 text-[10px] text-slate-600">
            {currentUser.organization} · {currentUser.name} ·{" "}
            {getRoleLabel(currentUser.role)}
          </p>
        </div>

        <div className="flex items-center gap-2 self-start rounded-lg border border-emerald-500/20 bg-emerald-500/[0.06] px-3 py-2">
          <span className="h-2 w-2 rounded-full bg-emerald-400" />
          <span className="text-xs font-medium text-emerald-400">
            Alert center active
          </span>
        </div>
      </div>

      {/* SUMMARY CARDS */}
      <div className="grid grid-cols-2 gap-3 xl:grid-cols-5">
        <SummaryCard
          label="Total alerts"
          value={counts.total}
          icon={<Bell size={18} />}
          accent="text-blue-400"
        />
        <SummaryCard
          label="Critical"
          value={counts.critical}
          icon={<Siren size={18} />}
          accent="text-red-400"
        />
        <SummaryCard
          label="High"
          value={counts.high}
          icon={<ShieldAlert size={18} />}
          accent="text-orange-400"
        />
        <SummaryCard
          label="Unresolved"
          value={counts.unresolved}
          icon={<Clock3 size={18} />}
          accent="text-amber-400"
        />
        <SummaryCard
          label="Resolved"
          value={counts.resolved}
          icon={<CheckCircle2 size={18} />}
          accent="text-emerald-400"
        />
      </div>

      {/* SEVERITY OVERVIEW */}
      <section className="rounded-xl border border-white/[0.07] bg-[#0D131D] p-4 md:p-5">
        <div className="mb-4 flex items-center justify-between">
          <div>
            <h2 className="text-sm font-semibold">
              Severity overview
            </h2>
            <p className="mt-1 text-xs text-slate-500">
              Unresolved alerts grouped by severity
            </p>
          </div>
          <Activity size={18} className="text-slate-500" />
        </div>

        <div className="grid grid-cols-2 gap-4 md:grid-cols-4">
          {([
            ["Critical", counts.critical, "bg-red-400"],
            ["High", counts.high, "bg-orange-400"],
            ["Medium", counts.medium, "bg-amber-400"],
            ["Low", counts.low, "bg-sky-400"],
          ] as const).map(([label, value, color]) => (
            <div key={label}>
              <div className="mb-2 flex items-center justify-between">
                <span className="text-xs text-slate-400">
                  {label}
                </span>
                <span className="text-xs font-semibold text-slate-200">
                  {value}
                </span>
              </div>
              <div className="h-1.5 overflow-hidden rounded-full bg-white/[0.06]">
                <div
                  className={`h-full rounded-full ${color}`}
                  style={{
                    width: `${
                      counts.unresolved
                        ? (value / counts.unresolved) * 100
                        : 0
                    }%`,
                  }}
                />
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* ALERTS AND DETAILS */}
      <div className="grid min-h-[560px] grid-cols-1 gap-4 xl:grid-cols-[minmax(0,1.1fr)_minmax(360px,0.9fr)]">
        {/* ALERT FEED */}
        <section className="flex min-h-[560px] flex-col overflow-hidden rounded-xl border border-white/[0.07] bg-[#0D131D]">
          <div className="border-b border-white/[0.07] p-4">
            <div className="flex items-center justify-between">
              <div>
                <h2 className="text-sm font-semibold">
                  Alert feed
                </h2>
                <p className="mt-1 text-xs text-slate-500">
                  {filteredAlerts.length} matching alerts
                </p>
              </div>

              {canResetDemoData && (
                <button
                  onClick={resetDemoData}
                  className="text-[11px] text-slate-500 transition hover:text-blue-400"
                >
                  Reset demo data
                </button>
              )}
            </div>

            <div className="mt-4 flex flex-col gap-2 sm:flex-row">
              <div className="flex min-w-0 flex-1 items-center gap-2 rounded-lg border border-white/[0.08] bg-[#090D14] px-3">
                <Search
                  size={15}
                  className="shrink-0 text-slate-500"
                />
                <input
                  value={search}
                  onChange={(event) =>
                    setSearch(event.target.value)
                  }
                  placeholder="Search alerts, cameras, workflows..."
                  className="w-full bg-transparent py-2.5 text-xs text-slate-200 outline-none placeholder:text-slate-600"
                />
              </div>

              <div className="flex items-center gap-2">
                <Filter
                  size={14}
                  className="text-slate-500"
                />
                <select
                  value={severityFilter}
                  onChange={(event) =>
                    setSeverityFilter(event.target.value)
                  }
                  className="rounded-lg border border-white/[0.08] bg-[#090D14] px-2 py-2.5 text-xs text-slate-300 outline-none"
                >
                  <option value="All">All severity</option>
                  <option value="Critical">Critical</option>
                  <option value="High">High</option>
                  <option value="Medium">Medium</option>
                  <option value="Low">Low</option>
                </select>

                <select
                  value={statusFilter}
                  onChange={(event) =>
                    setStatusFilter(event.target.value)
                  }
                  className="rounded-lg border border-white/[0.08] bg-[#090D14] px-2 py-2.5 text-xs text-slate-300 outline-none"
                >
                  <option value="All">All status</option>
                  <option value="New">New</option>
                  <option value="Acknowledged">
                    Acknowledged
                  </option>
                  <option value="Investigating">
                    Investigating
                  </option>
                  <option value="Resolved">Resolved</option>
                </select>
              </div>
            </div>
          </div>

          <div className="flex-1 divide-y divide-white/[0.05] overflow-y-auto">
            {filteredAlerts.length === 0 ? (
              <div className="flex h-64 flex-col items-center justify-center px-6 text-center">
                <Search size={25} className="text-slate-600" />
                <p className="mt-3 text-sm font-medium text-slate-300">
                  No matching alerts
                </p>
                <p className="mt-1 text-xs text-slate-500">
                  Try changing your search or filters.
                </p>
              </div>
            ) : (
              filteredAlerts.map((alert) => {
                const isSelected = selectedId === alert.id;

                return (
                  <button
                    key={alert.id}
                    onClick={() => setSelectedId(alert.id)}
                    className={`w-full border-l-2 p-4 text-left transition ${
                      isSelected
                        ? "border-l-blue-400 bg-blue-500/[0.07]"
                        : "border-l-transparent hover:bg-white/[0.025]"
                    }`}
                  >
                    <div className="flex items-start gap-3">
                      <div
                        className={`mt-0.5 rounded-lg border p-2 ${severityStyles[alert.severity]}`}
                      >
                        <SeverityIcon severity={alert.severity} />
                      </div>

                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="text-sm font-semibold text-slate-200">
                            {alert.title}
                          </span>
                          <span
                            className={`rounded-md border px-2 py-0.5 text-[9px] font-semibold uppercase tracking-wide ${severityStyles[alert.severity]}`}
                          >
                            {alert.severity}
                          </span>
                        </div>

                        <p className="mt-1 line-clamp-2 text-xs leading-relaxed text-slate-500">
                          {alert.description}
                        </p>

                        <div className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-2 text-[10px] text-slate-500">
                          <span>{alert.id}</span>
                          <span>·</span>
                          <span>{alert.source}</span>
                          <span>·</span>
                          <span>{timeAgo(alert.timestamp)}</span>
                        </div>
                      </div>

                      <span
                        className={`shrink-0 rounded-md border px-2 py-1 text-[9px] font-medium ${statusStyles[alert.status]}`}
                      >
                        {alert.status}
                      </span>
                    </div>
                  </button>
                );
              })
            )}
          </div>
        </section>

        {/* ALERT DETAILS */}
        <section className="flex min-h-[560px] flex-col overflow-hidden rounded-xl border border-white/[0.07] bg-[#0D131D]">
          {selectedAlert ? (
            <>
              <div className="border-b border-white/[0.07] p-4 md:p-5">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <p className="text-[10px] font-semibold uppercase tracking-[1.5px] text-slate-500">
                      Alert details
                    </p>
                    <h2 className="mt-2 text-lg font-semibold">
                      {selectedAlert.title}
                    </h2>
                    <p className="mt-1 text-xs text-slate-500">
                      {selectedAlert.id}
                    </p>
                  </div>

                  <span
                    className={`rounded-md border px-2.5 py-1 text-[10px] font-semibold ${severityStyles[selectedAlert.severity]}`}
                  >
                    {selectedAlert.severity}
                  </span>
                </div>

                <p className="mt-4 text-sm leading-relaxed text-slate-400">
                  {selectedAlert.description}
                </p>

                <div className="mt-4 grid grid-cols-2 gap-3">
                  <DetailField
                    label="SOURCE"
                    value={selectedAlert.source}
                  />
                  <DetailField
                    label="LOCATION"
                    value={selectedAlert.location}
                  />
                  <DetailField
                    label="WORKFLOW"
                    value={selectedAlert.workflow}
                  />
                  <DetailField
                    label="DETECTED"
                    value={new Date(
                      selectedAlert.timestamp
                    ).toLocaleString()}
                  />
                </div>
              </div>

              <div className="space-y-5 overflow-y-auto p-4 md:p-5">
                {/* STATUS */}
                <div>
                  <p className="mb-2 text-[10px] font-semibold tracking-[1.3px] text-slate-500">
                    CURRENT STATUS
                  </p>
                  <span
                    className={`inline-flex rounded-md border px-3 py-1.5 text-xs font-medium ${statusStyles[selectedAlert.status]}`}
                  >
                    {selectedAlert.status}
                  </span>
                </div>

                {/* ACTIONS */}
                <div>
                  <p className="mb-2 text-[10px] font-semibold tracking-[1.3px] text-slate-500">
                    INCIDENT ACTIONS
                  </p>

                  {canAcknowledge ||
                  canInvestigate ||
                  canResolve ||
                  canUpdateAlerts ? (
                    <div className="grid grid-cols-2 gap-2">
                      {canAcknowledge && (
                        <ActionButton
                          onClick={() =>
                            updateStatus("Acknowledged")
                          }
                          disabled={
                            selectedAlert.status ===
                              "Acknowledged" ||
                            selectedAlert.status === "Resolved"
                          }
                          variant="blue"
                        >
                          <CheckCircle2 size={14} />
                          Acknowledge
                        </ActionButton>
                      )}

                      {canInvestigate && (
                        <ActionButton
                          onClick={() =>
                            updateStatus("Investigating")
                          }
                          disabled={
                            selectedAlert.status ===
                              "Investigating" ||
                            selectedAlert.status === "Resolved"
                          }
                          variant="amber"
                        >
                          <Search size={14} />
                          Investigate
                        </ActionButton>
                      )}

                      {canResolve && (
                        <ActionButton
                          onClick={() => updateStatus("Resolved")}
                          disabled={
                            selectedAlert.status === "Resolved"
                          }
                          variant="green"
                        >
                          <CheckCircle2 size={14} />
                          Resolve alert
                        </ActionButton>
                      )}

                      {canUpdateAlerts && (
                        <ActionButton
                          onClick={() => updateStatus("New")}
                          disabled={selectedAlert.status === "New"}
                          variant="neutral"
                        >
                          <Bell size={14} />
                          Reopen
                        </ActionButton>
                      )}
                    </div>
                  ) : (
                    <p className="rounded-lg border border-white/[0.06] bg-white/[0.02] p-3 text-xs text-slate-500">
                      You have read-only access to this incident.
                    </p>
                  )}
                </div>

                {/* NOTES */}
                <div>
                  <p className="mb-2 text-[10px] font-semibold tracking-[1.3px] text-slate-500">
                    INVESTIGATION NOTES
                  </p>

                  {canAddNotes ? (
                    <div className="flex gap-2">
                      <input
                        value={noteInput}
                        onChange={(event) =>
                          setNoteInput(event.target.value)
                        }
                        onKeyDown={(event) => {
                          if (event.key === "Enter") addNote();
                        }}
                        placeholder="Add an investigation note..."
                        className="min-w-0 flex-1 rounded-lg border border-white/[0.08] bg-[#090D14] px-3 py-2.5 text-xs text-slate-200 outline-none placeholder:text-slate-600 focus:border-blue-500/40"
                      />

                      <button
                        onClick={addNote}
                        disabled={!noteInput.trim()}
                        className="rounded-lg bg-blue-600 px-3 text-xs font-semibold text-white transition hover:bg-blue-500 disabled:cursor-not-allowed disabled:opacity-40"
                      >
                        Add
                      </button>
                    </div>
                  ) : (
                    <p className="text-xs text-slate-600">
                      You have read-only access to investigation notes.
                    </p>
                  )}

                  {selectedAlert.notes.length > 0 ? (
                    <div className="mt-3 space-y-2">
                      {selectedAlert.notes.map((note) => (
                        <div
                          key={note.id}
                          className="rounded-lg border border-white/[0.06] bg-white/[0.02] p-3"
                        >
                          <p className="text-xs leading-relaxed text-slate-300">
                            {note.text}
                          </p>
                          <div className="mt-2 flex flex-wrap items-center justify-between gap-2">
                            <span className="text-[10px] text-slate-500">
                              {note.actor.name} · {note.actor.role}
                            </span>
                            <span className="text-[10px] text-slate-600">
                              {new Date(
                                note.timestamp
                              ).toLocaleString()}
                            </span>
                          </div>
                        </div>
                      ))}
                    </div>
                  ) : (
                    <p className="mt-3 text-xs text-slate-600">
                      No investigation notes added yet.
                    </p>
                  )}
                </div>

                {/* TIMELINE */}
                <div>
                  <p className="mb-3 text-[10px] font-semibold tracking-[1.3px] text-slate-500">
                    ACTIVITY TIMELINE
                  </p>

                  <div className="space-y-0">
                    {[...selectedAlert.events]
                      .reverse()
                      .map((event, index) => (
                        <div
                          key={event.id}
                          className="relative flex gap-3 pb-4"
                        >
                          <div className="flex flex-col items-center">
                            <span
                              className={`mt-1 h-2 w-2 rounded-full ${
                                index === 0
                                  ? "bg-blue-400"
                                  : "bg-slate-600"
                              }`}
                            />
                            {index !==
                              selectedAlert.events.length - 1 && (
                              <span className="mt-1 h-full w-px bg-white/[0.08]" />
                            )}
                          </div>

                          <div className="min-w-0">
                            <p className="text-xs text-slate-300">
                              {event.message}
                            </p>
                            <p className="mt-1 text-[10px] text-slate-500">
                              {event.actor.name} · {event.actor.role}
                            </p>
                            <p className="mt-1 text-[10px] text-slate-600">
                              {new Date(
                                event.timestamp
                              ).toLocaleString()}
                            </p>
                          </div>
                        </div>
                      ))}
                  </div>
                </div>
              </div>
            </>
          ) : (
            <div className="flex flex-1 flex-col items-center justify-center p-6 text-center">
              <AlertCircle size={28} className="text-slate-600" />
              <p className="mt-3 text-sm font-medium text-slate-300">
                Select an alert
              </p>
              <p className="mt-1 text-xs text-slate-500">
                Choose an alert from the feed to view its details.
              </p>
            </div>
          )}
        </section>
      </div>

      <p className="text-center text-[10px] text-slate-600">
        Organization-scoped demo data · Stored locally in this browser
        · Backend integration pending
      </p>
    </div>
  );
}

function SummaryCard({
  label,
  value,
  icon,
  accent,
}: {
  label: string;
  value: number;
  icon: React.ReactNode;
  accent: string;
}) {
  return (
    <div className="rounded-xl border border-white/[0.07] bg-[#0D131D] p-4">
      <div
        className={`mb-3 flex h-9 w-9 items-center justify-center rounded-lg bg-white/[0.04] ${accent}`}
      >
        {icon}
      </div>
      <p className="text-2xl font-semibold tracking-tight">
        {value}
      </p>
      <p className="mt-1 text-xs text-slate-500">{label}</p>
    </div>
  );
}

function DetailField({
  label,
  value,
}: {
  label: string;
  value: string;
}) {
  return (
    <div className="min-w-0 rounded-lg border border-white/[0.06] bg-white/[0.02] p-3">
      <p className="text-[9px] font-semibold tracking-[1px] text-slate-600">
        {label}
      </p>
      <p className="mt-1 break-words text-xs text-slate-300">
        {value}
      </p>
    </div>
  );
}

function ActionButton({
  children,
  onClick,
  disabled,
  variant,
}: {
  children: React.ReactNode;
  onClick: () => void;
  disabled?: boolean;
  variant: "blue" | "amber" | "green" | "neutral";
}) {
  const styles = {
    blue: "border-blue-500/20 bg-blue-500/10 text-blue-400 hover:bg-blue-500/15",
    amber: "border-amber-500/20 bg-amber-500/10 text-amber-400 hover:bg-amber-500/15",
    green: "border-emerald-500/20 bg-emerald-500/10 text-emerald-400 hover:bg-emerald-500/15",
    neutral:
      "border-white/[0.08] bg-white/[0.03] text-slate-400 hover:bg-white/[0.06]",
  };

  return (
    <button
      onClick={onClick}
      disabled={disabled}
      className={`flex items-center justify-center gap-2 rounded-lg border px-3 py-2.5 text-[11px] font-medium transition disabled:cursor-not-allowed disabled:opacity-35 ${styles[variant]}`}
    >
      {children}
    </button>
  );
}
