import type { DesignInput } from "@sysbox/schema";
import { describe, expect, it } from "vitest";
import { createSimulation, simulate } from "./index";

const exp = (meanMs: number) => ({ meanMs, distribution: "exponential" as const });

function singleService(rps: number, extra: Record<string, unknown> = {}): DesignInput {
  return {
    components: [
      { id: "client", kind: "client", params: { rps } },
      { id: "api", kind: "service", params: { serviceTime: exp(10), concurrency: 20, ...extra } },
    ],
    edges: [{ id: "e1", from: "client", to: "api" }],
  };
}

describe("createSimulation", () => {
  it("gives the same result when advanced in steps as in one go", () => {
    const design = singleService(80);
    const stepped = createSimulation(design, { seed: 5 });
    for (let t = 500; t <= 10_000; t += 500) stepped.advanceTo(t);
    expect(stepped.now).toBe(10_000);
    expect(stepped.result()).toEqual(simulate(design, { seed: 5, durationMs: 10_000 }));
  });

  describe("Pressure on request rate", () => {
    const generatedBetween = (sim: ReturnType<typeof createSimulation>, from: number, to: number) => {
      sim.advanceTo(from);
      const before = sim.result().requests.generated;
      sim.advanceTo(to);
      return sim.result().requests.generated - before;
    };

    it("scales every Client with a multiplier and stops them at zero", () => {
      const sim = createSimulation(singleService(100), { seed: 3 });
      const base = generatedBetween(sim, 0, 20_000); // ~2000
      expect(base).toBeGreaterThan(1800);
      expect(base).toBeLessThan(2200);

      sim.setRateMultiplier(3);
      const tripled = generatedBetween(sim, 20_000, 40_000); // ~6000
      expect(tripled).toBeGreaterThan(5500);
      expect(tripled).toBeLessThan(6500);

      sim.setRateMultiplier(0);
      expect(generatedBetween(sim, 40_000, 60_000)).toBe(0);

      sim.setRateMultiplier(1);
      expect(generatedBetween(sim, 60_000, 80_000)).toBeGreaterThan(1800);
    });

    it("overrides the rate of a single Client", () => {
      const design: DesignInput = {
        components: [
          { id: "a", kind: "client", params: { rps: 10 } },
          { id: "b", kind: "client", params: { rps: 10 } },
          { id: "api", kind: "service", params: { serviceTime: exp(1) } },
        ],
        edges: [
          { id: "ea", from: "a", to: "api" },
          { id: "eb", from: "b", to: "api" },
        ],
      };
      const sim = createSimulation(design, { seed: 1 });
      sim.setRate("b", 0);
      sim.advanceTo(20_000);
      expect(sim.result().requests.generated).toBeGreaterThan(150); // only "a": ~200
      expect(sim.result().requests.generated).toBeLessThan(250);
      expect(() => sim.setRate("api", 5)).toThrow(/client/i);
    });

    it("stays deterministic when the rate changes", () => {
      const run = () => {
        const sim = createSimulation(singleService(50), { seed: 8 });
        sim.advanceTo(1000);
        sim.setRateMultiplier(2.5);
        sim.advanceTo(5000);
        return sim.result();
      };
      expect(run()).toEqual(run());
    });
  });

  describe("live component parameters", () => {
    it("stops turning requests away after instances are added", () => {
      const sim = createSimulation(singleService(200, { concurrency: 1 }), { seed: 6 });
      sim.advanceTo(10_000); // capacity is 100/s against 200/s: overloaded
      const before = sim.result().components.api!;
      expect(before.rejected).toBeGreaterThan(500);

      sim.setParams("api", { instances: 20 }); // capacity 2000/s
      sim.advanceTo(10_100);
      const after = sim.result().components.api!;
      sim.advanceTo(30_000);
      const end = sim.result().components.api!;
      expect(end.rejected - after.rejected).toBe(0);
      expect(sim.snapshot().components.api!.servers).toBe(20);
    });

    it("applies a new service time to later requests", () => {
      const sim = createSimulation(singleService(10), { seed: 2 });
      sim.advanceTo(30_000);
      const fast = sim.result().components.api!.meanSojournMs;
      expect(fast).toBeLessThan(20);

      sim.setParams("api", { serviceTime: exp(200) });
      sim.advanceTo(150_000);
      expect(sim.snapshot().window.latencyMs.p50).toBeGreaterThan(100);
    });

    it("rejects clients, unknown components and invalid values", () => {
      const sim = createSimulation(singleService(10), { seed: 2 });
      expect(() => sim.setParams("client", { instances: 2 })).toThrow(/client/i);
      expect(() => sim.setParams("nope", { instances: 2 })).toThrow(/unknown/i);
      expect(() => sim.setParams("api", { instances: 0 })).toThrow();
    });
  });

  describe("request traces", () => {
    const chain: DesignInput = {
      components: [
        { id: "client", kind: "client", params: { rps: 100 } },
        { id: "api", kind: "service", params: { serviceTime: exp(5), concurrency: 20 } },
        { id: "db", kind: "database", params: { serviceTime: exp(5), concurrency: 20 } },
      ],
      edges: [
        { id: "e1", from: "client", to: "api" },
        { id: "e2", from: "api", to: "db" },
      ],
    };

    it("records nothing unless sampling is on", () => {
      const sim = createSimulation(chain, { seed: 1 });
      sim.advanceTo(5000);
      expect(sim.drainTrace()).toEqual([]);
    });

    it("follows sampled requests hop by hop and clears on drain", () => {
      const sim = createSimulation(chain, { seed: 1, traceEvery: 10 });
      sim.advanceTo(10_000);
      const events = sim.drainTrace();
      expect(sim.drainTrace()).toEqual([]);

      const byRequest = new Map<number, typeof events>();
      for (const e of events) byRequest.set(e.request, [...(byRequest.get(e.request) ?? []), e]);
      const generated = sim.result().requests.generated;
      expect(byRequest.size).toBeGreaterThan(generated / 10 - 2);
      expect(byRequest.size).toBeLessThan(generated / 10 + 2);

      const finished = [...byRequest.values()].filter((t) => t.at(-1)!.kind === "end");
      expect(finished.length).toBeGreaterThan(50);
      for (const trace of finished) {
        expect(trace.map((e) => (e.kind === "hop" ? e.edge : e.kind))).toEqual(["e1", "e2", "end"]);
        expect(trace.at(-1)).toMatchObject({ kind: "end", ok: true });
        expect(trace.map((e) => e.at)).toEqual([...trace.map((e) => e.at)].sort((a, b) => a - b));
      }
    });

    it("marks where a sampled request was turned away", () => {
      const overloaded = singleService(500, { concurrency: 1 });
      const sim = createSimulation(overloaded, { seed: 1, traceEvery: 1 });
      sim.advanceTo(2000);
      const rejects = sim.drainTrace().filter((e) => e.kind === "reject");
      expect(rejects.length).toBeGreaterThan(100);
      expect(rejects[0]).toMatchObject({ component: "api" });
    });

    it("does not change the simulation outcome", () => {
      const plain = createSimulation(chain, { seed: 4 });
      const traced = createSimulation(chain, { seed: 4, traceEvery: 3 });
      plain.advanceTo(10_000);
      traced.advanceTo(10_000);
      expect(traced.result()).toEqual(plain.result());
    });

    it("can change the sampling rate while running", () => {
      const sim = createSimulation(chain, { seed: 1 });
      sim.setTraceEvery(1);
      sim.advanceTo(1000);
      const all = sim.drainTrace().filter((e) => e.kind === "end").length;
      const { completed, failed } = sim.result().requests;
      expect(all).toBe(completed + failed);
      sim.setTraceEvery(0);
      sim.advanceTo(1100);
      sim.drainTrace(); // requests already sampled may still end
      sim.advanceTo(2000);
      expect(sim.drainTrace()).toEqual([]);
      expect(() => sim.setTraceEvery(-1)).toThrow();
    });
  });

  it("can skip keeping every latency, so a long live run stays bounded", () => {
    const sim = createSimulation(singleService(100), { seed: 1, keepLatencies: false });
    sim.advanceTo(20_000);
    expect(sim.result().requests.completed).toBeGreaterThan(1000);
    expect(sim.result().latencyMs).toEqual({ mean: 0, p50: 0, p95: 0, p99: 0 });
    expect(sim.snapshot().window.latencyMs.p99).toBeGreaterThan(0); // the rolling window still works
  });
});
