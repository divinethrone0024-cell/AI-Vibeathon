import { useEffect, useMemo, useState } from "react";
import {
  Activity,
  AlertTriangle,
  CheckCircle2,
  ClipboardList,
  Clock3,
  RefreshCw,
  Search,
  Shield,
  Trash2,
  XCircle,
  ChevronDown,
  ChevronUp,
  User,
} from "lucide-react";

import {
  clearAuditLogs,
  readAuditLogs,
  type AuditLogEntry,
  type AuditResult,
} from "../../lib/auditLog";

type AuditLogsProps = {
  organizationId: string;
};

const resultStyles: Record<AuditResult, string> = {
  Success:
    "bg-emerald-500/10 text-emerald-400 border-emerald-500/20",
  Failed:
    "bg-red-500/10 text-red-400 border-red-500/20",
  Stopped:
    "bg-amber-500/10 text-amber-400 border-amber-500/20",
};

function ResultIcon({ result }: { result: AuditResult }) {
  if (result === "Success") {
    return (
      <CheckCircle2
        size={14}
        className="text-emerald-400"
      />
    );
  }

  if (result === "Failed") {
    return (
      <XCircle
        size={14}
        className="text-red-400"
      />
    );
  }

  return (
    <AlertTriangle
      size={14}
      className="text-amber-400"
    />
  );
}

function formatDate(date: string): string {
  const parsed = new Date(date);

  if (Number.isNaN(parsed.getTime())) {
    return "Unknown date";
  }

  return parsed.toLocaleString(undefined, {
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
  });
}

function readableAction(action: string): string {
  return action
    .split(".")
    .map((part) =>
      part
        .replaceAll("_", " ")
        .replace(/\b\w/g, (letter) => letter.toUpperCase())
    )
    .join(" / ");
}

export default function AuditLogs({
  organizationId,
}: AuditLogsProps) {
  const [logs, setLogs] = useState<AuditLogEntry[]>(
    () => readAuditLogs(organizationId)
  );

  const [search, setSearch] = useState("");
  const [moduleFilter, setModuleFilter] = useState("All");
  const [resultFilter, setResultFilter] = useState("All");
  const [dateFilter, setDateFilter] = useState("");
  const [expandedId, setExpandedId] = useState<string | null>(null);

  /**
   * Reload only the current organization's audit records.
   */
  const refreshLogs = () => {
    setLogs(readAuditLogs(organizationId));
  };

  /**
   * Reload when:
   * - Another module writes an audit event.
   * - Browser storage changes.
   * - The current organization changes.
   */
  useEffect(() => {
    const handleUpdate = () => {
      setLogs(readAuditLogs(organizationId));
    };

    window.addEventListener(
      "nexus-audit-logs-updated",
      handleUpdate
    );

    window.addEventListener(
      "storage",
      handleUpdate
    );

    return () => {
      window.removeEventListener(
        "nexus-audit-logs-updated",
        handleUpdate
      );

      window.removeEventListener(
        "storage",
        handleUpdate
      );
    };
  }, [organizationId]);

  /**
   * Available modules for the module filter.
   */
  const modules = useMemo(
    () => [
      "All",
      ...Array.from(
        new Set(logs.map((log) => log.module))
      ).sort(),
    ],
    [logs]
  );

  /**
   * Apply search and filters.
   */
  const filteredLogs = useMemo(() => {
    const query = search.trim().toLowerCase();

    return logs.filter((log) => {
      const matchesSearch =
        !query ||
        log.description.toLowerCase().includes(query) ||
        log.actor.toLowerCase().includes(query) ||
        log.action.toLowerCase().includes(query) ||
        log.module.toLowerCase().includes(query);

      const matchesModule =
        moduleFilter === "All" ||
        log.module === moduleFilter;

      const matchesResult =
        resultFilter === "All" ||
        log.result === resultFilter;

      const matchesDate =
        !dateFilter ||
        log.timestamp.slice(0, 10) === dateFilter;

      return (
        matchesSearch &&
        matchesModule &&
        matchesResult &&
        matchesDate
      );
    });
  }, [
    logs,
    search,
    moduleFilter,
    resultFilter,
    dateFilter,
  ]);

  const successfulCount = logs.filter(
    (log) => log.result === "Success"
  ).length;

  const failedCount = logs.filter(
    (log) => log.result === "Failed"
  ).length;

  const stoppedCount = logs.filter(
    (log) => log.result === "Stopped"
  ).length;

  /**
   * Clear only this organization's audit records.
   */
  const handleClear = () => {
    const confirmed = window.confirm(
      "Clear all audit logs for this organization? This action cannot be undone."
    );

    if (!confirmed) return;

    clearAuditLogs(organizationId);

    setLogs([]);
    setExpandedId(null);
  };

  /**
   * Reset all filters.
   */
  const resetFilters = () => {
    setSearch("");
    setModuleFilter("All");
    setResultFilter("All");
    setDateFilter("");
  };

  return (
    <div className="min-h-full bg-[#090D14] p-5 text-slate-100 md:p-8">
      {/* HEADER */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2 text-[10px] text-slate-500">
            <span>NEXUS Vision</span>
            <span>/</span>
            <span>Management</span>
            <span>/</span>
            <span className="text-blue-400">
              Audit Logs
            </span>
          </div>

          <h1 className="mt-3 text-2xl font-semibold tracking-tight">
            Audit Logs
          </h1>

          <p className="mt-2 text-xs text-slate-400">
            Track system activity and review actions performed across your organization.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={refreshLogs}
            className="flex items-center gap-2 rounded-lg border border-white/[0.08] bg-[#111925] px-3 py-2.5 text-xs text-slate-300 transition hover:bg-white/[0.06]"
          >
            <RefreshCw size={14} />
            Refresh
          </button>

          <button
            type="button"
            onClick={handleClear}
            disabled={logs.length === 0}
            className="flex items-center gap-2 rounded-lg border border-red-500/20 bg-red-500/10 px-3 py-2.5 text-xs text-red-300 transition hover:bg-red-500/20 disabled:cursor-not-allowed disabled:opacity-40"
          >
            <Trash2 size={14} />
            Clear logs
          </button>
        </div>
      </div>

      {/* SUMMARY CARDS */}
      <div className="mt-8 grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {[
          {
            label: "Total Events",
            value: logs.length,
            icon: ClipboardList,
            color: "text-blue-400 bg-blue-500/10",
          },
          {
            label: "Successful Actions",
            value: successfulCount,
            icon: CheckCircle2,
            color: "text-emerald-400 bg-emerald-500/10",
          },
          {
            label: "Failed Actions",
            value: failedCount,
            icon: XCircle,
            color: "text-red-400 bg-red-500/10",
          },
          {
            label: "Stopped Actions",
            value: stoppedCount,
            icon: AlertTriangle,
            color: "text-amber-400 bg-amber-500/10",
          },
        ].map((stat) => {
          const Icon = stat.icon;

          return (
            <div
              key={stat.label}
              className="rounded-xl border border-white/[0.07] bg-[#111925] p-5"
            >
              <div className="flex items-center justify-between">
                <p className="text-xs text-slate-400">
                  {stat.label}
                </p>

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

      {/* FILTERS */}
      <section className="mt-8 rounded-xl border border-white/[0.07] bg-[#111925] p-4">
        <div className="mb-4 flex items-center gap-2">
          <Shield
            size={15}
            className="text-blue-400"
          />

          <h2 className="text-xs font-semibold text-slate-200">
            Activity filters
          </h2>
        </div>

        <div className="grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-4">
          {/* SEARCH */}
          <div className="relative">
            <Search
              size={15}
              className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-500"
            />

            <input
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder="Search activity..."
              className="w-full rounded-lg border border-white/[0.08] bg-black/20 py-2.5 pl-10 pr-3 text-xs text-white outline-none placeholder:text-slate-600 focus:border-blue-500/50"
            />
          </div>

          {/* MODULE FILTER */}
          <select
            value={moduleFilter}
            onChange={(event) =>
              setModuleFilter(event.target.value)
            }
            className="rounded-lg border border-white/[0.08] bg-[#0D141E] px-3 py-2.5 text-xs text-slate-300 outline-none focus:border-blue-500/50"
          >
            {modules.map((module) => (
              <option
                key={module}
                value={module}
              >
                {module === "All"
                  ? "All modules"
                  : module}
              </option>
            ))}
          </select>

          {/* RESULT FILTER */}
          <select
            value={resultFilter}
            onChange={(event) =>
              setResultFilter(event.target.value)
            }
            className="rounded-lg border border-white/[0.08] bg-[#0D141E] px-3 py-2.5 text-xs text-slate-300 outline-none focus:border-blue-500/50"
          >
            <option value="All">All results</option>
            <option value="Success">Success</option>
            <option value="Failed">Failed</option>
            <option value="Stopped">Stopped</option>
          </select>

          {/* DATE FILTER */}
          <input
            type="date"
            value={dateFilter}
            onChange={(event) =>
              setDateFilter(event.target.value)
            }
            className="rounded-lg border border-white/[0.08] bg-[#0D141E] px-3 py-2.5 text-xs text-slate-300 outline-none [color-scheme:dark] focus:border-blue-500/50"
          />
        </div>

        <div className="mt-3 flex items-center justify-between">
          <p className="text-[10px] text-slate-500">
            Showing {filteredLogs.length} of {logs.length} events
          </p>

          <button
            type="button"
            onClick={resetFilters}
            className="text-[10px] text-blue-400 hover:text-blue-300"
          >
            Reset filters
          </button>
        </div>
      </section>

      {/* ACTIVITY TABLE */}
      <section className="mt-6 overflow-hidden rounded-xl border border-white/[0.07] bg-[#111925]">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/[0.07] px-5 py-4">
          <div>
            <h2 className="text-sm font-semibold">
              Activity timeline
            </h2>

            <p className="mt-1 text-[10px] text-slate-500">
              Latest recorded system events appear first.
            </p>
          </div>

          <div className="flex items-center gap-2 text-[10px] text-slate-500">
            <Activity size={13} />
            Organization audit storage
          </div>
        </div>

        {filteredLogs.length === 0 ? (
          <div className="px-5 py-16 text-center">
            <ClipboardList
              size={30}
              className="mx-auto text-slate-600"
            />

            <h3 className="mt-4 text-sm font-medium text-slate-300">
              {logs.length === 0
                ? "No audit events yet"
                : "No matching events"}
            </h3>

            <p className="mx-auto mt-2 max-w-sm text-xs leading-relaxed text-slate-500">
              {logs.length === 0
                ? "Actions recorded by connected modules will appear here."
                : "Try changing your search or filters to find an event."}
            </p>
          </div>
        ) : (
          <div className="divide-y divide-white/[0.05]">
            {filteredLogs.map((log) => {
              const expanded = expandedId === log.id;

              return (
                <div
                  key={log.id}
                  className="transition hover:bg-white/[0.015]"
                >
                  <button
                    type="button"
                    onClick={() =>
                      setExpandedId(
                        expanded ? null : log.id
                      )
                    }
                    aria-expanded={expanded}
                    className="grid w-full grid-cols-1 gap-3 px-5 py-4 text-left md:grid-cols-[minmax(0,2fr)_1fr_1fr_32px] md:items-center"
                  >
                    <div className="flex min-w-0 items-start gap-3">
                      <div className="mt-0.5 rounded-lg bg-blue-500/10 p-2 text-blue-400">
                        <ClipboardList size={15} />
                      </div>

                      <div className="min-w-0">
                        <p className="truncate text-xs font-medium text-slate-200">
                          {log.description}
                        </p>

                        <p className="mt-1 text-[10px] text-slate-500">
                          {readableAction(log.action)}
                        </p>
                      </div>
                    </div>

                    <div className="flex items-center gap-2 text-[11px] text-slate-400">
                      <span className="rounded-md border border-white/[0.07] bg-white/[0.03] px-2 py-1">
                        {log.module}
                      </span>
                    </div>

                    <div className="flex flex-wrap items-center gap-3">
                      <span
                        className={`inline-flex items-center gap-1.5 rounded-md border px-2 py-1 text-[10px] font-medium ${resultStyles[log.result]}`}
                      >
                        <ResultIcon result={log.result} />
                        {log.result}
                      </span>

                      <span className="text-[10px] text-slate-500">
                        {formatDate(log.timestamp)}
                      </span>
                    </div>

                    <div className="hidden justify-end text-slate-500 md:flex">
                      {expanded ? (
                        <ChevronUp size={16} />
                      ) : (
                        <ChevronDown size={16} />
                      )}
                    </div>
                  </button>

                  {/* EXPANDED EVENT DETAILS */}
                  {expanded && (
                    <div className="mx-5 mb-4 rounded-lg border border-white/[0.06] bg-black/20 p-4">
                      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                        <div>
                          <p className="text-[10px] uppercase tracking-wider text-slate-600">
                            Performed by
                          </p>

                          <p className="mt-2 flex items-center gap-2 text-xs text-slate-300">
                            <User
                              size={13}
                              className="text-slate-500"
                            />
                            {log.actor}
                          </p>
                        </div>

                        <div>
                          <p className="text-[10px] uppercase tracking-wider text-slate-600">
                            Timestamp
                          </p>

                          <p className="mt-2 flex items-center gap-2 text-xs text-slate-300">
                            <Clock3
                              size={13}
                              className="text-slate-500"
                            />
                            {formatDate(log.timestamp)}
                          </p>
                        </div>

                        <div>
                          <p className="text-[10px] uppercase tracking-wider text-slate-600">
                            Action
                          </p>

                          <p className="mt-2 text-xs text-slate-300">
                            {readableAction(log.action)}
                          </p>
                        </div>

                        <div>
                          <p className="text-[10px] uppercase tracking-wider text-slate-600">
                            Event ID
                          </p>

                          <p className="mt-2 break-all font-mono text-[10px] text-slate-400">
                            {log.id}
                          </p>
                        </div>

                        <div>
                          <p className="text-[10px] uppercase tracking-wider text-slate-600">
                            Organization ID
                          </p>

                          <p className="mt-2 break-all font-mono text-[10px] text-slate-400">
                            {log.organizationId ?? organizationId}
                          </p>
                        </div>
                      </div>

                      {log.metadata && (
                        <div className="mt-4 border-t border-white/[0.06] pt-3">
                          <p className="mb-2 text-[10px] uppercase tracking-wider text-slate-600">
                            Additional details
                          </p>

                          <pre className="overflow-x-auto whitespace-pre-wrap break-words rounded-lg bg-black/20 p-3 font-mono text-[10px] leading-relaxed text-slate-400">
                            {JSON.stringify(
                              log.metadata,
                              null,
                              2
                            )}
                          </pre>
                        </div>
                      )}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </section>

      <p className="mt-4 text-[10px] leading-relaxed text-slate-600">
        Audit events are currently stored in this browser and filtered
        by organization. Production audit records should eventually
        be written and protected by the backend.
      </p>
    </div>
  );
}