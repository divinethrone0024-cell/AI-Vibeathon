
import type { Edge } from "@xyflow/react";
import type { FlowNode } from "./store";
import { CATALOG, defOf } from "../../api/mocks/catalog";

// --------------------------------------------------
// TYPES
// --------------------------------------------------

export type ValidationSeverity = "error" | "warning";

export type ValidationIssue = {
  id: string;
  code: string;
  message: string;
  severity: ValidationSeverity;
  nodeId?: string;
  edgeId?: string;
};

export type ValidationResult = {
  valid: boolean;
  errors: ValidationIssue[];
  warnings: ValidationIssue[];
  issues: ValidationIssue[];
  executionOrder: string[];
};

type WorkflowInput = {
  nodes: FlowNode[];
  edges: Edge[];
};

// --------------------------------------------------
// HELPERS
// --------------------------------------------------

const issue = (
  code: string,
  message: string,
  severity: ValidationSeverity,
  nodeId?: string,
  edgeId?: string
): ValidationIssue => ({
  id: `${code}-${nodeId ?? edgeId ?? "workflow"}-${Math.random()
    .toString(36)
    .slice(2, 8)}`,
  code,
  message,
  severity,
  nodeId,
  edgeId,
});

const isEmpty = (value: unknown): boolean => {
  if (value === undefined || value === null) return true;
  if (typeof value === "string") return value.trim().length === 0;
  if (Array.isArray(value)) return value.length === 0;
  return false;
};

// --------------------------------------------------
// NODE PARAMETER VALIDATION
// --------------------------------------------------

function validateNodeParams(node: FlowNode): ValidationIssue[] {
  const issues: ValidationIssue[] = [];

  let definition;

  try {
    definition = defOf(node.data.type);
  } catch {
    return [
      issue(
        "UNKNOWN_NODE",
        `Unknown node type: ${node.data.type}`,
        "error",
        node.id
      ),
    ];
  }

  for (const param of definition.params) {
    const value = node.data.params[param.key];

    // Polygon configuration is mandatory for zone rules.
    if (param.type === "polygon") {
      if (
        !Array.isArray(value) ||
        value.length < 3
      ) {
        issues.push(
          issue(
            "MISSING_POLYGON",
            `${param.label} requires at least 3 polygon points.`,
            "error",
            node.id
          )
        );
      }

      continue;
    }

    // Video selection.
    if (param.type === "video") {
      if (isEmpty(value)) {
        issues.push(
          issue(
            "MISSING_VIDEO",
            "Select a video source before running the workflow.",
            "error",
            node.id
          )
        );
      }

      continue;
    }

    // Numeric parameters.
    if (param.type === "number") {
      if (typeof value !== "number" || !Number.isFinite(value)) {
        issues.push(
          issue(
            "INVALID_NUMBER",
            `${param.label} must be a valid number.`,
            "error",
            node.id
          )
        );
        continue;
      }

      if (param.min !== undefined && value < param.min) {
        issues.push(
          issue(
            "NUMBER_TOO_SMALL",
            `${param.label} must be at least ${param.min}.`,
            "error",
            node.id
          )
        );
      }

      if (param.max !== undefined && value > param.max) {
        issues.push(
          issue(
            "NUMBER_TOO_LARGE",
            `${param.label} must not exceed ${param.max}.`,
            "error",
            node.id
          )
        );
      }

      continue;
    }

    // Text parameters.
    if (param.type === "text" && typeof value !== "string") {
      issues.push(
        issue(
          "INVALID_TEXT",
          `${param.label} must be text.`,
          "error",
          node.id
        )
      );
      continue;
    }

    // Select parameters.
    if (param.type === "select") {
      if (
        isEmpty(value) ||
        (param.options && !param.options.includes(String(value)))
      ) {
        issues.push(
          issue(
            "INVALID_SELECTION",
            `Choose a valid option for ${param.label}.`,
            "error",
            node.id
          )
        );
      }

      continue;
    }

    // Multiselect parameters.
    if (param.type === "multiselect") {
      if (!Array.isArray(value)) {
        issues.push(
          issue(
            "INVALID_MULTISELECT",
            `${param.label} must be a list of selected values.`,
            "error",
            node.id
          )
        );
        continue;
      }

      if (
        param.options &&
        value.some(
          (item) =>
            typeof item !== "string" ||
            !param.options!.includes(item)
        )
      ) {
        issues.push(
          issue(
            "INVALID_MULTISELECT_OPTION",
            `${param.label} contains an unsupported option.`,
            "error",
            node.id
          )
        );
      }
    }
  }

  return issues;
}

// --------------------------------------------------
// NODE CONNECTION VALIDATION
// --------------------------------------------------

function validateConnections(
  nodes: FlowNode[],
  edges: Edge[]
): ValidationIssue[] {
  const issues: ValidationIssue[] = [];

  const nodeMap = new Map(nodes.map((node) => [node.id, node]));

  const connectedInputs = new Set<string>();
  const connectedOutputs = new Set<string>();
  const edgeSignatures = new Set<string>();
  const inputCounts = new Map<string, number>();

  for (const edge of edges) {
    const source = nodeMap.get(edge.source);
    const target = nodeMap.get(edge.target);

    if (!source || !target) {
      issues.push(
        issue(
          "DANGLING_EDGE",
          "Connection refers to a node that no longer exists.",
          "error",
          undefined,
          edge.id
        )
      );
      continue;
    }

    if (edge.source === edge.target) {
      issues.push(
        issue(
          "SELF_CONNECTION",
          "A node cannot connect to itself.",
          "error",
          edge.id
        )
      );
      continue;
    }

    let sourceDef;
    let targetDef;

    try {
      sourceDef = defOf(source.data.type);
      targetDef = defOf(target.data.type);
    } catch {
      continue;
    }

    const output = sourceDef.outputs.find(
      (port) => port.id === edge.sourceHandle
    );

    const input = targetDef.inputs.find(
      (port) => port.id === edge.targetHandle
    );

    if (!output || !input) {
      issues.push(
        issue(
          "INVALID_PORT",
          "Connection uses an invalid input or output port.",
          "error",
          target.id,
          edge.id
        )
      );
      continue;
    }

    if (output.dataType !== input.dataType) {
      issues.push(
        issue(
          "TYPE_MISMATCH",
          `Cannot connect ${output.dataType} to ${input.dataType}.`,
          "error",
          target.id,
          edge.id
        )
      );
      continue;
    }

    const signature = [
      edge.source,
      edge.sourceHandle,
      edge.target,
      edge.targetHandle,
    ].join(":");

    if (edgeSignatures.has(signature)) {
      issues.push(
        issue(
          "DUPLICATE_CONNECTION",
          "This connection already exists.",
          "error",
          target.id,
          edge.id
        )
      );
      continue;
    }

    edgeSignatures.add(signature);

    const inputKey = `${edge.target}:${edge.targetHandle}`;

    const currentCount = inputCounts.get(inputKey) ?? 0;
    inputCounts.set(inputKey, currentCount + 1);

    if (currentCount > 0) {
      issues.push(
        issue(
          "MULTIPLE_INPUT_CONNECTIONS",
          "An input port cannot have multiple incoming connections.",
          "error",
          target.id,
          edge.id
        )
      );
    }

    connectedInputs.add(inputKey);
    connectedOutputs.add(`${edge.source}:${edge.sourceHandle}`);
  }

  // Check required input ports.
  for (const node of nodes) {
    let definition;

    try {
      definition = defOf(node.data.type);
    } catch {
      continue;
    }

    for (const input of definition.inputs) {
      const key = `${node.id}:${input.id}`;

      if (!connectedInputs.has(key)) {
        issues.push(
          issue(
            "MISSING_CONNECTION",
            `${definition.label}: Input "${input.id}" is not connected.`,
            "error",
            node.id
          )
        );
      }
    }

    // Warn if a node produces output but nothing consumes it.
    for (const output of definition.outputs) {
      const key = `${node.id}:${output.id}`;

      if (!connectedOutputs.has(key)) {
        issues.push(
          issue(
            "UNUSED_OUTPUT",
            `${definition.label}: Output "${output.id}" is not connected.`,
            "warning",
            node.id
          )
        );
      }
    }
  }

  return issues;
}

// --------------------------------------------------
// CYCLE DETECTION + EXECUTION ORDER
// --------------------------------------------------

export function getExecutionOrder(
  nodes: FlowNode[],
  edges: Edge[]
): string[] {
  const indegree = new Map<string, number>();
  const adjacency = new Map<string, string[]>();

  nodes.forEach((node) => {
    indegree.set(node.id, 0);
    adjacency.set(node.id, []);
  });

  edges.forEach((edge) => {
    if (
      !indegree.has(edge.source) ||
      !indegree.has(edge.target) ||
      edge.source === edge.target
    ) {
      return;
    }

    adjacency.get(edge.source)!.push(edge.target);

    indegree.set(
      edge.target,
      indegree.get(edge.target)! + 1
    );
  });

  // Kahn's topological sorting algorithm.
  const queue = nodes
    .filter((node) => indegree.get(node.id) === 0)
    .map((node) => node.id);

  const order: string[] = [];

  while (queue.length > 0) {
    const current = queue.shift()!;

    order.push(current);

    for (const next of adjacency.get(current) ?? []) {
      const nextDegree = indegree.get(next)! - 1;

      indegree.set(next, nextDegree);

      if (nextDegree === 0) {
        queue.push(next);
      }
    }
  }

  // An incomplete ordering means the graph contains a cycle.
  return order;
}

// --------------------------------------------------
// COMPLETE WORKFLOW VALIDATION
// --------------------------------------------------

export function validateWorkflow({
  nodes,
  edges,
}: WorkflowInput): ValidationResult {
  const issues: ValidationIssue[] = [];

  // Empty workflow.
  if (nodes.length === 0) {
    issues.push(
      issue(
        "EMPTY_WORKFLOW",
        "Add nodes to your workflow before validating.",
        "error"
      )
    );
  }

  // Duplicate node IDs.
  const nodeIds = new Set<string>();

  for (const node of nodes) {
    if (nodeIds.has(node.id)) {
      issues.push(
        issue(
          "DUPLICATE_NODE_ID",
          `Duplicate node ID: ${node.id}`,
          "error",
          node.id
        )
      );
    }

    nodeIds.add(node.id);
  }

  // Validate catalog node types.
  for (const node of nodes) {
    if (!CATALOG.some((item) => item.type === node.data.type)) {
      issues.push(
        issue(
          "UNKNOWN_NODE",
          `Unsupported node type: ${node.data.type}`,
          "error",
          node.id
        )
      );

      continue;
    }

    issues.push(...validateNodeParams(node));
  }

  // Require at least one video input.
  const videoNodes = nodes.filter(
    (node) => node.data.type === "video_input"
  );

  if (videoNodes.length === 0) {
    issues.push(
      issue(
        "NO_VIDEO_INPUT",
        "Add at least one Video Input node.",
        "error"
      )
    );
  }

  // Connection checks.
  issues.push(...validateConnections(nodes, edges));

  // Detect cycles.
  const executionOrder = getExecutionOrder(nodes, edges);

  if (executionOrder.length !== nodes.length) {
    issues.push(
      issue(
        "CIRCULAR_DEPENDENCY",
        "Circular dependency detected. Remove connections that create a cycle.",
        "error"
      )
    );
  }

  // Recommend an alert/review destination.
  const hasAlertNode = nodes.some(
    (node) => node.data.type === "alert"
  );

  if (nodes.length > 0 && !hasAlertNode) {
    issues.push(
      issue(
        "NO_ALERT_DESTINATION",
        "Consider adding an Alert for Review node so generated events reach an operator.",
        "warning"
      )
    );
  }

  const errors = issues.filter(
    (item) => item.severity === "error"
  );

  const warnings = issues.filter(
    (item) => item.severity === "warning"
  );

  return {
    valid: errors.length === 0,
    errors,
    warnings,
    issues,
    executionOrder:
      executionOrder.length === nodes.length
        ? executionOrder
        : [],
  };
}
