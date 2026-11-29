import type { Component } from "@sysbox/schema";
import { Handle, Position, type Node, type NodeProps } from "@xyflow/react";
import { LEARN } from "../learn";
import { summaryOf } from "../model/component-summary";
import { shapeOf } from "../model/node-shape";
import { usePrefs } from "../prefs";
import { useSimView } from "../sim-context";

export type ComponentNodeData = { component: Component };
export type ComponentFlowNode = Node<ComponentNodeData, "component">;

function loadClass(utilization: number): string {
  if (utilization >= 0.9) return "hot";
  if (utilization >= 0.6) return "warm";
  return "cool";
}

export function ComponentNode({ data, selected }: NodeProps<ComponentFlowNode>) {
  const { component } = data;
  const { t } = usePrefs();
  const { snapshot, clientRps, flashes, warnings, connectFrom } = useSimView();
  const stats = snapshot?.components[component.id];
  const utilization = stats && stats.servers > 0 ? stats.busy / stats.servers : 0;
  const mine = warnings.filter((w) => w.componentId === component.id);
  const lastReject = flashes.findLast((f) => f.component === component.id);
  const instances = component.kind === "client" ? 1 : component.params.instances;
  const load = loadClass(utilization);
  const hasMeter = component.kind !== "client";
  const queued = stats?.queueDepth ?? 0;
  const rejected = stats?.rejected ?? 0;
  const classes = [
    "component-card",
    selected ? "selected" : "",
    connectFrom === component.id ? "connect-source" : "",
  ];

  return (
    <div
      className={classes.filter(Boolean).join(" ")}
      role="group"
      aria-label={`${LEARN[component.kind].label} ${component.name ?? component.id}`}
      title={
        component.kind === "client"
          ? undefined
          : [summaryOf(component), `${t("metrics.instances")}: ${instances}`, ...(stats ? [t("node.busy", { percent: Math.round(utilization * 100) })] : [])].join(" · ")
      }
    >
      {component.kind !== "client" && <Handle type="target" position={Position.Left} />}
      {lastReject && <span key={lastReject.id} className={`reject-flash flash-${shapeOf(component.kind)}`} aria-hidden />}
      <div className={`node-shape shape-${shapeOf(component.kind)} ${hasMeter ? load : ""}`} data-shape={shapeOf(component.kind)}>
        {hasMeter && (
          <div
            className="node-fill"
            role="meter"
            aria-label={t("node.utilization")}
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={Math.round(utilization * 100)}
            style={{ height: `${Math.min(100, utilization * 100)}%` }}
          />
        )}
        <div className="node-text">
          <div className="component-kind">
            {LEARN[component.kind].label}
            {instances > 1 && <span className="node-instances"> ×{instances}</span>}
          </div>
          <div className="component-name">{component.name ?? component.id}</div>
          {component.kind === "client" && snapshot && clientRps[component.id] !== undefined && (
            <div className="component-summary">{t("node.rps", { rps: Math.round(clientRps[component.id]!) })}</div>
          )}
          {hasMeter && stats && load !== "cool" && <div className="node-busy">{t("node.busy", { percent: Math.round(utilization * 100) })}</div>}
        </div>
      </div>
      {(queued > 0 || rejected > 0) && (
        <div className="node-badges">
          {queued > 0 && <span className="node-badge">{t("node.queue", { count: queued })}</span>}
          {rejected > 0 && <span className="node-badge bad">{t("node.rejected", { count: rejected })}</span>}
        </div>
      )}
      {mine.length > 0 && (
        <span className={`badge ${mine.some((w) => w.level === "error") ? "error" : "warning"}`} title={mine.map((w) => w.message).join("\n")}>
          {mine.length}
        </span>
      )}
      <Handle type="source" position={Position.Right} />
    </div>
  );
}
