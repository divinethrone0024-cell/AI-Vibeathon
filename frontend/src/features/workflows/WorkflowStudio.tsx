import { useEffect, useMemo, useRef, useState } from "react";
import {
  Activity,
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  Clock3,
  Copy,
  Filter,
  Loader2,
  Lock,
  Play,
  Plus,
  RotateCcw,
  Save,
  Search,
  Shield,
  Square,
  Trash2,
  Video,
  Workflow,
  X,
  XCircle,
} from "lucide-react";
import type { Edge } from "@xyflow/react";

import {
  getCurrentUser,
  hasPermission,
  type UserPermission,
} from "../../auth/auth";
import { writeAuditLog } from "../../lib/auditLog";
import { EditorPage } from "../editor/EditorPage";
import { useEditor, type FlowNode } from "../editor/store";
import {
  validateWorkflow,
  type ValidationResult,
  type ValidationIssue,
} from "../editor/validation";
import { defOf } from "../../api/mocks/catalog";

// --------------------------------------------------
// TYPES
// --------------------------------------------------

type WorkflowStatus = "Draft" | "Ready" | "Active";

type WorkflowGraph = {
  nodes: FlowNode[];
  edges: Edge[];
};

type WorkflowItem = {
  id: string;
  organizationId?: string;
  name: string;
  description: string;
  category: string;
  status: WorkflowStatus;
  version: number;
  updatedAt: string;
  graph?: WorkflowGraph;
};

type ExecutionState = "idle" | "running" | "completed" | "stopped" | "failed";

type RunHistoryStatus = "running" | "completed" | "stopped" | "failed";

type WorkflowRunRecord = {
  id: string;
  organizationId?: string;
  workflowId: string;
  workflowName: string;
  status: RunHistoryStatus;
  startedAt: string;
  completedAt?: string;
  durationMs?: number;
  nodeCount: number;
  logs: string[];
};

type TemplateDefinition = {
  id: string;
  name: string;
  description: string;
  category: string;
  icon: typeof Activity;
  color: string;
  nodeTypes: string[];
  nodeParams?: Record<string, Record<string, unknown>>;
};

type WorkflowStudioProps = {
  organizationId?: string;
};

const STORAGE_KEY = "nexus-workflows-v1";
const RUN_HISTORY_KEY = "nexus-workflow-run-history-v1";
const WORKFLOW_CHANGE_EVENT = "nexus-workflows-change";

// --------------------------------------------------
// DEFAULT WORKFLOWS
// --------------------------------------------------

const starterWorkflows: WorkflowItem[] = [
  {
    id: "workflow-unattended",
    name: "Unattended Object Detection",
    description: "Detect and flag unattended objects in monitored areas.",
    category: "Object Detection",
    status: "Draft",
    version: 1,
    updatedAt: new Date().toISOString(),
  },
];

// --------------------------------------------------
// ORGANIZATION-SCOPED STORAGE HELPERS
// --------------------------------------------------

/**
 * Reads an array from localStorage safely.
 */
function readStorageArray<T>(key: string): T[] {
  try {
    const saved = localStorage.getItem(key);

    if (!saved) return [];

    const parsed = JSON.parse(saved);

    return Array.isArray(parsed) ? parsed : [];
  } catch (error) {
    console.error(`NEXUS Vision: Could not read ${key}.`, error);
    return [];
  }
}

/**
 * Returns records belonging to the requested organization.
 *
 * Organization mode:
 * - Only records with the matching organizationId are returned.
 * - Legacy unscoped records are deliberately excluded.
 *
 * Standalone mode:
 * - Only unscoped records are returned.
 * - Organization-specific records remain isolated.
 */
function getScopedRecords<T extends { organizationId?: string }>(
  records: T[],
  organizationId?: string
): T[] {
  if (organizationId) {
    return records.filter(
      (record) => record.organizationId === organizationId
    );
  }

  return records.filter((record) => !record.organizationId);
}

/**
 * Saves the current scope without overwriting other organizations.
 *
 * This is important because all organizations share the same browser
 * localStorage keys. Saving one organization's workflows must not
 * delete another organization's workflows.
 */
function saveScopedRecords<T extends { organizationId?: string }>(
  key: string,
  records: T[],
  organizationId?: string
) {
  try {
    const existingRecords = readStorageArray<T>(key);

    const recordsFromOtherScopes = existingRecords.filter((record) => {
      if (organizationId) {
        return record.organizationId !== organizationId;
      }

      return Boolean(record.organizationId);
    });

    const updatedRecords = [
      ...recordsFromOtherScopes,
      ...records,
    ];

    localStorage.setItem(key, JSON.stringify(updatedRecords));

    return true;
  } catch (error) {
    console.error(`NEXUS Vision: Could not save ${key}.`, error);
    return false;
  }
}

/**
 * Notifies other parts of the application that workflow data changed.
 *
 * OrganizationAdminPage listens for this event and refreshes its
 * dashboard data.
 */
function notifyWorkflowChange() {
  window.dispatchEvent(new Event(WORKFLOW_CHANGE_EVENT));
}

/**
 * Loads workflows for the requested organization.
 */
function loadWorkflows(organizationId?: string): WorkflowItem[] {
  const savedRecords = readStorageArray<WorkflowItem>(STORAGE_KEY);

  const scopedRecords = getScopedRecords(
    savedRecords,
    organizationId
  );

  if (scopedRecords.length > 0) {
    return scopedRecords;
  }

  // Give every organization its own starter workflow.
  if (organizationId) {
    return starterWorkflows.map((workflow) => ({
      ...workflow,
      id: crypto.randomUUID(),
      organizationId,
      updatedAt: new Date().toISOString(),
    }));
  }

  // Standalone mode retains the original starter workflow behavior.
  if (savedRecords.length === 0) {
    return starterWorkflows;
  }

  return [];
}

/**
 * Loads run history for the requested organization.
 */
function loadRunHistory(
  organizationId?: string
): WorkflowRunRecord[] {
  const savedRecords =
    readStorageArray<WorkflowRunRecord>(RUN_HISTORY_KEY);

  const scopedRecords = getScopedRecords(
    savedRecords,
    organizationId
  );

  // A run still marked "running" after a page reload was interrupted.
  return scopedRecords.map((record) =>
    record.status === "running"
      ? {
          ...record,
          status: "stopped" as RunHistoryStatus,
          completedAt: record.completedAt ?? record.startedAt,
        }
      : record
  );
}

// --------------------------------------------------
// TEMPLATES
// --------------------------------------------------

const templates: TemplateDefinition[] = [
  {
    id: "unattended",
    name: "Unattended Object Detection",
    description:
      "Detect and flag objects left unattended in monitored areas, then send events for operator review.",
    category: "Object Detection",
    icon: Activity,
    color: "text-blue-400 bg-blue-500/10",
    nodeTypes: [
      "video_input",
      "detector",
      "tracker",
      "unattended_rule",
      "alert",
    ],
    nodeParams: {
      detector: {
        classes: ["person", "bag"],
      },
      unattended_rule: {
        min_seconds: 20,
        radius: 0.15,
      },
      alert: {
        severity: "high",
      },
    },
  },
  {
    id: "restricted-zone",
    name: "Restricted Zone Monitoring",
    description:
      "Monitor a restricted area, track detected objects, and flag zone entry for operator review.",
    category: "Zone Monitoring",
    icon: Shield,
    color: "text-amber-400 bg-amber-500/10",
    nodeTypes: [
      "video_input",
      "detector",
      "tracker",
      "zone_rule",
      "alert",
    ],
    nodeParams: {
      detector: {
        classes: ["person"],
      },
      zone_rule: {
        min_seconds: 3,
        classes: ["person"],
      },
      alert: {
        severity: "high",
      },
    },
  },
  {
    id: "people-detection",
    name: "People Detection",
    description:
      "Detect people in a video stream and track their movement across frames.",
    category: "Detection",
    icon: Video,
    color: "text-indigo-400 bg-indigo-500/10",
    nodeTypes: [
      "video_input",
      "detector",
      "tracker",
    ],
    nodeParams: {
      detector: {
        classes: ["person"],
      },
    },
  },
];

// --------------------------------------------------
// GRAPH HELPERS
// --------------------------------------------------

function cloneGraph(nodes: FlowNode[], edges: Edge[]): WorkflowGraph {
  return JSON.parse(JSON.stringify({ nodes, edges })) as WorkflowGraph;
}

/**
 * Creates a real workflow graph using registered catalog nodes.
 *
 * Every node:
 * - Uses a registered catalog type.
 * - Gets its default parameters from defOf().
 * - Uses the same React Flow node structure as the editor store.
 *
 * Every edge:
 * - Uses real catalog input/output handle IDs.
 * - Connects only ports with matching data types.
 */

function buildTemplateGraph(template: TemplateDefinition): WorkflowGraph {
  const nodes: FlowNode[] = template.nodeTypes.map((type, index) => {
    const definition = defOf(type);

    const params: Record<string, unknown> = {};

    definition.params.forEach((param) => {
      if (param.default !== undefined) {
        params[param.key] = param.default;
      }
    });

    Object.assign(params, template.nodeParams?.[type] ?? {});

    return {
      id: `template-${index + 1}`,
      type: "base",
      position: {
        x: 180,
        y: 60 + index * 190,
      },
      data: {
        type,
        params,
        status: "idle",
      },
    } as FlowNode;
  });

  const edges: Edge[] = [];

  for (let index = 0; index < nodes.length - 1; index += 1) {
    const sourceNode = nodes[index];
    const targetNode = nodes[index + 1];

    const sourceDefinition = defOf(sourceNode.data.type);
    const targetDefinition = defOf(targetNode.data.type);

    const matchingConnection = sourceDefinition.outputs
      .map((output) => {
        const matchingInput = targetDefinition.inputs.find(
          (input) => input.dataType === output.dataType
        );

        if (!matchingInput) return null;

        return {
          output,
          input: matchingInput,
        };
      })
      .find(Boolean);

    if (!matchingConnection) {
      throw new Error(
        `Cannot connect ${sourceDefinition.label} to ${targetDefinition.label}: no matching port data types.`
      );
    }

    edges.push({
      id: `${sourceNode.id}-${targetNode.id}`,
      source: sourceNode.id,
      target: targetNode.id,
      sourceHandle: matchingConnection.output.id,
      targetHandle: matchingConnection.input.id,
      animated: true,
    });
  }

  return {
    nodes,
    edges,
  };
}

// --------------------------------------------------
// STATUS BADGE
// --------------------------------------------------

function StatusBadge({ status }: { status: WorkflowStatus }) {
  const styles: Record<WorkflowStatus, string> = {
    Draft: "bg-slate-500/10 text-slate-400",
    Ready: "bg-emerald-500/10 text-emerald-400",
    Active: "bg-blue-500/10 text-blue-400",
  };

  return (
    <span className={`rounded-md px-2 py-1 text-[10px] font-medium ${styles[status]}`}>
      {status}
    </span>
  );
}

// --------------------------------------------------
// VALIDATION ISSUE
// --------------------------------------------------

function IssueRow({
  issue,
  onClick,
}: {
  issue: ValidationIssue;
  onClick: () => void;
}) {
  const isError = issue.severity === "error";

  return (
    <button
      onClick={onClick}
      className="flex w-full items-start gap-3 border-b border-white/[0.05] px-4 py-3 text-left transition hover:bg-white/[0.03]"
    >
      {isError ? (
        <XCircle size={15} className="mt-0.5 shrink-0 text-red-400" />
      ) : (
        <AlertTriangle size={15} className="mt-0.5 shrink-0 text-amber-400" />
      )}

      <span className="min-w-0 flex-1">
        <span className={`block text-[11px] font-medium ${isError ? "text-red-300" : "text-amber-300"}`}>
          {issue.code.replaceAll("_", " ")}
        </span>
        <span className="mt-1 block text-[11px] leading-relaxed text-slate-400">
          {issue.message}
        </span>
      </span>

      {issue.nodeId && (
        <span className="shrink-0 text-[9px] text-slate-600">
          View node
        </span>
      )}
    </button>
  );
}

// --------------------------------------------------
// WORKFLOW STUDIO
// --------------------------------------------------

export default function WorkflowStudio({
  organizationId,
}: WorkflowStudioProps) {
  // ------------------------------------------------
  // PERMISSIONS
  //
  // Frontend permission checks for the demo. The backend must enforce
  // the same permissions before production deployment.
  // ------------------------------------------------

  const currentUser = useMemo(() => getCurrentUser(), []);
  const userRole = currentUser?.role;

  const can = (permission: UserPermission): boolean => {
    return Boolean(userRole && hasPermission(userRole, permission));
  };

  const canViewWorkflows = can("workflows.view");
  const canCreateWorkflows = can("workflows.create");
  const canUpdateWorkflows = can("workflows.update");
  const canDeleteWorkflows = can("workflows.delete");
  const canDuplicateWorkflows = can("workflows.duplicate");
  const canValidateWorkflows = can("workflows.validate");
  const canExecuteWorkflows = can("workflows.execute");
  const canViewHistory = can("workflows.history.view");

  // Only users who can change workflow data may write to localStorage.
  const canPersistWorkflows =
    canCreateWorkflows ||
    canUpdateWorkflows ||
    canDeleteWorkflows ||
    canDuplicateWorkflows ||
    canValidateWorkflows ||
    canExecuteWorkflows;

  const [workflows, setWorkflows] = useState<WorkflowItem[]>(
    () => loadWorkflows(organizationId)
  );

  const [selectedWorkflow, setSelectedWorkflow] =
    useState<WorkflowItem | null>(null);

  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState("All");
  const [showCreate, setShowCreate] = useState(false);
  const [workflowName, setWorkflowName] = useState("");

  // Editor controls
  const [validationResult, setValidationResult] =
    useState<ValidationResult | null>(null);
  const [showValidation, setShowValidation] = useState(false);
  const [executionState, setExecutionState] =
    useState<ExecutionState>("idle");
  const [executionIndex, setExecutionIndex] = useState(0);
  const [executionOrder, setExecutionOrder] = useState<string[]>([]);
  const [executionLog, setExecutionLog] = useState<string[]>([]);
  const [saveMessage, setSaveMessage] = useState("");

  // Run history
  const [runHistory, setRunHistory] = useState<WorkflowRunRecord[]>(
    () => loadRunHistory(organizationId)
  );

  const [showRunHistory, setShowRunHistory] = useState(false);

  const currentRunId = useRef<string | null>(null);
  const runStartedAt = useRef<number | null>(null);
  const executionLogsRef = useRef<string[]>([]);

  const executionTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const executionToken = useRef(0);
  const executionIndexRef = useRef(0);
  const executionOrderRef = useRef<string[]>([]);

  const isRunning = executionState === "running";

  // ------------------------------------------------
  // PERSIST WORKFLOW METADATA AND GRAPHS
  // ------------------------------------------------

  useEffect(() => {
    if (!canPersistWorkflows) return;

    const saved = saveScopedRecords(
      STORAGE_KEY,
      workflows,
      organizationId
    );

    if (saved) {
      notifyWorkflowChange();
    }
  }, [workflows, organizationId, canPersistWorkflows]);

  // ------------------------------------------------
  // PERSIST RUN HISTORY
  // ------------------------------------------------

  useEffect(() => {
    if (!canExecuteWorkflows) return;

    saveScopedRecords(
      RUN_HISTORY_KEY,
      runHistory,
      organizationId
    );
  }, [runHistory, organizationId, canExecuteWorkflows]);

  // ------------------------------------------------
  // RUN HISTORY RECORDING
  // ------------------------------------------------

  const createRunHistory = (
    status: RunHistoryStatus,
    nodeCount: number
  ) => {
    if (!selectedWorkflow) return;

    const now = new Date();
    const id = crypto.randomUUID();

    const record: WorkflowRunRecord = {
      id,
      organizationId,
      workflowId: selectedWorkflow.id,
      workflowName: selectedWorkflow.name,
      status,
      startedAt: now.toISOString(),
      completedAt: status === "running" ? undefined : now.toISOString(),
      durationMs: status === "running" ? undefined : 0,
      nodeCount,
      logs: [...executionLogsRef.current],
    };

    if (status === "running") {
      currentRunId.current = id;
      runStartedAt.current = Date.now();
    }

    setRunHistory((current) => [record, ...current].slice(0, 100));
  };

  const finishRunHistory = (status: RunHistoryStatus) => {
    const runId = currentRunId.current;

    if (!runId) return;

    const completedAt = new Date().toISOString();

    const durationMs = runStartedAt.current
      ? Date.now() - runStartedAt.current
      : 0;

    setRunHistory((current) =>
      current.map((record) =>
        record.id === runId
          ? {
              ...record,
              status,
              completedAt,
              durationMs,
              logs: [...executionLogsRef.current],
            }
          : record
      )
    );

    currentRunId.current = null;
    runStartedAt.current = null;
  };

  // ------------------------------------------------
  // EXECUTION CLEANUP
  // ------------------------------------------------

  const stopExecution = (showStopped = true) => {
    if (executionState === "running") {
      finishRunHistory("stopped");
    }

    executionToken.current += 1;

    if (executionTimer.current) {
      clearTimeout(executionTimer.current);
      executionTimer.current = null;
    }

    setExecutionState(showStopped ? "stopped" : "idle");
  };

  useEffect(() => {
    return () => {
      finishRunHistory("stopped");

      executionToken.current += 1;

      if (executionTimer.current) {
        clearTimeout(executionTimer.current);
      }
    };
  }, []);

  // ------------------------------------------------
  // LOAD AND AUTO-SAVE SELECTED WORKFLOW GRAPH
  //
  // Auto-save only runs for users who can update workflows.
  // ------------------------------------------------

  useEffect(() => {
    if (!selectedWorkflow) return;

    const workflowId = selectedWorkflow.id;

    if (selectedWorkflow.graph) {
      useEditor.getState().loadGraph(
        selectedWorkflow.graph.nodes,
        selectedWorkflow.graph.edges
      );
    } else {
      useEditor.getState().loadGraph([], []);

      if (canUpdateWorkflows) {
        const emptyGraph = cloneGraph([], []);

        setWorkflows((current) =>
          current.map((workflow) =>
            workflow.id === workflowId
              ? { ...workflow, graph: emptyGraph }
              : workflow
          )
        );
      }
    }

    if (!canUpdateWorkflows) {
      return;
    }

    const unsubscribe = useEditor.subscribe((state, previousState) => {
      if (
        state.nodes === previousState.nodes &&
        state.edges === previousState.edges
      ) {
        return;
      }

      const graph = cloneGraph(state.nodes, state.edges);

      setWorkflows((current) =>
        current.map((workflow) =>
          workflow.id === workflowId
            ? {
                ...workflow,
                graph,
                updatedAt: new Date().toISOString(),
              }
            : workflow
        )
      );
    });

    return unsubscribe;
  }, [selectedWorkflow?.id, canUpdateWorkflows]);

  // ------------------------------------------------
  // CURRENT GRAPH
  // ------------------------------------------------

  const getCurrentGraph = () => {
    const state = useEditor.getState();

    return {
      nodes: state.nodes,
      edges: state.edges,
    };
  };

  // ------------------------------------------------
  // VALIDATE WORKFLOW
  // ------------------------------------------------

  const handleValidate = () => {
    if (!canValidateWorkflows) return;

    const graph = getCurrentGraph();
    const result = validateWorkflow(graph);

    setValidationResult(result);
    setShowValidation(true);

    setExecutionLog((current) => [
      `[${new Date().toLocaleTimeString()}] Validation completed: ${result.errors.length} errors, ${result.warnings.length} warnings.`,
      ...current,
    ]);

    if (result.valid && canUpdateWorkflows) {
      setWorkflows((current) =>
        current.map((workflow) =>
          workflow.id === selectedWorkflow?.id
            ? {
                ...workflow,
                status: "Ready",
                updatedAt: new Date().toISOString(),
              }
            : workflow
        )
      );

      setSelectedWorkflow((current) =>
        current ? { ...current, status: "Ready" } : current
      );
    }

    return result;
  };

  // ------------------------------------------------
  // SAVE WORKFLOW
  // ------------------------------------------------

  const handleSave = () => {
    if (!canUpdateWorkflows) return;

    if (!selectedWorkflow) return;

    const graph = getCurrentGraph();
    const result = validateWorkflow(graph);
    const now = new Date().toISOString();

    const nextStatus: WorkflowStatus = result.valid ? "Ready" : "Draft";

    const updatedWorkflow: WorkflowItem = {
      ...selectedWorkflow,
      organizationId,
      graph: cloneGraph(graph.nodes, graph.edges),
      status: nextStatus,
      updatedAt: now,
    };

    setWorkflows((current) =>
      current.map((workflow) =>
        workflow.id === selectedWorkflow.id ? updatedWorkflow : workflow
      )
    );

    setSelectedWorkflow(updatedWorkflow);
    setValidationResult(result);
    setSaveMessage("Workflow saved");

    writeAuditLog({
      action: "workflow.updated",
      module: "Workflow Studio",
      description: `Updated workflow: ${selectedWorkflow.name}`,
      result: "Success",
      metadata: {
        organizationId,
        workflowId: selectedWorkflow.id,
        workflowName: selectedWorkflow.name,
        nodeCount: graph.nodes.length,
        edgeCount: graph.edges.length,
        status: nextStatus,
      },
    });

    window.setTimeout(() => setSaveMessage(""), 2500);
  };

  // ------------------------------------------------
  // EXECUTION LOG
  // ------------------------------------------------

  const addLog = (message: string) => {
    const entry = `[${new Date().toLocaleTimeString()}] ${message}`;

    executionLogsRef.current = [
      entry,
      ...executionLogsRef.current,
    ];

    setExecutionLog((current) => [entry, ...current]);
  };

  // ------------------------------------------------
  // RUN WORKFLOW
  // ------------------------------------------------

  const handleRun = () => {
    if (!canExecuteWorkflows) return;

    if (!selectedWorkflow) return;

    if (executionState === "running") return;

    const graph = getCurrentGraph();
    const result = validateWorkflow(graph);

    executionLogsRef.current = [];
    setExecutionLog([]);

    setValidationResult(result);
    setShowValidation(true);

    if (!result.valid) {
      setExecutionState("failed");
      addLog(`Execution blocked: ${result.errors.length} validation error(s).`);
      createRunHistory("failed", graph.nodes.length);

      writeAuditLog({
        action: "workflow.execution_failed",
        module: "Workflow Studio",
        description: `Execution blocked for ${selectedWorkflow.name}: validation failed`,
        result: "Failed",
        metadata: {
          organizationId,
          workflowId: selectedWorkflow.id,
          workflowName: selectedWorkflow.name,
          errors: result.errors.length,
        },
      });

      return;
    }

    if (result.executionOrder.length === 0) {
      setExecutionState("failed");
      addLog("Execution could not start because no execution order was generated.");
      createRunHistory("failed", graph.nodes.length);

      writeAuditLog({
        action: "workflow.execution_failed",
        module: "Workflow Studio",
        description: `Execution could not start for ${selectedWorkflow.name}: no execution order`,
        result: "Failed",
        metadata: {
          organizationId,
          workflowId: selectedWorkflow.id,
          workflowName: selectedWorkflow.name,
        },
      });

      return;
    }

    const now = new Date().toISOString();

    const updatedWorkflow: WorkflowItem = {
      ...selectedWorkflow,
      organizationId,
      graph: cloneGraph(graph.nodes, graph.edges),
      status: "Ready",
      updatedAt: now,
    };

    if (canUpdateWorkflows) {
      setWorkflows((current) =>
        current.map((workflow) =>
          workflow.id === selectedWorkflow.id ? updatedWorkflow : workflow
        )
      );

      setSelectedWorkflow(updatedWorkflow);
    }

    executionToken.current += 1;
    const currentToken = executionToken.current;

    if (executionTimer.current) {
      clearTimeout(executionTimer.current);
      executionTimer.current = null;
    }

    executionIndexRef.current = 0;
    executionOrderRef.current = result.executionOrder;

    setExecutionOrder(result.executionOrder);
    setExecutionIndex(0);
    setExecutionState("running");
    setExecutionLog([]);
    setShowValidation(false);

    executionLogsRef.current = [];

    createRunHistory("running", result.executionOrder.length);

    writeAuditLog({
      action: "workflow.execution_started",
      module: "Workflow Studio",
      description: `Started workflow execution: ${selectedWorkflow.name}`,
      result: "Success",
      metadata: {
        organizationId,
        workflowId: selectedWorkflow.id,
        workflowName: selectedWorkflow.name,
        nodeCount: result.executionOrder.length,
      },
    });

    useEditor.getState().setAllNodeStatuses("idle");

    addLog("Workflow execution started.");
    addLog(`${result.executionOrder.length} node(s) queued for execution.`);

    const runNextNode = () => {
      if (executionToken.current !== currentToken) return;

      const currentIndex = executionIndexRef.current;
      const order = executionOrderRef.current;

      if (currentIndex >= order.length) {
        setExecutionState("completed");
        setExecutionIndex(order.length);

        addLog("Workflow execution completed successfully.");
        finishRunHistory("completed");

        writeAuditLog({
          action: "workflow.execution_completed",
          module: "Workflow Studio",
          description: `Completed workflow execution: ${selectedWorkflow.name}`,
          result: "Success",
          metadata: {
            organizationId,
            workflowId: selectedWorkflow.id,
            workflowName: selectedWorkflow.name,
            nodeCount: order.length,
          },
        });

        executionTimer.current = null;
        return;
      }

      const nodeId = order[currentIndex];

      setExecutionIndex(currentIndex + 1);
      useEditor.getState().setNodeStatus(nodeId, "running");

      addLog(`Running node ${currentIndex + 1}/${order.length}: ${nodeId}`);

      // Frontend demonstration only.
      // Replace this simulated delay with backend execution later.
      executionTimer.current = window.setTimeout(() => {
        if (executionToken.current !== currentToken) return;

        useEditor.getState().setNodeStatus(nodeId, "done");
        addLog(`Completed node: ${nodeId}`);

        executionIndexRef.current += 1;
        runNextNode();
      }, 900);
    };

    runNextNode();
  };

  // ------------------------------------------------
  // RESET EXECUTION
  // ------------------------------------------------

  const handleReset = () => {
    if (!canExecuteWorkflows) return;

    stopExecution(false);

    useEditor.getState().setAllNodeStatuses("idle");

    executionIndexRef.current = 0;
    executionOrderRef.current = [];

    setExecutionIndex(0);
    setExecutionOrder([]);
    setExecutionLog([]);
    setExecutionState("idle");
    setValidationResult(null);
    setShowValidation(false);

    addLog("Execution state has been reset.");
  };

  // ------------------------------------------------
  // SELECT NODE FROM VALIDATION ISSUE
  // ------------------------------------------------

  const handleIssueClick = (issue: ValidationIssue) => {
    if (issue.nodeId) {
      useEditor.getState().select(issue.nodeId);
    }
  };

  // ------------------------------------------------
  // SEARCH AND FILTER
  // ------------------------------------------------

  const filteredWorkflows = useMemo(() => {
    return workflows.filter((workflow) => {
      const matchesSearch =
        workflow.name.toLowerCase().includes(search.toLowerCase()) ||
        workflow.description.toLowerCase().includes(search.toLowerCase());

      const matchesFilter =
        filter === "All" || workflow.status === filter;

      return matchesSearch && matchesFilter;
    });
  }, [workflows, search, filter]);

  // ------------------------------------------------
  // CREATE WORKFLOW
  // ------------------------------------------------

  const createWorkflow = (
    name?: string,
    category = "Custom",
    graph: WorkflowGraph = { nodes: [], edges: [] },
    description = "New workflow. Configure your processing pipeline."
  ) => {
    if (!canCreateWorkflows) return;

    const cleanName = (name ?? workflowName).trim();

    if (!cleanName) return;

    const newWorkflow: WorkflowItem = {
      id: crypto.randomUUID(),
      organizationId,
      name: cleanName,
      description,
      category,
      status: "Draft",
      version: 1,
      updatedAt: new Date().toISOString(),
      graph: cloneGraph(graph.nodes, graph.edges),
    };

    setWorkflows((current) => [newWorkflow, ...current]);
    setSelectedWorkflow(newWorkflow);
    setWorkflowName("");
    setShowCreate(false);

    setValidationResult(null);
    setShowValidation(false);
    setExecutionState("idle");
    setExecutionIndex(0);
    setExecutionOrder([]);
    setExecutionLog([]);
    setShowRunHistory(false);

    writeAuditLog({
      action: "workflow.created",
      module: "Workflow Studio",
      description: `Created workflow: ${newWorkflow.name}`,
      result: "Success",
      metadata: {
        organizationId,
        workflowId: newWorkflow.id,
        workflowName: newWorkflow.name,
        category: newWorkflow.category,
        nodeCount: newWorkflow.graph?.nodes.length ?? 0,
      },
    });
  };

  // ------------------------------------------------
  // CREATE FROM TEMPLATE
  // ------------------------------------------------

  const createTemplateWorkflow = (template: TemplateDefinition) => {
    if (!canCreateWorkflows) return;

    try {
      const graph = buildTemplateGraph(template);

      createWorkflow(
        template.name,
        template.category,
        graph,
        template.description
      );
    } catch (error) {
      console.error("NEXUS Vision: Could not create workflow template.", error);

      window.alert(
        error instanceof Error
          ? error.message
          : "Could not create this workflow template."
      );
    }
  };

  // ------------------------------------------------
  // DUPLICATE WORKFLOW
  // ------------------------------------------------

  const duplicateWorkflow = (workflow: WorkflowItem) => {
    if (!canDuplicateWorkflows) return;

    const copy: WorkflowItem = {
      ...workflow,
      id: crypto.randomUUID(),
      organizationId,
      name: `${workflow.name} (Copy)`,
      status: "Draft",
      version: 1,
      updatedAt: new Date().toISOString(),
      graph: workflow.graph
        ? cloneGraph(workflow.graph.nodes, workflow.graph.edges)
        : { nodes: [], edges: [] },
    };

    setWorkflows((current) => [copy, ...current]);

    writeAuditLog({
      action: "workflow.duplicated",
      module: "Workflow Studio",
      description: `Duplicated workflow: ${workflow.name}`,
      result: "Success",
      metadata: {
        organizationId,
        originalWorkflowId: workflow.id,
        newWorkflowId: copy.id,
        newWorkflowName: copy.name,
      },
    });
  };

  // ------------------------------------------------
  // DELETE WORKFLOW
  // ------------------------------------------------

  const deleteWorkflow = (id: string) => {
    if (!canDeleteWorkflows) return;

    const confirmed = window.confirm(
      "Are you sure you want to delete this workflow?"
    );

    if (!confirmed) return;

    if (selectedWorkflow?.id === id) {
      stopExecution(false);
      setSelectedWorkflow(null);
    }

    setWorkflows((current) =>
      current.filter((workflow) => workflow.id !== id)
    );

    writeAuditLog({
      action: "workflow.deleted",
      module: "Workflow Studio",
      description: `Deleted workflow: ${workflows.find((workflow) => workflow.id === id)?.name ?? id}`,
      result: "Success",
      metadata: {
        organizationId,
        workflowId: id,
      },
    });
  };

  // ------------------------------------------------
  // OPEN WORKFLOW
  // ------------------------------------------------

  const openWorkflow = (workflow: WorkflowItem) => {
    if (!canViewWorkflows) return;

    stopExecution(false);

    setValidationResult(null);
    setShowValidation(false);
    setExecutionState("idle");
    setExecutionIndex(0);
    setExecutionOrder([]);
    setExecutionLog([]);
    setShowRunHistory(false);

    setSelectedWorkflow(workflow);
  };

  // ------------------------------------------------
  // FORMAT DATE
  // ------------------------------------------------

  const formatDate = (date: string) => {
    return new Date(date).toLocaleDateString(undefined, {
      day: "numeric",
      month: "short",
      year: "numeric",
    });
  };

  // ------------------------------------------------
  // ACCESS DENIED VIEW
  // ------------------------------------------------

  if (!canViewWorkflows) {
    return (
      <div className="flex min-h-full items-center justify-center bg-[#090D14] p-8 text-slate-100">
        <div className="max-w-sm rounded-2xl border border-white/[0.08] bg-[#111925] p-8 text-center">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-xl bg-red-500/10 text-red-400">
            <Lock size={22} />
          </div>

          <h2 className="mt-4 text-sm font-semibold text-slate-200">
            Access restricted
          </h2>

          <p className="mt-2 text-[11px] leading-relaxed text-slate-500">
            Your role does not have permission to view workflows.
            Contact your organization administrator if you need access.
          </p>
        </div>
      </div>
    );
  }

  // ------------------------------------------------
  // EDITOR VIEW
  // ------------------------------------------------

  if (selectedWorkflow) {
    const progress =
      executionOrder.length > 0
        ? Math.min((executionIndex / executionOrder.length) * 100, 100)
        : 0;

    const workflowRuns = runHistory.filter(
      (run) => run.workflowId === selectedWorkflow.id
    );

    return (
      <div className="flex h-full min-h-0 flex-col bg-[#090D14] text-slate-100">
        {/* EDITOR HEADER */}

        <div className="flex min-h-[60px] shrink-0 flex-wrap items-center justify-between gap-3 border-b border-white/[0.07] bg-[#101722] px-4 py-3">
          <div className="flex min-w-0 items-center gap-3">
            <button
              onClick={() => {
                stopExecution(false);
                setSelectedWorkflow(null);
              }}
              className="rounded-lg p-2 text-slate-400 hover:bg-white/[0.05] hover:text-white"
              title="Back to workflows"
            >
              <ArrowLeft size={17} />
            </button>

            <div className="min-w-0">
              <p className="truncate text-xs font-semibold text-white">
                {selectedWorkflow.name}
              </p>
              <p className="text-[10px] text-slate-500">
                Workflow Studio / Editor
              </p>
            </div>

            <StatusBadge status={selectedWorkflow.status} />

            {!canUpdateWorkflows && (
              <span className="flex items-center gap-1 rounded-md bg-amber-500/10 px-2 py-1 text-[10px] font-medium text-amber-400">
                <Lock size={10} />
                Read-only
              </span>
            )}
          </div>

          {/* EDITOR ACTIONS */}

          <div className="flex flex-wrap items-center gap-2">
            {canValidateWorkflows && (
              <button
                onClick={handleValidate}
                disabled={isRunning}
                className="flex items-center gap-2 rounded-lg border border-white/[0.09] bg-white/[0.03] px-3 py-2 text-[11px] font-medium text-slate-300 transition hover:bg-white/[0.07] disabled:opacity-40"
              >
                <Shield size={14} />
                Validate
              </button>
            )}

            {canUpdateWorkflows && (
              <button
                onClick={handleSave}
                disabled={isRunning}
                className="flex items-center gap-2 rounded-lg border border-white/[0.09] bg-white/[0.03] px-3 py-2 text-[11px] font-medium text-slate-300 transition hover:bg-white/[0.07] disabled:opacity-40"
              >
                <Save size={14} />
                Save
              </button>
            )}

            {canExecuteWorkflows &&
              (isRunning ? (
                <button
                  onClick={() => {
                    addLog("Execution stopped by user.");
                    stopExecution(true);

                    writeAuditLog({
                      action: "workflow.execution_stopped",
                      module: "Workflow Studio",
                      description: `Stopped workflow execution: ${selectedWorkflow.name}`,
                      result: "Stopped",
                      metadata: {
                        organizationId,
                        workflowId: selectedWorkflow.id,
                        workflowName: selectedWorkflow.name,
                      },
                    });

                    const state = useEditor.getState();

                    state.nodes.forEach((node) => {
                      if (node.data.status === "running") {
                        state.setNodeStatus(node.id, "idle");
                      }
                    });
                  }}
                  className="flex items-center gap-2 rounded-lg bg-red-500/15 px-3 py-2 text-[11px] font-semibold text-red-300 transition hover:bg-red-500/25"
                >
                  <Square size={13} />
                  Stop
                </button>
              ) : (
                <button
                  onClick={handleRun}
                  className="flex items-center gap-2 rounded-lg bg-blue-600 px-4 py-2 text-[11px] font-semibold text-white shadow-lg shadow-blue-600/10 transition hover:bg-blue-500"
                >
                  <Play size={13} fill="currentColor" />
                  Run
                </button>
              ))}

            {canExecuteWorkflows && (
              <button
                onClick={handleReset}
                disabled={isRunning}
                title="Reset execution"
                className="rounded-lg border border-white/[0.09] p-2 text-slate-400 transition hover:bg-white/[0.06] hover:text-white disabled:opacity-40"
              >
                <RotateCcw size={14} />
              </button>
            )}

            {canViewHistory && (
              <button
                onClick={() => setShowRunHistory((current) => !current)}
                className={`flex items-center gap-2 rounded-lg border px-3 py-2 text-[11px] font-medium transition ${
                  showRunHistory
                    ? "border-blue-500/30 bg-blue-500/10 text-blue-300"
                    : "border-white/[0.09] text-slate-400 hover:bg-white/[0.06] hover:text-white"
                }`}
              >
                <Clock3 size={14} />
                History
              </button>
            )}
          </div>
        </div>

        {/* STATUS STRIP */}

        <div className="flex shrink-0 flex-wrap items-center justify-between gap-3 border-b border-white/[0.06] bg-[#0D141E] px-5 py-2">
          <div className="flex items-center gap-2 text-[10px]">
            {executionState === "running" ? (
              <>
                <Loader2 size={13} className="animate-spin text-blue-400" />
                <span className="text-blue-300">Execution running</span>
              </>
            ) : executionState === "completed" ? (
              <>
                <CheckCircle2 size={13} className="text-emerald-400" />
                <span className="text-emerald-300">Execution completed</span>
              </>
            ) : executionState === "failed" ? (
              <>
                <XCircle size={13} className="text-red-400" />
                <span className="text-red-300">Execution blocked</span>
              </>
            ) : executionState === "stopped" ? (
              <>
                <Square size={12} className="text-amber-400" />
                <span className="text-amber-300">Execution stopped</span>
              </>
            ) : (
              <>
                <Activity size={13} className="text-slate-500" />
                <span className="text-slate-400">
                  {canUpdateWorkflows ? "Ready to configure" : "View only"}
                </span>
              </>
            )}
          </div>

          <div className="flex items-center gap-3">
            {validationResult && (
              <button
                onClick={() => setShowValidation((current) => !current)}
                className="text-[10px] text-slate-400 hover:text-white"
              >
                {validationResult.errors.length} errors · {validationResult.warnings.length} warnings
              </button>
            )}

            {saveMessage && (
              <span className="flex items-center gap-1 text-[10px] text-emerald-400">
                <CheckCircle2 size={12} />
                {saveMessage}
              </span>
            )}
          </div>
        </div>

        {/* EXECUTION PROGRESS */}

        {executionOrder.length > 0 && (
          <div className="shrink-0 border-b border-white/[0.06] bg-[#0D141E] px-5 py-3">
            <div className="mb-2 flex items-center justify-between">
              <span className="text-[10px] text-slate-400">
                Execution progress
              </span>
              <span className="text-[10px] tabular-nums text-slate-300">
                {executionState === "completed"
                  ? executionOrder.length
                  : executionIndex}{" "}
                / {executionOrder.length} nodes
              </span>
            </div>

            <div className="h-1.5 overflow-hidden rounded-full bg-white/[0.07]">
              <div
                className={`h-full rounded-full transition-all duration-300 ${
                  executionState === "failed"
                    ? "bg-red-500"
                    : executionState === "completed"
                    ? "bg-emerald-500"
                    : "bg-blue-500"
                }`}
                style={{ width: `${progress}%` }}
              />
            </div>
          </div>
        )}

        {/* WORKFLOW RUN HISTORY */}

        {canViewHistory && showRunHistory && (
          <div className="max-h-[280px] shrink-0 overflow-y-auto border-b border-white/[0.08] bg-[#111925]">
            <div className="sticky top-0 z-10 flex items-center justify-between border-b border-white/[0.06] bg-[#111925] px-4 py-3">
              <div className="flex items-center gap-2">
                <Clock3 size={15} className="text-blue-400" />
                <span className="text-xs font-semibold text-slate-200">
                  Workflow Run History
                </span>
                <span className="text-[10px] text-slate-500">
                  {workflowRuns.length} runs
                </span>
              </div>

              <button
                onClick={() => setShowRunHistory(false)}
                className="rounded-md p-1 text-slate-500 hover:bg-white/[0.06] hover:text-white"
              >
                <X size={15} />
              </button>
            </div>

            {workflowRuns.length === 0 ? (
              <div className="px-4 py-8 text-center">
                <Clock3 size={24} className="mx-auto text-slate-600" />
                <p className="mt-3 text-xs font-medium text-slate-300">
                  No execution history yet
                </p>
                <p className="mt-1 text-[10px] text-slate-500">
                  Run this workflow to create your first history record.
                </p>
              </div>
            ) : (
              <div className="divide-y divide-white/[0.05]">
                {workflowRuns.map((run) => (
                  <div key={run.id} className="px-4 py-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        {run.status === "completed" ? (
                          <CheckCircle2 size={14} className="text-emerald-400" />
                        ) : run.status === "failed" ? (
                          <XCircle size={14} className="text-red-400" />
                        ) : run.status === "stopped" ? (
                          <Square size={13} className="text-amber-400" />
                        ) : (
                          <Loader2 size={14} className="animate-spin text-blue-400" />
                        )}

                        <span className="text-[11px] font-medium capitalize text-slate-200">
                          {run.status}
                        </span>
                      </div>

                      <span className="text-[10px] text-slate-500">
                        {new Date(run.startedAt).toLocaleString()}
                      </span>
                    </div>

                    <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-[10px] text-slate-500">
                      <span>{run.nodeCount} nodes</span>
                      <span>
                        Duration:{" "}
                        {run.durationMs !== undefined
                          ? `${(run.durationMs / 1000).toFixed(2)}s`
                          : "In progress"}
                      </span>
                    </div>

                    {run.logs.length > 0 && (
                      <details className="mt-2">
                        <summary className="cursor-pointer text-[10px] text-blue-400 hover:text-blue-300">
                          View execution logs ({run.logs.length})
                        </summary>

                        <div className="mt-2 max-h-24 space-y-1 overflow-y-auto rounded-lg bg-black/20 p-2">
                          {run.logs.map((entry, index) => (
                            <p
                              key={`${run.id}-${index}`}
                              className="font-mono text-[9px] leading-relaxed text-slate-400"
                            >
                              {entry}
                            </p>
                          ))}
                        </div>
                      </details>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {/* VALIDATION PANEL */}

        {showValidation && validationResult && (
          <div className="max-h-[260px] shrink-0 overflow-y-auto border-b border-white/[0.08] bg-[#111925]">
            <div className="sticky top-0 z-10 flex items-center justify-between border-b border-white/[0.06] bg-[#111925] px-4 py-3">
              <div className="flex items-center gap-2">
                {validationResult.valid ? (
                  <CheckCircle2 size={15} className="text-emerald-400" />
                ) : (
                  <XCircle size={15} className="text-red-400" />
                )}

                <span className="text-xs font-semibold text-slate-200">
                  Validation {validationResult.valid ? "passed" : "failed"}
                </span>

                <span className="text-[10px] text-slate-500">
                  {validationResult.errors.length} errors ·{" "}
                  {validationResult.warnings.length} warnings
                </span>
              </div>

              <button
                onClick={() => setShowValidation(false)}
                className="rounded-md p-1 text-slate-500 hover:bg-white/[0.06] hover:text-white"
              >
                <X size={15} />
              </button>
            </div>

            {validationResult.issues.length === 0 ? (
              <div className="px-4 py-5 text-center text-[11px] text-emerald-300">
                No validation issues found. Your workflow is ready.
              </div>
            ) : (
              validationResult.issues.map((issue) => (
                <IssueRow
                  key={issue.id}
                  issue={issue}
                  onClick={() => handleIssueClick(issue)}
                />
              ))
            )}
          </div>
        )}

        {/* EDITOR */}

        <div className="min-h-0 flex-1">
          <EditorPage />
        </div>

        {/* EXECUTION LOG */}

        {executionLog.length > 0 && (
          <div className="max-h-[145px] shrink-0 overflow-y-auto border-t border-white/[0.07] bg-[#0C121B]">
            <div className="sticky top-0 flex items-center justify-between border-b border-white/[0.05] bg-[#0C121B] px-4 py-2">
              <span className="text-[10px] font-semibold uppercase tracking-wider text-slate-500">
                Execution log
              </span>
              <button
                onClick={() => setExecutionLog([])}
                className="text-[10px] text-slate-600 hover:text-slate-300"
              >
                Clear
              </button>
            </div>

            <div className="space-y-1 px-4 py-2">
              {executionLog.map((entry, index) => (
                <p
                  key={`${entry}-${index}`}
                  className="font-mono text-[10px] leading-relaxed text-slate-400"
                >
                  {entry}
                </p>
              ))}
            </div>
          </div>
        )}
      </div>
    );
  }

  // ------------------------------------------------
  // STATISTICS
  // ------------------------------------------------

  const activeCount = workflows.filter((item) => item.status === "Active").length;
  const draftCount = workflows.filter((item) => item.status === "Draft").length;
  const readyCount = workflows.filter((item) => item.status === "Ready").length;

  // ------------------------------------------------
  // DASHBOARD VIEW
  // ------------------------------------------------

  return (
    <div className="min-h-full bg-[#090D14] p-5 text-slate-100 md:p-8">
      {/* HEADER */}

      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2 text-[10px] text-slate-500">
            <span>NEXUS Vision</span>
            <span>/</span>
            <span>Workspace</span>
            <span>/</span>
            <span className="text-blue-400">Workflow Studio</span>
          </div>

          <h1 className="mt-3 text-2xl font-semibold tracking-tight">
            Workflow Studio
          </h1>

          <p className="mt-2 text-xs text-slate-400">
            Design, manage and organize your video intelligence pipelines.
          </p>
        </div>

        {canCreateWorkflows && (
          <button
            onClick={() => setShowCreate(true)}
            className="flex items-center gap-2 rounded-lg bg-blue-600 px-4 py-2.5 text-xs font-semibold text-white shadow-lg shadow-blue-600/10 transition hover:bg-blue-500"
          >
            <Plus size={16} />
            Create Workflow
          </button>
        )}
      </div>

      {/* STATISTICS */}

      <div className="mt-8 grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {[
          {
            label: "Total Workflows",
            value: workflows.length,
            icon: Workflow,
            color: "text-blue-400 bg-blue-500/10",
          },
          {
            label: "Active Workflows",
            value: activeCount,
            icon: Activity,
            color: "text-emerald-400 bg-emerald-500/10",
          },
          {
            label: "Ready to Deploy",
            value: readyCount,
            icon: Shield,
            color: "text-indigo-400 bg-indigo-500/10",
          },
          {
            label: "Drafts",
            value: draftCount,
            icon: Clock3,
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
                <p className="text-xs text-slate-400">{stat.label}</p>
                <div className={`rounded-lg p-2 ${stat.color}`}>
                  <Icon size={17} />
                </div>
              </div>

              <p className="mt-4 text-2xl font-semibold">{stat.value}</p>
            </div>
          );
        })}
      </div>

      {/* TEMPLATES */}

      {canCreateWorkflows && (
        <section className="mt-9">
          <div className="mb-4">
            <h2 className="text-sm font-semibold">Start with a template</h2>
            <p className="mt-1 text-[11px] text-slate-500">
              Start with a preconfigured pipeline. Every template opens as an editable workflow.
            </p>
          </div>

          <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
            {templates.map((template) => {
              const Icon = template.icon;

              return (
                <button
                  key={template.id}
                  onClick={() => createTemplateWorkflow(template)}
                  className="group rounded-xl border border-white/[0.07] bg-[#111925] p-5 text-left transition hover:border-blue-500/30 hover:bg-[#141F2D]"
                >
                  <div className="flex items-start justify-between">
                    <div className={`rounded-xl p-3 ${template.color}`}>
                      <Icon size={21} />
                    </div>

                    <ArrowRight
                      size={16}
                      className="text-slate-600 transition group-hover:translate-x-1 group-hover:text-blue-400"
                    />
                  </div>

                  <h3 className="mt-5 text-xs font-semibold text-slate-200">
                    {template.name}
                  </h3>

                  <p className="mt-2 text-[11px] leading-relaxed text-slate-500">
                    {template.description}
                  </p>

                  <div className="mt-4 flex items-center justify-between">
                    <p className="text-[10px] text-blue-400">Use template</p>
                    <span className="text-[10px] text-slate-600">
                      {template.nodeTypes.length} nodes
                    </span>
                  </div>
                </button>
              );
            })}
          </div>
        </section>
      )}

      {/* WORKFLOW LIST */}

      <section className="mt-10">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h2 className="text-sm font-semibold">Your Workflows</h2>
            <p className="mt-1 text-[11px] text-slate-500">
              Manage your existing processing pipelines.
            </p>
          </div>

          <span className="text-[10px] text-slate-500">
            {workflows.length} workflows
          </span>
        </div>

        {/* SEARCH + FILTER */}

        <div className="mt-5 flex flex-col gap-3 sm:flex-row">
          <div className="relative flex-1">
            <Search
              size={15}
              className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-500"
            />

            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search workflows..."
              className="w-full rounded-lg border border-white/[0.08] bg-[#111925] py-2.5 pl-10 pr-4 text-xs text-white outline-none placeholder:text-slate-600 focus:border-blue-500/50"
            />
          </div>

          <div className="relative">
            <Filter
              size={14}
              className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-500"
            />

            <select
              value={filter}
              onChange={(e) => setFilter(e.target.value)}
              className="w-full appearance-none rounded-lg border border-white/[0.08] bg-[#111925] py-2.5 pl-9 pr-8 text-xs text-slate-300 outline-none sm:w-44"
            >
              <option value="All">All workflows</option>
              <option value="Draft">Draft</option>
              <option value="Ready">Ready</option>
              <option value="Active">Active</option>
            </select>
          </div>
        </div>

        {/* TABLE */}

        <div className="mt-4 overflow-visible rounded-xl border border-white/[0.07] bg-[#111925]">
          <div className="hidden grid-cols-[minmax(220px,2fr)_1fr_100px_120px_100px] gap-4 border-b border-white/[0.07] px-5 py-4 text-[10px] font-medium uppercase tracking-wider text-slate-500 md:grid">
            <span>Workflow</span>
            <span>Category</span>
            <span>Status</span>
            <span>Last modified</span>
            <span>Actions</span>
          </div>

          {filteredWorkflows.map((workflow) => (
            <div
              key={workflow.id}
              className="grid grid-cols-1 gap-3 border-b border-white/[0.05] px-5 py-4 transition hover:bg-white/[0.02] md:grid-cols-[minmax(220px,2fr)_1fr_100px_120px_100px] md:items-center md:gap-4"
            >
              <div className="flex min-w-0 items-center gap-3">
                <div className="rounded-lg bg-blue-500/10 p-2.5 text-blue-400">
                  <Workflow size={18} />
                </div>

                <div className="min-w-0">
                  <button
                    onClick={() => openWorkflow(workflow)}
                    className="truncate text-left text-xs font-semibold text-slate-200 hover:text-blue-400"
                  >
                    {workflow.name}
                  </button>

                  <p className="mt-1 truncate text-[10px] text-slate-500">
                    {workflow.description}
                  </p>
                </div>
              </div>

              <span className="text-[11px] text-slate-400">
                {workflow.category}
              </span>

              <div>
                <StatusBadge status={workflow.status} />
              </div>

              <span className="text-[10px] text-slate-500">
                {formatDate(workflow.updatedAt)}
              </span>

              <div className="flex items-center gap-1">
                <button
                  onClick={() => openWorkflow(workflow)}
                  title="Open workflow"
                  className="rounded-lg p-2 text-slate-400 hover:bg-blue-500/10 hover:text-blue-400"
                >
                  <ArrowRight size={15} />
                </button>

                {canDuplicateWorkflows && (
                  <button
                    onClick={() => duplicateWorkflow(workflow)}
                    title="Duplicate workflow"
                    className="rounded-lg p-2 text-slate-400 hover:bg-white/[0.06] hover:text-white"
                  >
                    <Copy size={14} />
                  </button>
                )}

                {canDeleteWorkflows && (
                  <button
                    onClick={() => deleteWorkflow(workflow.id)}
                    title="Delete workflow"
                    className="rounded-lg p-2 text-slate-400 hover:bg-red-500/10 hover:text-red-400"
                  >
                    <Trash2 size={14} />
                  </button>
                )}
              </div>
            </div>
          ))}

          {filteredWorkflows.length === 0 && (
            <div className="px-5 py-14 text-center">
              <Workflow size={28} className="mx-auto text-slate-600" />

              <h3 className="mt-3 text-sm font-medium text-slate-300">
                No workflows found
              </h3>

              <p className="mt-2 text-xs text-slate-500">
                {canCreateWorkflows
                  ? "Try another search or create a new workflow."
                  : "Try another search."}
              </p>

              <button
                onClick={() => {
                  setSearch("");
                  setFilter("All");
                }}
                className="mt-4 text-xs text-blue-400 hover:text-blue-300"
              >
                Clear filters
              </button>
            </div>
          )}
        </div>
      </section>

      {/* CREATE MODAL */}

      {showCreate && canCreateWorkflows && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm">
          <div className="w-full max-w-md rounded-2xl border border-white/[0.1] bg-[#111925] p-6 shadow-2xl">
            <div className="flex items-center justify-between">
              <div>
                <h2 className="text-base font-semibold">Create Workflow</h2>
                <p className="mt-1 text-[11px] text-slate-500">
                  Give your new workflow a name.
                </p>
              </div>

              <button
                onClick={() => setShowCreate(false)}
                className="rounded-lg p-2 text-slate-400 hover:bg-white/[0.05]"
              >
                <X size={17} />
              </button>
            </div>

            <label className="mt-6 block text-xs text-slate-400">
              Workflow name
            </label>

            <input
              autoFocus
              value={workflowName}
              onChange={(e) => setWorkflowName(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter") createWorkflow();
              }}
              placeholder="e.g. Main Gate Monitoring"
              className="mt-2 w-full rounded-lg border border-white/[0.1] bg-black/20 px-3 py-3 text-xs text-white outline-none placeholder:text-slate-600 focus:border-blue-500"
            />

            <div className="mt-6 flex justify-end gap-2">
              <button
                onClick={() => setShowCreate(false)}
                className="rounded-lg border border-white/[0.08] px-4 py-2.5 text-xs text-slate-400 hover:bg-white/[0.04]"
              >
                Cancel
              </button>

              <button
                disabled={!workflowName.trim()}
                onClick={() => createWorkflow()}
                className="rounded-lg bg-blue-600 px-4 py-2.5 text-xs font-semibold text-white hover:bg-blue-500 disabled:cursor-not-allowed disabled:opacity-40"
              >
                Create & Open
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}