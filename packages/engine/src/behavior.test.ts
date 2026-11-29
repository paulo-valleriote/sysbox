import type { Component } from "@sysbox/schema";
import { describe, expect, it } from "vitest";
import { createBehavior } from "./behavior";

const component = (kind: string, params: object) => ({ id: kind, kind, params }) as unknown as Component;
const read = { key: 1, write: false };

describe("createBehavior", () => {
  it("passes requests of an ordinary Component straight on, over a single lane", () => {
    const behavior = createBehavior(component("service", {}));

    expect(behavior.laneCount).toBe(1);
    expect(behavior.route(read)).toBe(0);
    expect(behavior.admits(0)).toBe(true);
    expect(behavior.afterService(read, 0, 0)).toEqual({ kind: "forward" });
    expect(behavior.counts()).toEqual({});
    expect(behavior.held.size).toBe(0);
  });

  it("gives each stateful kind its own behavior", () => {
    expect(createBehavior(component("cache", { maxKeys: 5 })).counts()).toEqual({ hits: 0, misses: 0 });
    expect(createBehavior(component("database", { readReplicas: 2, replicaLagMs: 0 })).laneCount).toBe(3);
    expect(createBehavior(component("queue", { maxMessages: 7 })).held.capacity).toBe(7);
  });
});
