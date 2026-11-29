import type { ComponentKind } from "@sysbox/schema";

/** How a Component is drawn on the canvas and in the Palette: the shape tells the kind, color only means load. */
export type NodeShape = "cylinder" | "pill" | "rounded";

const SPECIAL: Partial<Record<ComponentKind, NodeShape>> = {
  database: "cylinder",
  "object-storage": "cylinder",
  queue: "pill",
};

export function shapeOf(kind: ComponentKind): NodeShape {
  return SPECIAL[kind] ?? "rounded";
}
