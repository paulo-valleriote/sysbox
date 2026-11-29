import type { DesignInput } from "@sysbox/schema";
import { describe, expect, it } from "vitest";
import { simulate } from "./index";

type ServiceTime = { meanMs: number; distribution?: "lognormal" | "exponential" };

/** client --> service, with the service sized by the caller. */
function singleService(opts: {
  rps: number;
  serviceTime: ServiceTime;
  instances?: number;
  concurrency?: number;
}): DesignInput {
  const { rps, serviceTime, ...capacity } = opts;
  return {
    components: [
      { id: "client", kind: "client", params: { rps } },
      { id: "api", kind: "service", params: { serviceTime, ...capacity } },
    ],
    edges: [{ id: "e1", from: "client", to: "api" }],
  };
}

const exp = (meanMs: number): ServiceTime => ({ meanMs, distribution: "exponential" });

describe("simulate", () => {
  it("replays identically for the same seed and differs for another", () => {
    const design = singleService({ rps: 40, serviceTime: exp(10) });
    const a = simulate(design, { seed: 1, durationMs: 10_000 });
    const b = simulate(design, { seed: 1, durationMs: 10_000 });
    const c = simulate(design, { seed: 2, durationMs: 10_000 });
    expect(a).toEqual(b);
    expect(a.requests.generated).toBeGreaterThan(0);
    expect(c).not.toEqual(a);
  });

  it("rejects a run without a positive finite duration", () => {
    const design = singleService({ rps: 10, serviceTime: exp(10) });
    expect(() => simulate(design, { seed: 1, durationMs: 0 })).toThrow(/durationMs/);
    expect(() => simulate(design, { seed: 1, durationMs: Infinity })).toThrow(/durationMs/);
  });

  it("conserves requests: generated = completed + failed + in flight", () => {
    const design = singleService({ rps: 200, serviceTime: exp(10) });
    const { requests, byClass, components } = simulate(design, { seed: 9, durationMs: 20_000 });
    expect(requests.failed).toBeGreaterThan(0); // overloaded, so some are rejected
    expect(requests.generated).toBe(requests.completed + requests.failed + requests.inFlight);
    // Without timeouts or retries, the only way to fail here is every server being busy.
    expect(requests.failed).toBe(components.api!.rejected);
    expect(byClass.default).toMatchObject({
      generated: requests.generated,
      completed: requests.completed,
      failed: requests.failed,
    });
  });

  describe("against queueing theory", () => {
    const DURATION_MS = 2_000_000; // long enough that the empty start is negligible

    /** client --> sync Queue --> service: the Queue is where requests wait, so the service sees M/M/c. */
    function behindQueue(opts: Parameters<typeof singleService>[0]): DesignInput {
      const { components = [], edges } = singleService(opts);
      return {
        components: [
          components[0]!,
          { id: "line", kind: "queue", params: { mode: "sync", serviceTime: exp(0.01), concurrency: 1000 } },
          components[1]!,
        ],
        edges: [
          { id: "e0", from: "client", to: "line" },
          { id: "e1", from: "line", to: "api" },
        ],
      };
    }

    it("matches M/M/1 behind a sync Queue: lambda=50/s, mu=100/s gives W=20ms, rho=0.5", () => {
      const result = simulate(behindQueue({ rps: 50, serviceTime: exp(10) }), {
        seed: 11,
        durationMs: DURATION_MS,
      });
      const api = result.components.api!;
      expect(api.utilization).toBeCloseTo(0.5, 1);
      expect(result.requests.failed).toBe(0);
      expect(result.latencyMs.mean).toBeGreaterThan(20 * 0.95);
      expect(result.latencyMs.mean).toBeLessThan(20 * 1.05);
      // Sojourn time is Exp(mu - lambda = 50/s): median = ln2 / 50 = 13.86ms.
      expect(result.latencyMs.p50).toBeGreaterThan(13.86 * 0.95);
      expect(result.latencyMs.p50).toBeLessThan(13.86 * 1.05);
      // ... and p99 = ln100 / 50 = 92.1ms.
      expect(result.latencyMs.p99).toBeGreaterThan(92.1 * 0.93);
      expect(result.latencyMs.p99).toBeLessThan(92.1 * 1.07);
    });

    it("matches M/M/c behind a sync Queue: c=4 (2 instances x 2), lambda=30/s, mu=10/s each gives W=150.9ms", () => {
      // Erlang C with a = lambda/mu = 3, c = 4: P(wait) = 13.5 / 26.5, Wq = P / (c*mu - lambda).
      const result = simulate(
        behindQueue({ rps: 30, serviceTime: exp(100), instances: 2, concurrency: 2 }),
        { seed: 12, durationMs: DURATION_MS },
      );
      expect(result.components.api!.utilization).toBeCloseTo(0.75, 1);
      expect(result.latencyMs.mean).toBeGreaterThan(150.9 * 0.95);
      expect(result.latencyMs.mean).toBeLessThan(150.9 * 1.05);
    });

    it("matches M/M/c/c with no Queue: c=4, a=3 turns away the Erlang B share, 3.375 / 16.375", () => {
      const result = simulate(
        singleService({ rps: 30, serviceTime: exp(100), instances: 2, concurrency: 2 }),
        { seed: 14, durationMs: DURATION_MS },
      );
      const api = result.components.api!;
      expect(api.rejected / api.arrivals).toBeGreaterThan((3.375 / 16.375) * 0.95);
      expect(api.rejected / api.arrivals).toBeLessThan((3.375 / 16.375) * 1.05);
    });

    it("obeys Little's law: L = lambda * W, per component and end to end", () => {
      const design: DesignInput = {
        components: [
          { id: "client", kind: "client", params: { rps: 80 } },
          { id: "lb", kind: "load-balancer", params: { serviceTime: exp(1), concurrency: 4 } },
          { id: "api", kind: "service", params: { serviceTime: { meanMs: 20 }, instances: 3, concurrency: 2 } },
        ],
        edges: [
          { id: "e1", from: "client", to: "lb" },
          { id: "e2", from: "lb", to: "api" },
        ],
      };
      const result = simulate(design, { seed: 13, durationMs: 500_000 });
      const seconds = result.durationMs / 1000;
      for (const stats of Object.values(result.components)) {
        const lambda = stats.served / seconds;
        const littleL = lambda * (stats.meanSojournMs / 1000);
        expect(stats.meanInSystem).toBeGreaterThan(littleL * 0.97);
        expect(stats.meanInSystem).toBeLessThan(littleL * 1.03);
      }
      const throughput = result.requests.completed / seconds;
      const endToEndL = throughput * (result.latencyMs.mean / 1000);
      expect(result.meanInFlight).toBeGreaterThan(endToEndL * 0.97);
      expect(result.meanInFlight).toBeLessThan(endToEndL * 1.03);
    });
  });

  describe("edges and routing", () => {
    const constant = (meanMs: number): ServiceTime => ({ meanMs, distribution: "lognormal" });

    function withEdge(edge: { timeoutMs?: number; retries?: number }, serviceMs: number): DesignInput {
      const design = singleService({
        rps: 2,
        serviceTime: { ...constant(serviceMs), sigma: 0 } as ServiceTime,
        instances: 50,
      });
      design.edges![0] = { id: "e1", from: "client", to: "api", ...edge };
      return design;
    }

    it("fails requests whose attempts all time out, and the abandoned work still runs", () => {
      const result = simulate(withEdge({ timeoutMs: 50, retries: 2 }, 100), {
        seed: 21,
        durationMs: 200_000,
      });
      expect(result.requests.completed).toBe(0);
      expect(result.requests.failed).toBeGreaterThan(300);
      // Every failed request made 3 attempts; each attempt reached the service.
      expect(result.components.api!.arrivals).toBeGreaterThanOrEqual(3 * result.requests.failed);
      expect(result.components.api!.arrivals).toBeLessThanOrEqual(3 * result.requests.generated);
    });

    it("does not time out requests that finish within the timeout", () => {
      const result = simulate(withEdge({ timeoutMs: 500, retries: 2 }, 10), {
        seed: 22,
        durationMs: 100_000,
      });
      expect(result.requests.failed).toBe(0);
      expect(result.components.api!.arrivals).toBe(result.requests.generated);
    });

    it("alternates a load balancer's outgoing edges round-robin", () => {
      const design: DesignInput = {
        components: [
          { id: "client", kind: "client", params: { rps: 100 } },
          { id: "lb", kind: "load-balancer", params: { serviceTime: exp(0.1) } },
          { id: "a", kind: "service", params: { serviceTime: exp(1) } },
          { id: "b", kind: "service", params: { serviceTime: exp(1) } },
        ],
        edges: [
          { id: "e0", from: "client", to: "lb" },
          { id: "e1", from: "lb", to: "a" },
          { id: "e2", from: "lb", to: "b" },
        ],
      };
      const { components } = simulate(design, { seed: 23, durationMs: 60_000 });
      expect(Math.abs(components.a!.arrivals - components.b!.arrivals)).toBeLessThanOrEqual(1);
      expect(components.a!.arrivals).toBeGreaterThan(2000);
    });

    it("routes each request class only over the edges that accept it", () => {
      const design: DesignInput = {
        components: [
          { id: "client", kind: "client", params: { rps: 200 } },
          { id: "cache", kind: "cache", params: { serviceTime: exp(1) } },
          { id: "db", kind: "database", params: { serviceTime: exp(1) } },
        ],
        edges: [
          { id: "e1", from: "client", to: "cache", classes: ["read"] },
          { id: "e2", from: "client", to: "db", classes: ["write"] },
        ],
      };
      const result = simulate(design, {
        seed: 24,
        durationMs: 100_000,
        requestClasses: [
          { id: "read", share: 0.7 },
          { id: "write", share: 0.3 },
        ],
      });
      expect(result.components.cache!.arrivals).toBe(result.byClass.read!.generated);
      expect(result.components.db!.arrivals).toBe(result.byClass.write!.generated);
      const readShare = result.byClass.read!.generated / result.requests.generated;
      expect(readShare).toBeGreaterThan(0.69);
      expect(readShare).toBeLessThan(0.71);
    });
  });
});
