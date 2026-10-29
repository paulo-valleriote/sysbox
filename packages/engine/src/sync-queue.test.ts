import type { DesignInput } from "@sysbox/schema";
import { describe, expect, it } from "vitest";
import { createSimulation, simulate } from "./index";

const exp = (meanMs: number) => ({ meanMs, distribution: "exponential" as const });
const steady = (meanMs: number) => ({ meanMs, distribution: "lognormal" as const, sigma: 0.01 });

/** client --> Queue --> worker, with the Queue and worker sized by the caller. */
function lined(
  mode: "sync" | "async",
  opts: { rps?: number; worker?: Record<string, unknown>; queue?: Record<string, unknown>; edge?: Record<string, unknown> } = {},
): DesignInput {
  return {
    components: [
      { id: "client", kind: "client", params: { rps: opts.rps ?? 50 } },
      { id: "line", kind: "queue", params: { mode, serviceTime: exp(0.1), concurrency: 100, ...opts.queue } },
      { id: "worker", kind: "service", params: { serviceTime: steady(20), concurrency: 4, ...opts.worker } },
    ],
    edges: [
      { id: "e0", from: "client", to: "line", ...opts.edge },
      { id: "e1", from: "line", to: "worker" },
    ],
  };
}

describe("sync Queue", () => {
  it("keeps the caller waiting until the consumer answers, unlike an async Queue", () => {
    const sync = simulate(lined("sync"), { seed: 1, durationMs: 20_000 });
    const async = simulate(lined("async"), { seed: 1, durationMs: 20_000 });
    expect(sync.latencyMs.p50).toBeGreaterThan(20); // the worker's service time is part of it
    expect(async.latencyMs.p50).toBeLessThan(5); // acknowledged at once
    expect(sync.requests.failed).toBe(0);
  });

  it("counts the wait in its Latency when the consumer is the bottleneck", () => {
    // 1 slot x 20 ms = 50/s of capacity against 40/s offered: it queues but keeps up.
    const loaded = simulate(lined("sync", { rps: 40, worker: { concurrency: 1 } }), { seed: 2, durationMs: 120_000 });
    expect(loaded.requests.failed).toBe(0);
    expect(loaded.latencyMs.mean).toBeGreaterThan(30); // 20 ms of service plus time in line
  });

  it("answers the caller from the consumer, so a failing consumer fails the request", () => {
    const sim = createSimulation(lined("sync"), { seed: 1 });
    sim.injectFault({ id: "f", target: "worker", kind: "error-rate", ratio: 1 });
    sim.advanceTo(5_000);
    const { completed, failed } = sim.result().requests;
    expect(completed).toBe(0);
    expect(failed).toBeGreaterThan(100);
  });

  it("turns callers away once it holds maxMessages", () => {
    const sim = createSimulation(lined("sync", { rps: 100, worker: { concurrency: 1 }, queue: { maxMessages: 10 } }), { seed: 1 });
    sim.advanceTo(30_000);
    expect(sim.result().components.line!.rejected).toBeGreaterThan(500);
    expect(sim.snapshot().components.line!.queueDepth).toBeLessThanOrEqual(10);
  });

  it("drops a message whose caller already timed out, so the line stays short instead of growing", () => {
    // 1 slot x 20 ms = 50/s against 100/s offered, callers give up after 100 ms.
    const design = lined("sync", { rps: 100, worker: { concurrency: 1 }, edge: { timeoutMs: 100 } });
    const sim = createSimulation(design, { seed: 1 });
    sim.advanceTo(60_000);
    const { requests, components } = sim.result();
    // Kept in order without dropping, the line would hold ~3000 messages by now, all of them stale.
    expect(components.line!.maxQueueDepth).toBeLessThan(30);
    expect(components.worker!.arrivals).toBeLessThan(components.line!.served);
    expect(requests.completed).toBeGreaterThan(200); // some still get through in time
  });

  it("enqueues a retry as a new message, and drops the abandoned attempt", () => {
    const design = lined("sync", { rps: 100, worker: { concurrency: 1 }, edge: { timeoutMs: 100, retries: 2 } });
    const sim = createSimulation(design, { seed: 1 });
    sim.advanceTo(30_000);
    const { requests, components } = sim.result();
    expect(components.line!.served).toBeGreaterThan(requests.generated); // retries are enqueued again
    expect(components.line!.maxQueueDepth).toBeLessThan(60); // ...but the abandoned attempts do not pile up
  });

  it("delivers fan-out as pull: one consumer answers each caller", () => {
    const design: DesignInput = {
      components: [
        { id: "client", kind: "client", params: { rps: 50 } },
        { id: "line", kind: "queue", params: { mode: "sync", delivery: "fan-out", serviceTime: exp(0.1), concurrency: 100 } },
        { id: "a", kind: "service", params: { serviceTime: steady(20), concurrency: 4 } },
        { id: "b", kind: "service", params: { serviceTime: steady(20), concurrency: 4 } },
      ],
      edges: [
        { id: "e0", from: "client", to: "line" },
        { id: "e1", from: "line", to: "a" },
        { id: "e2", from: "line", to: "b" },
      ],
    };
    const result = simulate(design, { seed: 1, durationMs: 20_000 });
    expect(result.components.a!.arrivals + result.components.b!.arrivals).toBeLessThanOrEqual(result.components.line!.served);
    expect(result.requests.failed).toBe(0);
  });

  it("makes the Queue's wait show up in the latency breakdown", () => {
    const design = lined("sync", { rps: 40, worker: { concurrency: 1, serviceTime: steady(20) } });
    const { breakdowns } = simulate(design, { seed: 3, durationMs: 120_000, profiles: [{ aboveMs: 40 }] });
    const slow = breakdowns![0]!;
    expect(slow.requests).toBeGreaterThan(0);
    expect(slow.components[0]).toMatchObject({ id: "line" });
    expect(slow.components[0]!.waitMs).toBeGreaterThan(10);
  });
});
