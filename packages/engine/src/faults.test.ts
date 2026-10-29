import type { DesignInput, Fault } from "@sysbox/schema";
import { describe, expect, it } from "vitest";
import { createSimulation } from "./index";

const exp = (meanMs: number) => ({ meanMs, distribution: "exponential" as const });

function service(rps: number, extra: Record<string, unknown> = {}, edge: Record<string, unknown> = {}): DesignInput {
  return {
    components: [
      { id: "client", kind: "client", params: { rps } },
      { id: "api", kind: "service", params: { serviceTime: exp(10), concurrency: 20, ...extra } },
    ],
    edges: [{ id: "e1", from: "client", to: "api", ...edge }],
  };
}

/** Failure ratio and p50 latency of the requests that finish between two instants. */
function measure(sim: ReturnType<typeof createSimulation>, from: number, to: number) {
  sim.advanceTo(from);
  const before = sim.result().requests;
  sim.advanceTo(to);
  const after = sim.result().requests;
  const finished = after.completed + after.failed - before.completed - before.failed;
  return { failureRatio: (after.failed - before.failed) / finished, windowP50: sim.snapshot().window.latencyMs.p50 };
}

/** 100 servers of 100 ms (1000 rps): offered 700 rps it loses almost nothing, and it loses a lot once instances go. */
const bigPool = { instances: 2, concurrency: 50, serviceTime: exp(100) };

const fault = (f: Record<string, unknown>) => ({ id: "f1", target: "api", ...f }) as Fault;

describe("Faults", () => {
  it("kill-instances cuts capacity until the fault is cleared", () => {
    const sim = createSimulation(service(700, bigPool), { seed: 1 });
    expect(measure(sim, 20_000, 40_000).failureRatio).toBeLessThan(0.01); // 70% utilization
    sim.injectFault(fault({ kind: "kill-instances", count: 1 }));
    expect(measure(sim, 40_000, 60_000).failureRatio).toBeGreaterThan(0.2); // half the servers for 700 rps against 500
    sim.clearFault("f1");
    measure(sim, 60_000, 70_000);
    expect(measure(sim, 70_000, 90_000).failureRatio).toBe(0);
  });

  it("saturate removes a fraction of capacity", () => {
    const sim = createSimulation(service(700, bigPool), { seed: 1 });
    sim.injectFault(fault({ kind: "saturate", ratio: 0.5 }));
    expect(measure(sim, 20_000, 40_000).failureRatio).toBeGreaterThan(0.2);
  });

  it("slow-down multiplies service time", () => {
    const sim = createSimulation(service(10), { seed: 1 });
    const normal = measure(sim, 0, 20_000).windowP50;
    sim.injectFault(fault({ kind: "slow-down", factor: 5 }));
    measure(sim, 20_000, 30_000);
    expect(measure(sim, 30_000, 50_000).windowP50).toBeGreaterThan(normal * 3);
  });

  it("error-rate fails that share of served requests", () => {
    const sim = createSimulation(service(50), { seed: 1 });
    sim.injectFault(fault({ kind: "error-rate", ratio: 0.5 }));
    const { failureRatio } = measure(sim, 0, 40_000);
    expect(failureRatio).toBeGreaterThan(0.45);
    expect(failureRatio).toBeLessThan(0.55);
  });

  it("network-latency adds delay on an edge", () => {
    const sim = createSimulation(service(10), { seed: 1 });
    sim.injectFault({ id: "f1", target: "e1", kind: "network-latency", addedMs: 200, lossRatio: 0 });
    expect(measure(sim, 5_000, 25_000).windowP50).toBeGreaterThan(200);
  });

  it("network-latency with loss drops requests; the edge timeout turns them into failures", () => {
    const sim = createSimulation(service(50, {}, { timeoutMs: 100 }), { seed: 1 });
    sim.injectFault({ id: "f1", target: "e1", kind: "network-latency", addedMs: 0, lossRatio: 0.3 });
    const { failureRatio } = measure(sim, 0, 40_000);
    expect(failureRatio).toBeGreaterThan(0.25);
    expect(failureRatio).toBeLessThan(0.35);
  });

  it("partition drops everything on an edge", () => {
    const sim = createSimulation(service(50, {}, { timeoutMs: 100 }), { seed: 1 });
    sim.injectFault({ id: "f1", target: "e1", kind: "partition" });
    expect(measure(sim, 0, 10_000).failureRatio).toBe(1);
    sim.clearFault("f1");
    measure(sim, 10_000, 12_000);
    expect(measure(sim, 12_000, 20_000).failureRatio).toBe(0);
  });

  it("rejects a fault aimed at an unknown target or a wrong kind of target", () => {
    const sim = createSimulation(service(10), { seed: 1 });
    expect(() => sim.injectFault(fault({ target: "nope", kind: "partition" }))).toThrow(/unknown/);
    expect(() => sim.injectFault(fault({ target: "api", kind: "partition" }))).toThrow(/edge/);
    expect(() => sim.injectFault(fault({ target: "e1", kind: "slow-down", factor: 2 }))).toThrow(/component/);
    expect(() => sim.clearFault("missing")).toThrow(/unknown fault/);
  });
});
