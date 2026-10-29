import type { ComponentKind } from "@sysbox/schema";
import { describe, expect, it } from "vitest";
import { shapeOf } from "./node-shape";

describe("shapeOf", () => {
  it("draws where traffic enters as a gate, where data rests as a cylinder, a Queue as a pill and code as a rounded rectangle", () => {
    const families: Record<string, ComponentKind[]> = {
      gate: ["client", "load-balancer", "api-gateway", "waf", "cdn"],
      cylinder: ["database", "object-storage", "cache", "search", "secrets"],
      pill: ["queue"],
      rounded: ["service", "worker", "serverless-function", "external-api"],
    };
    for (const [shape, kinds] of Object.entries(families)) for (const kind of kinds) expect(shapeOf(kind), kind).toBe(shape);
  });
});
