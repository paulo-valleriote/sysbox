import type { ComponentKind } from "@sysbox/schema";

/**
 * How a Component is drawn on the canvas and in the Palette: the shape tells the family, color only means load.
 * gate: where traffic enters or is filtered; cylinder: where data rests; pill: a queue of messages; rounded: code that does work.
 */
export type NodeShape = "gate" | "cylinder" | "pill" | "rounded";

const SHAPES: Record<ComponentKind, NodeShape> = {
  client: "gate",
  "load-balancer": "gate",
  "api-gateway": "gate",
  waf: "gate",
  cdn: "gate",
  database: "cylinder",
  "object-storage": "cylinder",
  cache: "cylinder",
  search: "cylinder",
  secrets: "cylinder",
  queue: "pill",
  service: "rounded",
  worker: "rounded",
  "serverless-function": "rounded",
  "external-api": "rounded",
};

export function shapeOf(kind: ComponentKind): NodeShape {
  return SHAPES[kind];
}
