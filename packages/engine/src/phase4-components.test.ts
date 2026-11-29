import type { DesignInput, RequestClassInput } from "@sysbox/schema";
import { describe, expect, it } from "vitest";
import { simulate } from "./index";

const exp = (meanMs: number) => ({ meanMs, distribution: "exponential" as const });
const fixed = (meanMs: number) => ({ meanMs, sigma: 0 });

function chain(rps: number, ...parts: Record<string, unknown>[]): DesignInput {
  const components = [{ id: "client", kind: "client", params: { rps } }, ...parts] as DesignInput["components"];
  const ids = components!.map((c) => c.id);
  return {
    components,
    edges: ids.slice(1).map((to, i) => ({ id: `e${i}`, from: ids[i]!, to })),
  };
}

describe("rate limiting (WAF, API Gateway, External API)", () => {
  it.each(["waf", "api-gateway", "external-api"])("%s lets only rateLimitRps through", (kind) => {
    const result = simulate(
      chain(
        1000,
        { id: "gate", kind, params: { concurrency: 1000, serviceTime: exp(1), rateLimitRps: 200 } },
        { id: "svc", kind: "service", params: { concurrency: 1000, serviceTime: exp(1) } },
      ),
      { seed: 1, durationMs: 20_000 },
    );
    const passed = result.components.svc!.arrivals / 20;
    expect(passed).toBeGreaterThan(190);
    expect(passed).toBeLessThan(215);
    expect(result.components.gate!.rejected).toBeGreaterThan(result.components.gate!.arrivals * 0.75);
    expect(result.requests.failed).toBe(result.components.gate!.rejected);
  });

  it("passes everything when no limit is set", () => {
    const result = simulate(
      chain(500, { id: "gate", kind: "waf", params: { concurrency: 1000, serviceTime: exp(1) } }),
      { seed: 1, durationMs: 5000 },
    );
    expect(result.requests.failed).toBe(0);
  });
});

describe("maxConnections", () => {
  it("turns requests away instead of queueing them beyond the limit", () => {
    const run = (maxConnections?: number) =>
      simulate(
        chain(500, {
          id: "db",
          kind: "database",
          params: { concurrency: 4, serviceTime: fixed(20), queueCapacity: 10_000, ...(maxConnections && { maxConnections }) },
        }),
        { seed: 1, durationMs: 10_000 },
      );
    const limited = run(10);
    expect(limited.components.db!.rejected).toBeGreaterThan(0);
    expect(limited.components.db!.meanInSystem).toBeLessThanOrEqual(10);
    expect(limited.latencyMs.p99).toBeLessThan(run().latencyMs.p99);
  });
});

describe("Queue delivery", () => {
  const consumers = (delivery: "pull" | "push" | "fan-out", workerParams: Record<string, unknown> = {}): DesignInput => ({
    components: [
      { id: "client", kind: "client", params: { rps: 100 } },
      { id: "q", kind: "queue", params: { serviceTime: exp(1), delivery } },
      { id: "w1", kind: "worker", params: { serviceTime: exp(5), concurrency: 8, ...workerParams } },
      { id: "w2", kind: "worker", params: { serviceTime: exp(5), concurrency: 8, ...workerParams } },
    ],
    edges: [
      { id: "e0", from: "client", to: "q" },
      { id: "e1", from: "q", to: "w1" },
      { id: "e2", from: "q", to: "w2" },
    ],
  });

  it("fan-out gives every consumer a copy of every message", () => {
    const result = simulate(consumers("fan-out"), { seed: 1, durationMs: 10_000 });
    const sent = result.components.q!.served;
    expect(result.components.w1!.arrivals).toBe(sent);
    expect(result.components.w2!.arrivals).toBe(sent);
  });

  it("fan-out keeps request accounting exact: producers finish at the acknowledgement", () => {
    const { requests } = simulate(consumers("fan-out"), { seed: 3, durationMs: 10_000 });
    expect(requests.completed + requests.failed + requests.inFlight).toBe(requests.generated);
    expect(requests.failed).toBe(0);
  });

  it("pull splits messages between consumers", () => {
    const result = simulate(consumers("pull"), { seed: 1, durationMs: 10_000 });
    expect(result.components.w1!.arrivals + result.components.w2!.arrivals).toBeGreaterThan(0);
    expect(result.components.w1!.arrivals + result.components.w2!.arrivals).toBeLessThanOrEqual(result.components.q!.served);
  });

  it("push hands messages to a consumer even when it is busy, so it overflows there", () => {
    const slow = { concurrency: 1, serviceTime: exp(100), queueCapacity: 5 };
    const pushed = simulate(consumers("push", slow), { seed: 1, durationMs: 10_000 });
    const pulled = simulate(consumers("pull", slow), { seed: 1, durationMs: 10_000 });
    expect(pushed.components.w1!.rejected).toBeGreaterThan(0);
    expect(pushed.components.q!.maxQueueDepth).toBeLessThan(pulled.components.q!.maxQueueDepth);
    expect(pulled.components.w1!.rejected).toBe(0);
  });
});

describe("Serverless Function", () => {
  const fn = (rps: number, params: Record<string, unknown> = {}) =>
    chain(rps, { id: "fn", kind: "serverless-function", params: { concurrency: 1, instances: 50, serviceTime: fixed(10), coldStartMs: 500, ...params } });

  it("makes the first request wait for a cold start, then runs warm", () => {
    const result = simulate(fn(2), { seed: 1, durationMs: 10_000 });
    expect(result.components.fn!.coldStarts).toBeGreaterThanOrEqual(1);
    expect(result.components.fn!.coldStarts).toBeLessThan(5);
    expect(result.latencyMs.p99).toBeGreaterThan(500);
    expect(result.latencyMs.p50).toBeLessThan(50);
  });

  it("goes cold again after idling", () => {
    const sim = simulate(fn(0.05, { idleMs: 1000 }), { seed: 4, durationMs: 200_000 });
    // requests ~20 s apart, idle window 1 s: nearly every request is a cold start
    expect(sim.components.fn!.coldStarts!).toBeGreaterThan(sim.requests.generated * 0.8);
  });

  it("pays more cold starts when load needs more containers", () => {
    const low = simulate(fn(2), { seed: 1, durationMs: 10_000 }).components.fn!.coldStarts!;
    const high = simulate(fn(200), { seed: 1, durationMs: 10_000 }).components.fn!.coldStarts!;
    expect(high).toBeGreaterThan(low);
  });
});

describe("CDN", () => {
  it("answers repeated cacheable reads itself", () => {
    const classes: RequestClassInput[] = [{ id: "asset", share: 1, cacheable: true, keyPopularity: { kind: "uniform", keys: 50 } }];
    const result = simulate(
      chain(
        300,
        { id: "cdn", kind: "cdn", params: { concurrency: 100, serviceTime: exp(1), maxKeys: 100 } },
        { id: "origin", kind: "object-storage", params: { concurrency: 10, serviceTime: exp(30) } },
      ),
      { seed: 1, durationMs: 20_000, requestClasses: classes },
    );
    expect(result.components.cdn!.hits!).toBeGreaterThan(result.requests.generated * 0.95);
    expect(result.components.origin!.arrivals).toBeLessThan(100);
  });
});
