import type { Design } from "@sysbox/schema";
import { useMemo } from "react";
import { layout } from "../model/editor";
import { shapeOf, type NodeShape } from "../model/node-shape";

const W = 200;
const H = 64;
const PAD = 16;

function outline(shape: NodeShape, x: number, y: number): string {
  const r = x + W;
  const b = y + H;
  switch (shape) {
    case "gate":
      return `M${x + 28} ${y}H${r - 8}Q${r} ${y} ${r} ${y + 8}V${b - 8}Q${r} ${b} ${r - 8} ${b}H${x + 28}A28 ${H / 2} 0 0 1 ${x + 28} ${y}Z`;
    case "pill":
      return `M${x + H / 2} ${y}H${r - H / 2}A${H / 2} ${H / 2} 0 0 1 ${r - H / 2} ${b}H${x + H / 2}A${H / 2} ${H / 2} 0 0 1 ${x + H / 2} ${y}Z`;
    case "cylinder":
      return `M${x} ${y + 12}A${W / 2} 12 0 0 1 ${r} ${y + 12}V${b - 12}A${W / 2} 12 0 0 1 ${x} ${b - 12}Z`;
    case "rounded":
      return `M${x + 8} ${y}H${r - 8}Q${r} ${y} ${r} ${y + 8}V${b - 8}Q${r} ${b} ${r - 8} ${b}H${x + 8}Q${x} ${b} ${x} ${b - 8}V${y + 8}Q${x} ${y} ${x + 8} ${y}Z`;
  }
}

/** The real topology of a Design in miniature: the same four silhouettes, laid out like the canvas does on open. */
export function DesignMap({ design }: { design: Design }) {
  const map = useMemo(() => {
    const positions = layout(design);
    const spots = design.components.map((component) => ({ component, ...positions[component.id]! }));
    const minX = Math.min(...spots.map((s) => s.x));
    const minY = Math.min(...spots.map((s) => s.y));
    const at = new Map(spots.map((s) => [s.component.id, { x: s.x - minX + PAD, y: s.y - minY + PAD }]));
    const width = Math.max(...spots.map((s) => s.x - minX)) + W + PAD * 2;
    const height = Math.max(...spots.map((s) => s.y - minY)) + H + PAD * 2;
    const nodes = design.components.map((component) => ({ id: component.id, kind: component.kind, ...at.get(component.id)! }));
    const wires = design.edges.flatMap((edge) => {
      const from = at.get(edge.from);
      const to = at.get(edge.to);
      return from && to ? [{ id: edge.id, x1: from.x + W, y1: from.y + H / 2, x2: to.x, y2: to.y + H / 2 }] : [];
    });
    return { width, height, nodes, wires };
  }, [design]);

  return (
    <svg className="design-map" viewBox={`0 0 ${map.width} ${map.height}`} role="presentation" aria-hidden>
      {map.wires.map((wire) => {
        const mid = (wire.x1 + wire.x2) / 2;
        return (
          <g key={wire.id} className="map-wire">
            <path d={`M${wire.x1} ${wire.y1}C${mid} ${wire.y1} ${mid} ${wire.y2} ${wire.x2} ${wire.y2}`} />
            <circle cx={wire.x1} cy={wire.y1} r="7" />
            <circle cx={wire.x2} cy={wire.y2} r="7" />
          </g>
        );
      })}
      {map.nodes.map((node) => (
        <path key={node.id} className={`map-node${node.kind === "client" ? " source" : ""}`} d={outline(shapeOf(node.kind), node.x, node.y)} />
      ))}
    </svg>
  );
}

/** Stand-in for a Scenario that does not exist yet: the same idea, drawn dashed. */
export function EmptyDesignMap() {
  const spots = [0, 1, 2].map((i) => ({ x: PAD + i * 260, y: PAD }));
  const shapes: NodeShape[] = ["gate", "rounded", "cylinder"];
  return (
    <svg className="design-map empty" viewBox={`0 0 ${PAD * 2 + 2 * 260 + W} ${PAD * 2 + H}`} role="presentation" aria-hidden>
      {spots.slice(1).map((spot, i) => (
        <path key={i} className="map-wire" d={`M${spots[i]!.x + W} ${PAD + H / 2}H${spot.x}`} />
      ))}
      {spots.map((spot, i) => (
        <path key={i} className="map-node" d={outline(shapes[i]!, spot.x, spot.y)} />
      ))}
    </svg>
  );
}
