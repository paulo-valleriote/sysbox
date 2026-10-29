import type { DesignInput, Fault } from "@sysbox/schema";
import { describe, expect, it } from "vitest";
import { createSimulation } from "./index";

const exp = (meanMs: number) => ({ meanMs, distribution: "exponential" as const });

function service(rps: number, params: Record<string, unknown> = {}, edge: Record<string, unknown> = {}): DesignInput {
  return {
    components: [
      { id: "client", kind: "client", params: { rps } },
      { id: "api", kind: "service", params: { serviceTime: exp(10), concurrency: 20, ...params } },
    ],
    edges: [{ id: "e1", from: "client", to: "api", ...edge }],
  };
}

/** Stats of what happens between two instants. */
function between(sim: ReturnType<typeof createSimulation>, from: number, to: number) {
  sim.advanceTo(from);
  const before = sim.result();
  sim.advanceTo(to);
  const after = sim.result();
  const failed = after.requests.failed - before.requests.failed;
  const finished = failed + after.requests.completed - before.requests.completed;
  return {
    failureRatio: failed / finished,
    apiArrivals: after.components.api!.arrivals - before.components.api!.arrivals,
    generated: after.requests.generated - before.requests.generated,
    p50: sim.snapshot().window.latencyMs.p50,
  };
}

describe("a sync Queue in front of an overloaded service", () => {
  /** client --> sync Queue --> service with 100 rps of capacity, 200 rps offered. */
  function queued(maxMessages: number): DesignInput {
    return {
      components: [
        { id: "client", kind: "client", params: { rps: 200 } },
        { id: "line", kind: "queue", params: { mode: "sync", serviceTime: exp(0.1), concurrency: 100, maxMessages } },
        { id: "api", kind: "service", params: { serviceTime: exp(10), concurrency: 1 } },
      ],
      edges: [
        { id: "e0", from: "client", to: "line" },
        { id: "e1", from: "line", to: "api" },
      ],
    };
  }

  it("with room for a long line, latency grows with it", () => {
    const sim = createSimulation(queued(100_000), { seed: 1 });
    expect(between(sim, 20_000, 30_000).p50).toBeGreaterThan(1000);
  });

  it("with little room, it turns requests away early to keep latency bounded", () => {
    const sim = createSimulation(queued(20), { seed: 1 });
    const { p50, failureRatio } = between(sim, 20_000, 30_000);
    expect(p50).toBeLessThan(400); // at most ~20 waiting at 10 ms each
    expect(failureRatio).toBeGreaterThan(0.4);
    expect(failureRatio).toBeLessThan(0.6);
  });
});

describe("circuit breaker", () => {
  const breaker = { failureRatio: 0.5, minRequests: 20, openMs: 5000 };
  const broken: Fault = { id: "f1", target: "api", kind: "error-rate", ratio: 1 };

  it("stops sending to a failing component, and fails fast meanwhile", () => {
    const sim = createSimulation(service(100, {}, { breaker }), { seed: 1 });
    sim.injectFault(broken);
    const { apiArrivals, generated, failureRatio, p50 } = between(sim, 5_000, 25_000);
    expect(failureRatio).toBe(1);
    expect(apiArrivals).toBeLessThan(generated * 0.1); // only probes get through
    expect(p50).toBe(0);
  });

  it("without a breaker, every request reaches the failing component", () => {
    const sim = createSimulation(service(100), { seed: 1 });
    sim.injectFault(broken);
    const { apiArrivals, generated } = between(sim, 5_000, 25_000);
    expect(apiArrivals).toBe(generated);
  });

  it("closes again once a probe succeeds after the fault is lifted", () => {
    const sim = createSimulation(service(100, {}, { breaker }), { seed: 1 });
    sim.injectFault(broken);
    sim.advanceTo(10_000);
    sim.clearFault("f1");
    sim.advanceTo(20_000); // open period over, probe goes through
    expect(between(sim, 20_000, 30_000).failureRatio).toBe(0);
  });
});

describe("circuit breaker with a lost probe", () => {
  it("probes again when the first probe never answers", () => {
    const breaker = { failureRatio: 0.5, minRequests: 20, openMs: 5000 };
    const sim = createSimulation(service(100, {}, { breaker }), { seed: 1 }); // no edge timeout
    sim.injectFault({ id: "bad", target: "api", kind: "error-rate", ratio: 1 });
    sim.advanceTo(3_000); // open
    sim.injectFault({ id: "cut", target: "e1", kind: "partition" });
    sim.clearFault("bad");
    sim.advanceTo(15_000); // the first probe is lost in the partition
    sim.clearFault("cut");
    sim.advanceTo(30_000);
    expect(between(sim, 30_000, 40_000).failureRatio).toBe(0);
  });
});

describe("autoscaling", () => {
  const autoscale = { minInstances: 1, maxInstances: 10, targetUtilization: 0.6, cooldownMs: 30_000 };
  const params = { concurrency: 10, serviceTime: exp(100), autoscale }; // 100 rps per instance

  it("adds instances under load until it is served", () => {
    const sim = createSimulation(service(300, params), { seed: 1 });
    sim.advanceTo(120_000);
    expect(sim.snapshot().components.api!.servers).toBeGreaterThanOrEqual(4);
    expect(between(sim, 120_000, 140_000).failureRatio).toBeLessThan(0.01);
  });

  it("stays at its fixed size without autoscaling", () => {
    const sim = createSimulation(service(300, { ...params, autoscale: undefined }), { seed: 1 });
    expect(between(sim, 60_000, 80_000).failureRatio).toBeGreaterThan(0.5);
  });

  it("removes instances again, after the cooldown, when load drops", () => {
    const sim = createSimulation(service(300, params), { seed: 1 });
    sim.advanceTo(120_000);
    sim.setRateMultiplier(0.1);
    sim.advanceTo(125_000);
    expect(sim.snapshot().components.api!.instances).toBeGreaterThanOrEqual(4); // cooldown not over
    sim.advanceTo(300_000);
    expect(sim.snapshot().components.api!.instances).toBeLessThanOrEqual(2);
  });

  it("starts scaling when it is switched on while running", () => {
    const sim = createSimulation(service(300, { ...params, autoscale: undefined }), { seed: 1 });
    sim.advanceTo(20_000);
    sim.setParams("api", { ...params });
    sim.advanceTo(140_000);
    expect(sim.snapshot().components.api!.instances).toBeGreaterThanOrEqual(4);
    expect(sim.snapshot().components.api!.servers).toBeGreaterThanOrEqual(4);
  });

  it("keeps the scaled size when another parameter is edited, and goes back to the configured size when switched off", () => {
    const sim = createSimulation(service(300, params), { seed: 1 });
    sim.advanceTo(120_000);
    const scaled = sim.snapshot().components.api!.instances;
    expect(scaled).toBeGreaterThanOrEqual(4);
    sim.setParams("api", { ...params, instances: 1, serviceTime: { meanMs: 10 } }); // as the Playground sends it: the whole params
    expect(sim.snapshot().components.api!.instances).toBe(scaled);
    sim.setParams("api", { ...params, instances: 1, autoscale: undefined });
    expect(sim.snapshot().components.api!.instances).toBe(1);
  });

  it("never leaves its bounds", () => {
    const sim = createSimulation(service(5000, { ...params, autoscale: { ...autoscale, maxInstances: 3 } }), { seed: 1 });
    sim.advanceTo(200_000);
    expect(sim.snapshot().components.api!.instances).toBe(3);
  });
});
