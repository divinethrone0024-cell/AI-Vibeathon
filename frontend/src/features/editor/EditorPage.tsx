
import { useCallback, useEffect } from "react";
import {
  Background,
  Controls,
  MiniMap,
  ReactFlow,
  ReactFlowProvider,
  useReactFlow,
  type Connection,
  type Edge,
} from "@xyflow/react";

import "@xyflow/react/dist/style.css";

import { defOf } from "../../api/mocks/catalog";
import { getCurrentUser, hasPermission } from "../../auth/auth";
import { BaseNode } from "./BaseNode";
import { Palette } from "./Palette";
import { ParamPanel } from "./ParamPanel";
import { useEditor } from "./store";

const nodeTypes = {
  base: BaseNode,
};

// Validate connections using the existing node catalog.
function validateConnection(
  connection: Edge | Connection,
  nodes: ReturnType<typeof useEditor.getState>["nodes"],
): boolean {
  const { source, target, sourceHandle, targetHandle } = connection;

  if (
    !source ||
    !target ||
    !sourceHandle ||
    !targetHandle ||
    source === target
  ) {
    return false;
  }

  const sourceNode = nodes.find((node) => node.id === source);
  const targetNode = nodes.find((node) => node.id === target);

  if (!sourceNode || !targetNode) {
    return false;
  }

  try {
    const sourceDefinition = defOf(sourceNode.data.type);
    const targetDefinition = defOf(targetNode.data.type);

    const output = sourceDefinition.outputs.find(
      (port) => port.id === sourceHandle,
    );

    const input = targetDefinition.inputs.find(
      (port) => port.id === targetHandle,
    );

    if (!output || !input) {
      return false;
    }

    return output.dataType === input.dataType;
  } catch {
    return false;
  }
}

function Canvas({ canEdit }: { canEdit: boolean }) {
  const s = useEditor();

  const {
    screenToFlowPosition,
    fitView,
  } = useReactFlow();

  // Automatically fit the workflow whenever its graph changes.
  // This is especially useful when switching between templates.
  const layoutKey = s.nodes
    .map(
      (node) =>
        `${node.id}:${node.data.type}:${node.position.x}:${node.position.y}`,
    )
    .join("|");

  useEffect(() => {
    if (!s.nodes.length) return;

    const frame = requestAnimationFrame(() => {
      void fitView({
        padding: 0.2,
        minZoom: 0.4,
        maxZoom: 1.1,
        duration: 350,
      });
    });

    return () => cancelAnimationFrame(frame);
  }, [layoutKey, fitView, s.nodes.length]);

  const isValid = useCallback(
    (connection: Edge | Connection) =>
      validateConnection(connection, s.nodes),
    [s.nodes],
  );

  const handleDragOver = useCallback(
    (event: React.DragEvent<HTMLDivElement>) => {
      event.preventDefault();
      event.dataTransfer.dropEffect = canEdit ? "move" : "none";
    },
    [canEdit],
  );

  const handleDrop = useCallback(
    (event: React.DragEvent<HTMLDivElement>) => {
      event.preventDefault();

      // Read-only users cannot add nodes.
      if (!canEdit) return;

      const type = event.dataTransfer
        .getData("application/nexus-node")
        .trim();

      if (!type) return;

      const position = screenToFlowPosition({
        x: event.clientX,
        y: event.clientY,
      });

      s.addNode(type, position.x, position.y);
    },
    [canEdit, screenToFlowPosition, s.addNode],
  );

  const handleNodeClick = useCallback(
    (_event: React.MouseEvent, node: { id: string }) => {
      // Selection is allowed even in read-only mode.
      s.select(node.id);
    },
    [s.select],
  );

  const handlePaneClick = useCallback(() => {
    s.select(null);
  }, [s.select]);

  return (
    <div
      className="nexus-workflow-canvas relative min-w-0 flex-1"
      onDragOver={handleDragOver}
      onDrop={handleDrop}
    >
      <ReactFlow
        colorMode="dark"
        fitView
        fitViewOptions={{
          padding: 0.2,
          minZoom: 0.4,
          maxZoom: 1.1,
        }}
        nodeTypes={nodeTypes}
        nodes={s.nodes}
        edges={s.edges}

        // Block graph modifications for read-only users.
        onNodesChange={canEdit ? s.onNodesChange : undefined}
        onEdgesChange={canEdit ? s.onEdgesChange : undefined}
        onConnect={canEdit ? s.onConnect : undefined}
        nodesDraggable={canEdit}
        nodesConnectable={canEdit}
        elementsSelectable={true}

        isValidConnection={isValid}
        onNodeClick={handleNodeClick}
        onPaneClick={handlePaneClick}
        minZoom={0.2}
        maxZoom={1.5}
        defaultEdgeOptions={{
          animated: false,
          style: {
            stroke: "#64748b",
            strokeWidth: 2,
          },
        }}
        proOptions={{ hideAttribution: true }}
      >
        <Background
          gap={24}
          size={1}
          color="#263449"
        />

        <Controls
          position="bottom-left"
          showInteractive={false}
        />

        <MiniMap
          position="bottom-right"
          pannable
          zoomable
          nodeColor="#334155"
          maskColor="rgba(9,13,20,0.78)"
          className="nexus-minimap"
        />
      </ReactFlow>
    </div>
  );
}

export function EditorPage() {
  const currentUser = getCurrentUser();

  const canEdit = Boolean(
    currentUser &&
      hasPermission(currentUser.role, "workflows.update"),
  );

  return (
    <ReactFlowProvider>
      <div className="flex h-full min-h-0 w-full overflow-hidden">
        {canEdit && <Palette />}

        <Canvas canEdit={canEdit} />

        <ParamPanel canEdit={canEdit} />
      </div>
    </ReactFlowProvider>
  );
}
