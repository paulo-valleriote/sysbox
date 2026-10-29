import {
  Background,
  Controls,
  MarkerType,
  Panel,
  ReactFlow,
  useReactFlow,
  type Connection,
  type NodeChange,
  type NodeTypes,
  type EdgeTypes,
} from "@xyflow/react";
import { useMemo, useState, type Dispatch, type DragEvent } from "react";
import type { ComponentKind } from "@sysbox/schema";
import type { EditorAction, EditorState } from "../model/editor";
import type { MessageKey } from "../i18n";
import { usePrefs } from "../prefs";
import { ComponentNode, type ComponentFlowNode } from "./ComponentNode";
import { SimEdge, type SimFlowEdge } from "./SimEdge";

const nodeTypes: NodeTypes = { component: ComponentNode };
const edgeTypes: EdgeTypes = { sim: SimEdge };

/** Close enough that a small Design fills the canvas instead of floating in it. */
const FIT = { padding: 0.12, maxZoom: 1.5 };

export const DRAG_MIME = "application/x-sysbox-kind";

/** Half the node footprint, so a dropped component lands centered under the pointer. */
const DROP_OFFSET = { x: 100, y: 45 };

function edgeLabel(timeoutMs: number | undefined, retries: number, t: (key: MessageKey, params?: Record<string, number>) => string): string | undefined {
  const parts = [timeoutMs !== undefined ? t("canvas.edge.timeout", { ms: timeoutMs }) : "", retries > 0 ? t("canvas.edge.retries", { count: retries }) : ""];
  return parts.filter(Boolean).join(", ") || undefined;
}

export function CanvasPane({ editor, dispatch }: { editor: EditorState; dispatch: Dispatch<EditorAction> }) {
  const { screenToFlowPosition, fitView } = useReactFlow();
  const { t } = usePrefs();
  const { design, positions, selection } = editor;
  /** Sizes React Flow measured; the nodes are rebuilt from the editor, so they must be handed back or each one reads as uninitialized. */
  const [measured, setMeasured] = useState<Record<string, { width?: number; height?: number }>>({});

  const nodes = useMemo<ComponentFlowNode[]>(
    () =>
      design.components.map((component) => ({
        id: component.id,
        type: "component",
        position: positions[component.id] ?? { x: 0, y: 0 },
        data: { component },
        measured: measured[component.id],
        selected: selection?.kind === "component" && selection.id === component.id,
      })),
    [design.components, positions, selection, measured],
  );

  const edges = useMemo<SimFlowEdge[]>(
    () =>
      design.edges.map((edge) => ({
        id: edge.id,
        type: "sim",
        source: edge.from,
        markerEnd: { type: MarkerType.ArrowClosed, width: 14, height: 14 },
        target: edge.to,
        data: { label: edgeLabel(edge.timeoutMs, edge.retries, t) },
        selected: selection?.kind === "edge" && selection.id === edge.id,
      })),
    [design.edges, selection, t],
  );

  const onNodesChange = (changes: NodeChange<ComponentFlowNode>[]) => {
    for (const change of changes) {
      if (change.type === "position" && change.position) {
        dispatch({ type: "move", id: change.id, position: change.position });
      } else if (change.type === "dimensions" && change.dimensions) {
        const size = change.dimensions;
        setMeasured((previous) => ({ ...previous, [change.id]: size }));
      }
    }
  };

  const onConnect = ({ source, target }: Connection) => {
    if (source && target) dispatch({ type: "connect", from: source, to: target });
  };

  const onDrop = (event: DragEvent) => {
    const kind = event.dataTransfer.getData(DRAG_MIME) as ComponentKind;
    if (!kind) return;
    event.preventDefault();
    const point = screenToFlowPosition({ x: event.clientX, y: event.clientY });
    dispatch({ type: "add", kind, position: { x: point.x - DROP_OFFSET.x, y: point.y - DROP_OFFSET.y } });
  };

  return (
    <div
      className="canvas"
      onDragOver={(event) => {
        if (event.dataTransfer.types.includes(DRAG_MIME)) event.preventDefault();
      }}
      onDrop={onDrop}
    >
      <ReactFlow
        nodes={nodes}
        edges={edges}
        nodeTypes={nodeTypes}
        edgeTypes={edgeTypes}
        onNodesChange={onNodesChange}
        onConnect={onConnect}
        onNodeClick={(_, node) => dispatch({ type: "select", selection: { kind: "component", id: node.id } })}
        onEdgeClick={(_, edge) => dispatch({ type: "select", selection: { kind: "edge", id: edge.id } })}
        onNodeDragStop={() => dispatch({ type: "end-move" })}
        onPaneClick={() => dispatch({ type: "select", selection: null })}
        deleteKeyCode={null}
        selectionKeyCode={null}
        fitView
        fitViewOptions={FIT}
        minZoom={0.3}
        proOptions={{ hideAttribution: true }}
        ariaLabelConfig={{
          "controls.ariaLabel": t("canvas.controls"),
          "controls.zoomIn.ariaLabel": t("canvas.zoomIn"),
          "controls.zoomOut.ariaLabel": t("canvas.zoomOut"),
          "controls.fitView.ariaLabel": t("canvas.fitView"),
        }}
      >
        <Background gap={20} />
        <Controls showInteractive={false} position="bottom-left" />
        <Panel position="top-left">
          <button type="button" onClick={() => {
              dispatch({ type: "arrange" });
              requestAnimationFrame(() => void fitView({ ...FIT, duration: 200 }));
            }} title={t("canvas.arrange.hint")}>{t("canvas.arrange")}</button>
        </Panel>
        <Panel position="bottom-left" className="history">
          <button type="button" onClick={() => dispatch({ type: "undo" })} disabled={editor.past.length === 0} aria-keyshortcuts="Control+Z">{t("canvas.undo")}</button>
          <button type="button" onClick={() => dispatch({ type: "redo" })} disabled={editor.future.length === 0} aria-keyshortcuts="Control+Y">{t("canvas.redo")}</button>
        </Panel>
      </ReactFlow>
    </div>
  );
}
