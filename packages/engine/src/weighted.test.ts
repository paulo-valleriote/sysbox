import { MAX_TOTAL_RPS, type DesignInput } from "@sysbox/schema";
import { describe, expect, it } from "vitest";
import { createSimulation, simulate } from "./index";

const exp = (meanMs: number) => ({ meanMs, distribution: "exponential" as const });

function twoTier(rps: number): DesignInput {
  return {
    components: [
      { id: "client", kind: "client", params: { rps } },
      { id: "api", kind: "service", params: { instances: 100, concurrency: 20, queueCapacity: 5000, serviceTime: exp(5) } },
      { id: "db", kind: "database", params: { instances: 1, concurrency: 400, queueCapacity: 5000, serviceTime: exp(2) } },
    ],
    edges: [
      { id: "e1", from: "client", to: "api" },
      { id: "e2", from: "api", to: "db" },
    ],
  };
}

describe("weighted requests (ADR 0003)", () => {
  it("does nothing at or below the threshold", () => {
    expect(createSimulation(twoTier(20_000), { seed: 1 }).weight).toBe(1);
  });

  it("weighs each simulated request above the threshold", () => {
    expect(createSimulation(twoTier(50_000), { seed: 1 }).weight).toBe(3);
    expect(createSimulation(twoTier(MAX_TOTAL_RPS), { seed: 1 }).weight).toBe(50);
  });

  it("reports real-scale counts, and a metric close to the unweighted run", () => {
    const design = twoTier(30_000);
    const exact = simulate(design, { seed: 1, durationMs: 5000, weight: 1 });
    const weighted = simulate(design, { seed: 1, durationMs: 5000 });

    expect(weighted.requests.generated / 150_000).toBeGreaterThan(0.97);
    expect(weighted.requests.generated / 150_000).toBeLessThan(1.03);
    expect(weighted.components.api!.arrivals / exact.components.api!.arrivals).toBeGreaterThan(0.95);
    expect(weighted.components.api!.arrivals / exact.components.api!.arrivals).toBeLessThan(1.05);
    expect(weighted.components.api!.utilization).toBeCloseTo(exact.components.api!.utilization, 1);
    expect(weighted.latencyMs.p50).toBeGreaterThan(exact.latencyMs.p50 * 0.85);
    expect(weighted.latencyMs.p50).toBeLessThan(exact.latencyMs.p50 * 1.15);
  });

  it("keeps request conservation in real-scale counts", () => {
    const r = simulate(twoTier(60_000), { seed: 2, durationMs: 3000 }).requests;
    expect(r.completed + r.failed + r.inFlight).toBe(r.generated);
  });

  it("still shows overload when capacity is short", () => {
    const small = twoTier(40_000);
    small.components![1]!.params = { instances: 5, concurrency: 20, queueCapacity: 500, serviceTime: exp(5) } as never;
    const r = simulate(small, { seed: 1, durationMs: 5000 });
    expect(r.components.api!.utilization).toBeGreaterThan(0.95);
    expect(r.components.api!.rejected).toBeGreaterThan(0);
    expect(r.requests.failed).toBeGreaterThan(r.requests.generated * 0.3);
  });

  it("scales a snapshot to real numbers too", () => {
    const sim = createSimulation(twoTier(60_000), { seed: 1 });
    sim.advanceTo(3000);
    const snap = sim.snapshot();
    expect(snap.components.api!.servers).toBeGreaterThan(1900);
    expect(snap.components.api!.servers).toBeLessThanOrEqual(2100);
    expect(snap.window.rps).toBeGreaterThan(55_000);
    expect(snap.window.rps).toBeLessThan(65_000);
  });

  it("refuses a rate above the ceiling", () => {
    const sim = createSimulation(twoTier(100), { seed: 1 });
    expect(() => sim.setRate("client", MAX_TOTAL_RPS + 1)).toThrow(/ceiling/);
    expect(() => sim.setRateMultiplier(MAX_TOTAL_RPS)).toThrow(/ceiling/);
    expect(() => sim.setRate("client", MAX_TOTAL_RPS + 1)).toThrow(expect.objectContaining({ code: "rate-ceiling", params: { max: MAX_TOTAL_RPS } }));
  });

  it("plans for the peak rate given up front", () => {
    expect(createSimulation(twoTier(100), { seed: 1, peakRps: 200_000 }).weight).toBe(10);
  });
});

describe("weighting preserves latency", () => {
  it("leaves the latency of an unloaded small pool as it is, even when it counts for less than one server", () => {
    const small: DesignInput = {
      components: [
        { id: "client", kind: "client", params: { rps: 100 } },
        { id: "api", kind: "service", params: { instances: 1, concurrency: 4, serviceTime: { meanMs: 20, sigma: 0 } } },
      ],
      edges: [{ id: "e1", from: "client", to: "api" }],
    };
    const exact = simulate(small, { seed: 1, durationMs: 120_000, weight: 1 });
    const weighted = simulate(small, { seed: 1, durationMs: 120_000, weight: 50 });
    expect(exact.latencyMs.p50).toBeCloseTo(20, 0);
    expect(weighted.latencyMs.p50).toBeCloseTo(20, 0);
    expect(weighted.latencyMs.p99).toBeLessThan(exact.latencyMs.p99 * 1.5 + 5);
  });
});

describe("speed (ADR 0003)", () => {
  // Coarse regression guard; `npm run bench` is the real measure (goal: 10 min at 12k rps in about 10 s).
  it("evaluates 10 minutes at 12k rps well within the time a person will wait", () => {
    const start = performance.now();
    simulate(twoTier(12_000), { seed: 1, durationMs: 600_000 });
    expect(performance.now() - start).toBeLessThan(15_000);
  });
});
