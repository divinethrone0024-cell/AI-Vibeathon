
import { Handle, Position, type NodeProps } from "@xyflow/react";

import {
  CATEGORY_META,
  PORT_COLOR,
  defOf,
} from "../../api/mocks/catalog";

import type { FlowNode } from "./store";

const STATUS: Record<string, string> = {
  idle: "node-status-idle",
  running: "node-status-running",
  done: "node-status-done",
  error: "node-status-error",
};

function formatValue(value: unknown): string {
  if (Array.isArray(value)) {
    return value.join(", ");
  }

  if (value && typeof value === "object") {
    return "Configured";
  }

  return String(value);
}

export function BaseNode({ data, selected }: NodeProps<FlowNode>) {
  const def = defOf(data.type);

  const color = CATEGORY_META[def.category].color;

  const summary = def.params
    .filter(
      (param) =>
        param.type !== "polygon" &&
        data.params[param.key] !== undefined,
    )
    .slice(0, 3);

  return (
    <div
      className={`nexus-node ${STATUS[data.status] ?? STATUS.idle} ${
        selected ? "nexus-node-selected" : ""
      }`}
      style={{
        borderTopColor: color,
        "--node-category-color": color,
      } as React.CSSProperties}
    >
      {/* Input handles */}
      {def.inputs.map((port, index) => (
        <Handle
          key={port.id}
          id={port.id}
          type="target"
          position={Position.Top}
          style={{
            background: PORT_COLOR[port.dataType],
            left: `${((index + 1) / (def.inputs.length + 1)) * 100}%`,
          }}
          title={`${port.id} input`}
        />
      ))}

      {/* Node heading */}
      <div className="nexus-node-header">
        <div className="flex min-w-0 items-center gap-2">
          <span
            className="nexus-node-indicator"
            style={{ background: color }}
          />

          <span className="nexus-node-title">
            {def.label}
          </span>
        </div>

        <span className="nexus-node-status">
          {data.status}
        </span>
      </div>

      {/* Description */}
      <div className="nexus-node-description">
        {def.description}
      </div>

      {/* Parameters */}
      {summary.length > 0 && (
        <div className="nexus-node-params">
          {summary.map((param) => (
            <div
              key={param.key}
              className="nexus-node-param"
            >
              <span className="nexus-node-param-label">
                {param.label}
              </span>

              <span className="nexus-node-param-value">
                {formatValue(data.params[param.key])}
              </span>
            </div>
          ))}
        </div>
      )}

      {/* Input/output labels */}
      <div className="nexus-node-footer">
        <span>
          {def.inputs.length > 0
            ? `${def.inputs.length} input${def.inputs.length > 1 ? "s" : ""}`
            : "Source"}
        </span>

        <span>
          {def.outputs.length > 0
            ? `${def.outputs.length} output${def.outputs.length > 1 ? "s" : ""}`
            : "Terminal"}
        </span>
      </div>

      {/* Output handles */}
      {def.outputs.map((port, index) => (
        <Handle
          key={port.id}
          id={port.id}
          type="source"
          position={Position.Bottom}
          style={{
            background: PORT_COLOR[port.dataType],
            left: `${((index + 1) / (def.outputs.length + 1)) * 100}%`,
          }}
          title={`${port.id} output`}
        />
      ))}
    </div>
  );
}
