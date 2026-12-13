
import { useMemo, useState } from "react";
import {
  Activity,
  CheckCircle2,
  Clock3,
  Search,
  Square,
  XCircle,
  Workflow,
  RefreshCw,
  ChevronDown,
  ChevronUp,
  FileText,
} from "lucide-react";

type RunHistoryStatus = "running" | "completed" | "stopped" | "failed";

type WorkflowRunRecord = {
  id: string;
  workflowId: string;
  workflowName: string;
  status: RunHistoryStatus;
  startedAt: string;
  completedAt?: string;
  durationMs?: number;
  nodeCount: number;
  logs: string[];
};

const RUN_HISTORY_KEY = "nexus-workflow-run-history-v1";

const statusOptions = [
  "All",
  "completed",
  "failed",
  "stopped",
  "running",
] as const;

type StatusFilter = (typeof statusOptions)[number];

function loadRunHistory(): WorkflowRunRecord[] {
  try {
    const saved = localStorage.getItem(RUN_HISTORY_KEY);
    if (!saved) return [];

    const parsed: unknown = JSON.parse(saved);
    if (!Array.isArray(parsed)) return [];

    return (parsed as WorkflowRunRecord[]).map((record) =>
      record.status === "running"
        ? {
            ...record,
            status: "stopped" as RunHistoryStatus,
            completedAt: record.completedAt ?? record.startedAt,
          }
        : record
    );
  } catch {
    return [];
  }
}

function formatDate(value: string) {
  const date = new Date(value);

  if (Number.isNaN(date.getTime())) return "Unknown date";

  return date.toLocaleString(undefined, {
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

function formatDuration(durationMs?: number) {
  if (durationMs === undefined) return "Not recorded";

  if (durationMs < 1000) return `${durationMs} ms`;

  if (durationMs < 60000) {
    return `${(durationMs / 1000).toFixed(2)} sec`;
  }

  const minutes = Math.floor(durationMs / 60000);
  const seconds = Math.floor((durationMs % 60000) / 1000);

  return `${minutes}m ${seconds}s`;
}

function StatusBadge({ status }: { status: RunHistoryStatus }) {
  const config: Record<
    RunHistoryStatus,
    { label: string; className: string }
  > = {
    completed: {
      label: "Completed",
      className: "bg-emerald-500/10 text-emerald-400 border-emerald-500/20",
    },
    failed: {
      label: "Failed",
      className: "bg-red-500/10 text-red-400 border-red-500/20",
    },
    stopped: {
      label: "Stopped",
      className: "bg-amber-500/10 text-amber-400 border-amber-500/20",
    },
    running: {
      label: "Running",
      className: "bg-blue-500/10 text-blue-400 border-blue-500/20",
    },
  };

  const item = config[status];

  return (
    <span
      className={`inline-flex items-center rounded-md border px-2 py-1 text-[10px] font-medium ${item.className}`}
    >
      {item.label}
    </span>
  );
}

function StatusIcon({ status }: { status: RunHistoryStatus }) {
  if (status === "completed") {
    return <CheckCircle2 size={16} className="text-emerald-400" />;
  }

  if (status === "failed") {
    return <XCircle size={16} className="text-red-400" />;
  }

  if (status === "stopped") {
    return <Square size={15} className="text-amber-400" />;
  }

  return <Activity size={16} className="text-blue-400" />;
}

function MetricCard({
  label,
  value,
  icon: Icon,
  color,
}: {
  label: string;
  value: number;
  icon: typeof Activity;
  color: string;
}) {
  return (
    <div className="rounded-xl border border-white/[0.07] bg-[#111925] p-5">
      <div className="flex items-center justify-between">
        <p className="text-xs text-slate-400">{label}</p>
        <div className={`rounded-lg p-2 ${color}`}>
          <Icon size={17} />
        </div>
      </div>

      <p className="mt-4 text-2xl font-semibold tabular-nums text-white">
        {value}
      </p>
    </div>
  );
}

export default function WorkflowHistory() {
  const [records, setRecords] = useState<WorkflowRunRecord[]>(loadRunHistory);
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<StatusFilter>("All");
  const [selectedRunId, setSelectedRunId] = useState<string | null>(null);
  const [expandedLogs, setExpandedLogs] = useState<string[]>([]);

  const refreshHistory = () => {
    setRecords(loadRunHistory());
  };

  const filteredRecords = useMemo(() => {
    const query = search.trim().toLowerCase();

    return records.filter((record) => {
      const matchesSearch =
        !query ||
        record.workflowName.toLowerCase().includes(query) ||
        record.id.toLowerCase().includes(query) ||
        record.workflowId.toLowerCase().includes(query);

      const matchesStatus =
        statusFilter === "All" || record.status === statusFilter;

      return matchesSearch && matchesStatus;
    });
  }, [records, search, statusFilter]);

  //const selectedRun = records.find((record) => record.id === selectedRunId);

  const completedCount = records.filter(
    (record) => record.status === "completed"
  ).length;

  const failedCount = records.filter(
    (record) => record.status === "failed"
  ).length;

  const stoppedCount = records.filter(
    (record) => record.status === "stopped"
  ).length;

  const runningCount = records.filter(
    (record) => record.status === "running"
  ).length;

  const toggleLogs = (id: string) => {
    setExpandedLogs((current) =>
      current.includes(id)
        ? current.filter((item) => item !== id)
        : [...current, id]
    );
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
            <span className="text-blue-400">Workflow History</span>
          </div>

          <h1 className="mt-3 text-2xl font-semibold tracking-tight">
            Workflow History
          </h1>

          <p className="mt-2 text-xs text-slate-400">
            Review previous workflow executions, results and execution logs.
          </p>
        </div>

        <button
          onClick={refreshHistory}
          className="flex items-center gap-2 rounded-lg border border-white/[0.09] bg-white/[0.03] px-4 py-2.5 text-xs font-medium text-slate-300 transition hover:bg-white/[0.07]"
        >
          <RefreshCw size={14} />
          Refresh history
        </button>
      </div>

      {/* SUMMARY */}
      <div className="mt-8 grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <MetricCard
          label="Total executions"
          value={records.length}
          icon={Workflow}
          color="bg-blue-500/10 text-blue-400"
        />

        <MetricCard
          label="Successful"
          value={completedCount}
          icon={CheckCircle2}
          color="bg-emerald-500/10 text-emerald-400"
        />

        <MetricCard
          label="Failed"
          value={failedCount}
          icon={XCircle}
          color="bg-red-500/10 text-red-400"
        />

        <MetricCard
          label="Stopped"
          value={stoppedCount + runningCount}
          icon={Square}
          color="bg-amber-500/10 text-amber-400"
        />
      </div>

      {/* HISTORY TABLE */}
      <section className="mt-9">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-sm font-semibold">Execution records</h2>
            <p className="mt-1 text-[11px] text-slate-500">
              {filteredRecords.length} records found
            </p>
          </div>
        </div>

        {/* SEARCH AND FILTER */}
        <div className="mt-5 flex flex-col gap-3 sm:flex-row">
          <div className="relative flex-1">
            <Search
              size={15}
              className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-500"
            />

            <input
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder="Search workflow name or execution ID..."
              className="w-full rounded-lg border border-white/[0.08] bg-[#111925] py-2.5 pl-10 pr-4 text-xs text-white outline-none placeholder:text-slate-600 focus:border-blue-500/50"
            />
          </div>

          <select
            value={statusFilter}
            onChange={(event) =>
              setStatusFilter(event.target.value as StatusFilter)
            }
            className="rounded-lg border border-white/[0.08] bg-[#111925] px-3 py-2.5 text-xs text-slate-300 outline-none focus:border-blue-500/50 sm:w-48"
          >
            {statusOptions.map((option) => (
              <option key={option} value={option}>
                {option === "All"
                  ? "All statuses"
                  : option.charAt(0).toUpperCase() + option.slice(1)}
              </option>
            ))}
          </select>
        </div>

        {/* TABLE */}
        <div className="mt-4 overflow-hidden rounded-xl border border-white/[0.07] bg-[#111925]">
          <div className="hidden grid-cols-[minmax(180px,1.6fr)_130px_150px_110px_100px] gap-4 border-b border-white/[0.07] px-5 py-4 text-[10px] font-medium uppercase tracking-wider text-slate-500 lg:grid">
            <span>Workflow</span>
            <span>Status</span>
            <span>Started at</span>
            <span>Duration</span>
            <span>Details</span>
          </div>

          {filteredRecords.map((record) => {
            const logsOpen = expandedLogs.includes(record.id);

            return (
              <div
                key={record.id}
                className="border-b border-white/[0.05] last:border-b-0"
              >
                <div className="grid grid-cols-1 gap-3 px-5 py-4 transition hover:bg-white/[0.02] lg:grid-cols-[minmax(180px,1.6fr)_130px_150px_110px_100px] lg:items-center lg:gap-4">
                  <div className="flex min-w-0 items-center gap-3">
                    <div className="rounded-lg bg-blue-500/10 p-2.5 text-blue-400">
                      <Workflow size={17} />
                    </div>

                    <div className="min-w-0">
                      <p className="truncate text-xs font-semibold text-slate-200">
                        {record.workflowName}
                      </p>
                      <p className="mt-1 truncate font-mono text-[9px] text-slate-600">
                        ID: {record.id}
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center gap-2">
                    <span className="text-[10px] text-slate-500 lg:hidden">
                      Status:
                    </span>
                    <StatusBadge status={record.status} />
                  </div>

                  <div>
                    <span className="text-[10px] text-slate-500 lg:hidden">
                      Started:
                    </span>
                    <p className="text-[10px] text-slate-400">
                      {formatDate(record.startedAt)}
                    </p>
                  </div>

                  <div>
                    <span className="text-[10px] text-slate-500 lg:hidden">
                      Duration:
                    </span>
                    <p className="text-[10px] tabular-nums text-slate-400">
                      {formatDuration(record.durationMs)}
                    </p>
                  </div>

                  <div className="flex items-center gap-1">
                    <button
                      onClick={() =>
                        setSelectedRunId((current) =>
                          current === record.id ? null : record.id
                        )
                      }
                      className="rounded-lg px-2.5 py-2 text-[10px] font-medium text-blue-400 transition hover:bg-blue-500/10"
                    >
                      {selectedRunId === record.id ? "Close" : "View"}
                    </button>

                    <button
                      onClick={() => toggleLogs(record.id)}
                      title="Toggle execution logs"
                      className="rounded-lg p-2 text-slate-500 transition hover:bg-white/[0.06] hover:text-white"
                    >
                      {logsOpen ? (
                        <ChevronUp size={14} />
                      ) : (
                        <ChevronDown size={14} />
                      )}
                    </button>
                  </div>
                </div>

                {/* EXECUTION DETAILS */}
                {selectedRunId === record.id && (
                  <div className="mx-4 mb-4 rounded-xl border border-blue-500/15 bg-blue-500/[0.04] p-4">
                    <div className="flex items-center gap-2">
                      <FileText size={15} className="text-blue-400" />
                      <h3 className="text-xs font-semibold text-slate-200">
                        Execution details
                      </h3>
                    </div>

                    <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
                      <div>
                        <p className="text-[10px] text-slate-500">
                          Workflow ID
                        </p>
                        <p className="mt-1 break-all font-mono text-[10px] text-slate-300">
                          {record.workflowId}
                        </p>
                      </div>

                      <div>
                        <p className="text-[10px] text-slate-500">
                          Execution ID
                        </p>
                        <p className="mt-1 break-all font-mono text-[10px] text-slate-300">
                          {record.id}
                        </p>
                      </div>

                      <div>
                        <p className="text-[10px] text-slate-500">
                          Nodes executed
                        </p>
                        <p className="mt-1 text-xs text-slate-300">
                          {record.nodeCount}
                        </p>
                      </div>

                      <div>
                        <p className="text-[10px] text-slate-500">
                          Completed at
                        </p>
                        <p className="mt-1 text-[10px] text-slate-300">
                          {record.completedAt
                            ? formatDate(record.completedAt)
                            : "Not completed"}
                        </p>
                      </div>
                    </div>

                    {record.logs.length > 0 && (
                      <div className="mt-4">
                        <button
                          onClick={() => toggleLogs(record.id)}
                          className="text-[10px] font-medium text-blue-400 hover:text-blue-300"
                        >
                          {logsOpen ? "Hide execution logs" : "Show execution logs"}
                        </button>
                      </div>
                    )}
                  </div>
                )}

                {/* LOGS */}
                {logsOpen && (
                  <div className="mx-4 mb-4 rounded-xl border border-white/[0.06] bg-black/20 p-4">
                    <div className="mb-3 flex items-center gap-2">
                      <Clock3 size={13} className="text-slate-500" />
                      <span className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                        Execution logs
                      </span>
                    </div>

                    {record.logs.length === 0 ? (
                      <p className="text-[10px] text-slate-600">
                        No logs were recorded for this execution.
                      </p>
                    ) : (
                      <div className="max-h-52 space-y-2 overflow-y-auto">
                        {record.logs.map((log, index) => (
                          <p
                            key={`${record.id}-log-${index}`}
                            className="break-words font-mono text-[10px] leading-relaxed text-slate-400"
                          >
                            {log}
                          </p>
                        ))}
                      </div>
                    )}
                  </div>
                )}
              </div>
            );
          })}

          {/* EMPTY STATE */}
          {filteredRecords.length === 0 && (
            <div className="px-5 py-16 text-center">
              <Clock3 size={30} className="mx-auto text-slate-600" />

              <h3 className="mt-4 text-sm font-medium text-slate-300">
                No execution records found
              </h3>

              <p className="mt-2 text-xs text-slate-500">
                Run a workflow in Workflow Studio to generate execution history.
              </p>

              {(search || statusFilter !== "All") && (
                <button
                  onClick={() => {
                    setSearch("");
                    setStatusFilter("All");
                  }}
                  className="mt-4 text-xs text-blue-400 hover:text-blue-300"
                >
                  Clear filters
                </button>
              )}
            </div>
          )}
        </div>
      </section>

      {/* DATA SOURCE NOTE */}
      <p className="mt-5 text-[10px] text-slate-600">
        Execution records are currently stored locally in this browser. Backend
        synchronization can be added when the execution API is ready.
      </p>
    </div>
  );
}
