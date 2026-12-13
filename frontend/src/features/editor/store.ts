
import { create } from "zustand";

import {
  addEdge,
  applyEdgeChanges,
  applyNodeChanges,
  type Connection,
  type Edge,
  type EdgeChange,
  type Node,
  type NodeChange,
} from "@xyflow/react";

import { defOf } from "../../api/mocks/catalog";
import { getCurrentUser, hasPermission } from "../../auth/auth";

// --------------------------------------------------
// TYPES
// --------------------------------------------------

export type NodeStatus = "idle" | "running" | "done" | "error";

export type NodeData = {
  type: string;
  params: Record<string, unknown>;
  status: NodeStatus;
};

export type FlowNode = Node<NodeData>;

export type EditorState = {
  nodes: FlowNode[];
  edges: Edge[];
  selectedId: string | null;

  // React Flow handlers
  onNodesChange: (changes: NodeChange<FlowNode>[]) => void;
  onEdgesChange: (changes: EdgeChange[]) => void;
  onConnect: (connection: Connection) => void;

  // Selection
  select: (id: string | null) => void;

  // Node operations
  addNode: (type: string, x: number, y: number) => void;
  setParam: (id: string, key: string, value: unknown) => void;

  // Workflow operations
  clear: () => void;
  loadGraph: (nodes: FlowNode[], edges: Edge[]) => void;

  // Execution status
  setNodeStatus: (id: string, status: NodeStatus) => void;
  setAllNodeStatuses: (status: NodeStatus) => void;
};

// --------------------------------------------------
// PERMISSION HELPERS
// --------------------------------------------------

const canEditWorkflows = (): boolean => {
  const currentUser = getCurrentUser();

  return Boolean(
    currentUser &&
      hasPermission(currentUser.role, "workflows.update"),
  );
};

// --------------------------------------------------
// NODE HELPERS
// --------------------------------------------------

const defaultParams = (type: string): Record<string, unknown> => {
  try {
    const definition = defOf(type);

    return Object.fromEntries(
      definition.params
        .filter((param) => param.default !== undefined)
        .map((param) => [param.key, param.default])
    );
  } catch {
    console.warn(`NEXUS Vision: Unknown node type "${type}"`);
    return {};
  }
};

const createNode = (
  id: string,
  type: string,
  x: number,
  y: number
): FlowNode => ({
  id,
  type: "base",
  position: { x, y },
  data: {
    type,
    params: defaultParams(type),
    status: "idle",
  },
});

// --------------------------------------------------
// DEFAULT WORKFLOW
// --------------------------------------------------

const createInitialGraph = () => {
  const nodes: FlowNode[] = [
    createNode("n1", "video_input", 0, 120),
    createNode("n2", "detector", 280, 120),
    createNode("n3", "tracker", 560, 120),
    createNode("n4", "zone_rule", 840, 120),
    createNode("n5", "alert", 1120, 120),
  ];

  const edges: Edge[] = [
    {
      id: "e1",
      source: "n1",
      sourceHandle: "frames",
      target: "n2",
      targetHandle: "frames",
    },
    {
      id: "e2",
      source: "n2",
      sourceHandle: "detections",
      target: "n3",
      targetHandle: "detections",
    },
    {
      id: "e3",
      source: "n3",
      sourceHandle: "tracks",
      target: "n4",
      targetHandle: "tracks",
    },
    {
      id: "e4",
      source: "n4",
      sourceHandle: "events",
      target: "n5",
      targetHandle: "events",
    },
  ];

  return { nodes, edges };
};

// --------------------------------------------------
// NODE ID GENERATION
// --------------------------------------------------

let counter = 100;

const generateNodeId = (nodes: FlowNode[]): string => {
  let id: string;

  do {
    counter += 1;
    id = `n${counter}`;
  } while (nodes.some((node) => node.id === id));

  return id;
};

// --------------------------------------------------
// STORE
// --------------------------------------------------

const initialGraph = createInitialGraph();

export const useEditor = create<EditorState>((set, get) => ({
  nodes: initialGraph.nodes,
  edges: initialGraph.edges,
  selectedId: null,

  // ----------------------------------------------
  // REACT FLOW NODE CHANGES
  // ----------------------------------------------

  onNodesChange: (changes) => {
    if (!canEditWorkflows()) return;

    set((state) => {
      const nodes = applyNodeChanges(changes, state.nodes);

      const remainingIds = new Set(nodes.map((node) => node.id));

      // Remove connections belonging to deleted nodes.
      const edges = state.edges.filter(
        (edge) =>
          remainingIds.has(edge.source) &&
          remainingIds.has(edge.target)
      );

      const selectedId =
        state.selectedId && remainingIds.has(state.selectedId)
          ? state.selectedId
          : null;

      return {
        nodes,
        edges,
        selectedId,
      };
    });
  },

  // ----------------------------------------------
  // REACT FLOW EDGE CHANGES
  // ----------------------------------------------

  onEdgesChange: (changes) => {
    if (!canEditWorkflows()) return;

    set((state) => ({
      edges: applyEdgeChanges(changes, state.edges),
    }));
  },

  // ----------------------------------------------
  // CONNECTION HANDLING
  // ----------------------------------------------

  onConnect: (connection) => {
    if (!canEditWorkflows()) return;

    const { source, target, sourceHandle, targetHandle } = connection;

    if (
      !source ||
      !target ||
      !sourceHandle ||
      !targetHandle ||
      source === target
    ) {
      return;
    }

    const state = get();

    const alreadyConnected = state.edges.some(
      (edge) =>
        edge.source === source &&
        edge.target === target &&
        edge.sourceHandle === sourceHandle &&
        edge.targetHandle === targetHandle
    );

    if (alreadyConnected) {
      return;
    }

    set({
      edges: addEdge(connection, state.edges),
    });
  },

  // ----------------------------------------------
  // NODE SELECTION
  // ----------------------------------------------

  select: (id) => {
    set({
      selectedId: id,
    });
  },

  // ----------------------------------------------
  // ADD NODE
  // ----------------------------------------------

  addNode: (type, x, y) => {
    if (!canEditWorkflows()) return;

    // Only allow node types registered in the catalog.
    try {
      defOf(type);
    } catch {
      console.error(`Cannot add unknown node type: ${type}`);
      return;
    }

    const state = get();

    const newNode = createNode(
      generateNodeId(state.nodes),
      type,
      x,
      y
    );

    set({
      nodes: [...state.nodes, newNode],
      selectedId: newNode.id,
    });
  },

  // ----------------------------------------------
  // UPDATE NODE PARAMETERS
  // ----------------------------------------------

  setParam: (id, key, value) => {
    if (!canEditWorkflows()) return;

    set((state) => ({
      nodes: state.nodes.map((node) => {
        if (node.id !== id) {
          return node;
        }

        return {
          ...node,
          data: {
            ...node.data,
            params: {
              ...node.data.params,
              [key]: value,
            },
          },
        };
      }),
    }));
  },

  // ----------------------------------------------
  // CLEAR WORKFLOW
  // ----------------------------------------------

  clear: () => {
    if (!canEditWorkflows()) return;

    set({
      nodes: [],
      edges: [],
      selectedId: null,
    });
  },

  // ----------------------------------------------
  // LOAD WORKFLOW GRAPH
  // ----------------------------------------------

  loadGraph: (nodes, edges) => {
    // Loading is intentionally allowed for read-only users.
    // They must be able to open and inspect saved workflows.
    const restoredNodes = nodes.map((node) => ({
      ...node,
      position: { ...node.position },
      data: {
        ...node.data,
        params: { ...node.data.params },
        status: "idle" as const,
      },
    }));

    const restoredEdges = edges.map((edge) => ({
      ...edge,
    }));

    set({
      nodes: restoredNodes,
      edges: restoredEdges,
      selectedId: null,
    });

    // Prevent generated IDs from colliding with loaded nodes.
    const highestId = restoredNodes.reduce((highest, node) => {
      const match = node.id.match(/^n(\d+)$/);

      if (!match) return highest;

      return Math.max(highest, Number(match[1]));
    }, 100);

    counter = Math.max(counter, highestId);
  },

  // ----------------------------------------------
  // UPDATE SINGLE NODE EXECUTION STATUS
  // ----------------------------------------------

  setNodeStatus: (id, status) => {
    set((state) => ({
      nodes: state.nodes.map((node) =>
        node.id === id
          ? {
              ...node,
              data: {
                ...node.data,
                status,
              },
            }
          : node
      ),
    }));
  },

  // ----------------------------------------------
  // UPDATE ALL NODE EXECUTION STATUSES
  // ----------------------------------------------

  setAllNodeStatuses: (status) => {
    set((state) => ({
      nodes: state.nodes.map((node) => ({
        ...node,
        data: {
          ...node.data,
          status,
        },
      })),
    }));
  },
}));
