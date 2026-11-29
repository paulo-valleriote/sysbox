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
const breakdown = (waitMs: number, serviceMs: number): LatencyBreakdown => ({
  requests: 10,
  meanMs: waitMs + serviceMs,
  components: [{ id: "api", waitMs, serviceMs }],
  otherMs: 0,
});

describe("diagnose levers", () => {
  it("suggests a shorter queue or earlier shedding when waiting dominates the bottleneck's latency", () => {
    const d = diagnose({ api: stats() }, { api: "service" }, [breakdown(5790, 20)]);
    expect(d.bottleneck).toMatchObject({ component: "api" });
    expect(d.levers).toContain("shrink-queue");
  });

  it("suggests the message-queue variant for a queue", () => {
    const d = diagnose({ api: stats() }, { api: "queue" }, [breakdown(5790, 20)]);
    expect(d.levers).toContain("shrink-message-queue");
    expect(d.levers).not.toContain("shrink-queue");
  });

  it("does not suggest it when the bottleneck's latency is mostly service time", () => {
    const d = diagnose({ api: stats() }, { api: "service" }, [breakdown(20, 5790)]);
    expect(d.levers).not.toContain("shrink-queue");
  });

  it("does not suggest it without a latency breakdown", () => {
    const d = diagnose({ api: stats() }, { api: "service" });
    expect(d.levers).not.toContain("shrink-queue");
  });
});
