import { describe, expect, it } from "vitest";
import { diagnose } from "./diagnosis";
import type { LatencyBreakdown } from "./latency-profiler";
import type { ComponentStats } from "./simulate";

const stats = (over: Partial<ComponentStats> = {}): ComponentStats => ({
  arrivals: 100,
  rejected: 0,
  served: 100,
  utilization: 0.95,
  meanInSystem: 0,
  meanSojournMs: 0,
  maxQueueDepth: 0,
  ...over,
});

/** Mean latency of slow requests, split at one Component into waiting and service. */
const breakdown = (waitMs: number, serviceMs: number, id = "line"): LatencyBreakdown => ({
  requests: 10,
  meanMs: waitMs + serviceMs,
  components: [{ id, waitMs, serviceMs }],
  otherMs: 0,
});

describe("diagnose levers", () => {
  it("suggests a Queue in front of a Component that turns requests away", () => {
    const d = diagnose({ api: stats({ rejected: 40 }) }, { api: "service" });
    expect(d.bottleneck).toMatchObject({ component: "api", problem: "rejecting" });
    expect(d.levers).toContain("add-queue");
  });

  it("does not suggest a Queue when the Component is only saturated, or is itself a Queue", () => {
    expect(diagnose({ api: stats() }, { api: "service" }).levers).not.toContain("add-queue");
    expect(diagnose({ api: stats({ rejected: 40 }) }, { api: "queue" }).levers).not.toContain("add-queue");
  });

  it("suggests a smaller Queue when waiting in a Queue dominates the latency", () => {
    const d = diagnose({ api: stats() }, { api: "service", line: "queue" }, [breakdown(5790, 20)]);
    expect(d.bottleneck).toMatchObject({ component: "api" });
    expect(d.levers).toContain("shrink-message-queue");
  });

  it("does not suggest it when the latency is mostly service time", () => {
    const d = diagnose({ api: stats() }, { api: "service", line: "queue" }, [breakdown(20, 5790)]);
    expect(d.levers).not.toContain("shrink-message-queue");
  });

  it("does not suggest it without a latency breakdown", () => {
    const d = diagnose({ api: stats() }, { api: "service", line: "queue" });
    expect(d.levers).not.toContain("shrink-message-queue");
  });

  it("ignores waiting that is not in a Queue", () => {
    const d = diagnose({ api: stats() }, { api: "service" }, [breakdown(5790, 20, "api")]);
    expect(d.levers).not.toContain("shrink-message-queue");
  });
});
