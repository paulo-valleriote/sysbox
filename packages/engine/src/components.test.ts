import type { DesignInput, RequestClassInput } from "@sysbox/schema";
import { describe, expect, it } from "vitest";
import { createSimulation, simulate } from "./index";

const exp = (meanMs: number) => ({ meanMs, distribution: "exponential" as const });

function cacheInFrontOfDb(cacheParams: Record<string, unknown>, rps = 200): DesignInput {
  return {
    components: [
      { id: "client", kind: "client", params: { rps } },
      { id: "cache", kind: "cache", params: { serviceTime: exp(1), concurrency: 8, ...cacheParams } },
      { id: "db", kind: "database", params: { serviceTime: exp(5), concurrency: 8 } },
    ],
    edges: [
      { id: "e1", from: "client", to: "cache" },
      { id: "e2", from: "cache", to: "db" },
    ],
  };
}

const cacheable = (keys: number): RequestClassInput[] => [
  { id: "read", share: 1, cacheable: true, keyPopularity: { kind: "uniform", keys } },
];

describe("Cache", () => {
  it("absorbs repeated reads once its keys are warm", () => {
    const result = simulate(cacheInFrontOfDb({ maxKeys: 100 }), {
      seed: 1,
      durationMs: 60_000,
      requestClasses: cacheable(100),
    });
    // 100 keys fit in the cache: only first touches reach the database. A key asked again
    // while its first fetch is still in flight goes to the database too, so allow a little slack.
    expect(result.components.db!.arrivals).toBeGreaterThanOrEqual(100);
    expect(result.components.db!.arrivals).toBeLessThanOrEqual(130);
    expect(result.components.cache!.hits).toBeGreaterThan(result.requests.generated * 0.99);
    expect(result.requests.failed).toBe(0);
  });

  it("hits in proportion to capacity when popularity is uniform (LRU)", () => {
    const result = simulate(cacheInFrontOfDb({ maxKeys: 20 }), {
      seed: 2,
      durationMs: 200_000,
      requestClasses: cacheable(100),
    });
    const { hits, misses } = result.components.cache!;
    expect(hits! + misses!).toBe(result.components.cache!.served);
    expect(hits! / (hits! + misses!)).toBeGreaterThan(0.18); // ~20/100
    expect(hits! / (hits! + misses!)).toBeLessThan(0.22);
    expect(result.components.db!.arrivals).toBe(misses);
  });

  it("caches skewed (zipf) traffic far better than uniform at the same size", () => {
    const run = (keyPopularity: RequestClassInput["keyPopularity"]) =>
      simulate(cacheInFrontOfDb({ maxKeys: 100 }), {
        seed: 3,
        durationMs: 100_000,
        requestClasses: [{ id: "read", share: 1, cacheable: true, keyPopularity }],
      }).components.cache!;
    const zipf = run({ kind: "zipf", keys: 10_000, skew: 1.1 });
    const uniform = run({ kind: "uniform", keys: 10_000 });
    expect(zipf.hits! / zipf.served).toBeGreaterThan(0.5);
    expect(uniform.hits! / uniform.served).toBeLessThan(0.05);
  });

  it("forgets entries after the ttl", () => {
    const withTtl = simulate(cacheInFrontOfDb({ maxKeys: 100, ttlMs: 1000 }, 100), {
      seed: 4,
      durationMs: 60_000,
      requestClasses: cacheable(10),
    });
    const noTtl = simulate(cacheInFrontOfDb({ maxKeys: 100 }, 100), {
      seed: 4,
      durationMs: 60_000,
      requestClasses: cacheable(10),
    });
    // Each of the 10 keys is refetched about once per second (~600 times) vs. once ever
    // (plus a few duplicate fetches while the first answer was still in flight).
    expect(noTtl.components.db!.arrivals).toBeLessThanOrEqual(25);
    expect(withTtl.components.db!.arrivals).toBeGreaterThan(300);
  });

  it("passes non-cacheable requests straight through", () => {
    const result = simulate(cacheInFrontOfDb({ maxKeys: 100 }), {
      seed: 5,
      durationMs: 20_000,
      requestClasses: [{ id: "write", share: 1, cacheable: false }],
    });
    expect(result.components.db!.arrivals).toBe(result.components.cache!.served);
    expect(result.components.cache!.hits ?? 0).toBe(0);
  });
});

function clientToDb(dbParams: Record<string, unknown>, rps: number): DesignInput {
  return {
    components: [
      { id: "client", kind: "client", params: { rps } },
      { id: "db", kind: "database", params: { serviceTime: exp(10), ...dbParams } },
    ],
    edges: [{ id: "e1", from: "client", to: "db" }],
  };
}

const mix = (writeShare: number): RequestClassInput[] =>
  [
    { id: "read", share: 1 - writeShare },
    { id: "write", share: writeShare, write: true },
  ].filter((c) => c.share > 0);

describe("Cache correctness", () => {
  it("only remembers a key once the origin has answered it", () => {
    // The database takes 1s and has room for one request, so the origin rejects nearly everything.
    const design: DesignInput = {
      components: [
        { id: "client", kind: "client", params: { rps: 100 } },
        { id: "cache", kind: "cache", params: { serviceTime: exp(1), concurrency: 8, maxKeys: 100 } },
        { id: "db", kind: "database", params: { serviceTime: { meanMs: 1000, distribution: "exponential" }, queueCapacity: 0 } },
      ],
      edges: [
        { id: "e1", from: "client", to: "cache" },
        { id: "e2", from: "cache", to: "db" },
      ],
    };
    const result = simulate(design, { seed: 1, durationMs: 500, requestClasses: cacheable(5) });
    expect(result.components.db!.rejected).toBeGreaterThan(10);
    // Remembering keys on miss, as before, would turn most of these ~50 requests into hits.
    expect(result.components.cache!.hits!).toBeLessThan(10);
  });

  it("never answers writes from the cache", () => {
    const result = simulate(cacheInFrontOfDb({ maxKeys: 100 }), {
      seed: 5,
      durationMs: 20_000,
      requestClasses: [{ id: "save", share: 1, cacheable: true, write: true, keyPopularity: { kind: "uniform", keys: 5 } }],
    });
    expect(result.components.cache!.hits ?? 0).toBe(0);
    expect(result.components.db!.arrivals).toBe(result.components.cache!.served);
  });
});

describe("Database", () => {
  it("spreads reads over read replicas, which multiplies read capacity", () => {
    const run = (readReplicas: number) =>
      simulate(clientToDb({ readReplicas, queueCapacity: 20 }, 250), {
        seed: 1,
        durationMs: 60_000,
        requestClasses: mix(0),
      });
    const alone = run(0); // one server: 100 rps against 250 rps
    const replicated = run(2); // three servers: 300 rps against 250 rps
    expect(alone.requests.failed / alone.requests.generated).toBeGreaterThan(0.4);
    expect(replicated.requests.failed / replicated.requests.generated).toBeLessThan(0.02);
    expect(replicated.components.db!.utilization).toBeGreaterThan(0.7);
    expect(replicated.components.db!.utilization).toBeLessThan(0.9);
  });

  it("sends writes to the primary only, so replicas do not help write-heavy load", () => {
    const result = simulate(clientToDb({ readReplicas: 3, queueCapacity: 20 }, 150), {
      seed: 2,
      durationMs: 60_000,
      requestClasses: mix(1),
    });
    // 150 writes/s against a single primary with 100/s capacity.
    expect(result.requests.failed / result.requests.generated).toBeGreaterThan(0.25);
    expect(result.components.db!.utilization).toBeLessThan(0.3); // idle replicas dilute the average
  });

  it("counts reads served by a lagging replica shortly after a write as stale", () => {
    const run = (replicaLagMs: number, readReplicas = 2) =>
      simulate(clientToDb({ readReplicas, replicaLagMs }, 60), {
        seed: 3,
        durationMs: 120_000,
        requestClasses: mix(0.2),
      }).components.db!;
    const lagging = run(500);
    const caughtUp = run(0);
    const noReplicas = run(500, 0);
    // A write lands every ~83ms, so almost every replica read falls inside a 500ms lag window.
    expect(lagging.staleReads).toBeGreaterThan(lagging.served * 0.4);
    expect(caughtUp.staleReads).toBe(0);
    expect(noReplicas.staleReads ?? 0).toBe(0);
  });
});

function queueToWorker(
  queueParams: Record<string, unknown>,
  workerParams: Record<string, unknown>,
  rps: number,
): DesignInput {
  return {
    components: [
      { id: "client", kind: "client", params: { rps } },
      { id: "queue", kind: "queue", params: { serviceTime: exp(1), concurrency: 8, ...queueParams } },
      { id: "worker", kind: "worker", params: { serviceTime: exp(20), ...workerParams } },
    ],
    edges: [
      { id: "e1", from: "client", to: "queue" },
      { id: "e2", from: "queue", to: "worker" },
    ],
  };
}

describe("Queue and Worker", () => {
  it("acknowledges the producer right away while the worker falls behind", () => {
    // Worker: 1 server x 20ms = 50/s against 100/s arriving.
    const sim = createSimulation(queueToWorker({}, {}, 100), { seed: 1 });
    sim.advanceTo(20_000);
    const result = sim.result();
    expect(result.requests.failed).toBe(0);
    expect(result.latencyMs.p99).toBeLessThan(30); // never waits for the worker
    const queue = sim.snapshot().components.queue!;
    expect(queue.queueDepth).toBeGreaterThan(500); // ~50/s of backlog for 20s
    expect(result.components.worker!.served).toBeLessThan(1100);
  });

  it("drains the backlog once the producers stop", () => {
    const sim = createSimulation(queueToWorker({}, {}, 100), { seed: 1 });
    sim.advanceTo(20_000);
    const accepted = sim.result().components.queue!.served;
    sim.setRateMultiplier(0);
    sim.advanceTo(200_000);
    expect(sim.snapshot().components.queue!.queueDepth).toBe(0);
    expect(sim.result().components.worker!.served).toBe(accepted);
  });

  it("turns producers away once the queue holds maxMessages", () => {
    const sim = createSimulation(queueToWorker({ maxMessages: 200 }, {}, 100), { seed: 1 });
    sim.advanceTo(30_000);
    const result = sim.result();
    expect(result.requests.failed).toBeGreaterThan(500);
    expect(result.components.queue!.rejected).toBe(result.requests.failed);
    expect(sim.snapshot().components.queue!.queueDepth).toBeLessThanOrEqual(200);
    expect(sim.snapshot().components.queue!.queueCapacity).toBe(200 + 1000); // backlog + enqueue waiting room
  });

  it("keeps up when workers match the arrival rate", () => {
    const sim = createSimulation(queueToWorker({}, { instances: 4 }, 100), { seed: 2 });
    sim.advanceTo(60_000);
    expect(sim.snapshot().components.queue!.queueDepth).toBeLessThan(20);
    expect(sim.result().components.worker!.served).toBeGreaterThan(5500);
  });

  it("adding worker instances live shrinks the backlog", () => {
    const sim = createSimulation(queueToWorker({}, {}, 100), { seed: 3 });
    sim.advanceTo(20_000);
    const before = sim.snapshot().components.queue!.queueDepth;
    sim.setParams("worker", { instances: 5 }); // 250/s
    sim.advanceTo(40_000);
    expect(sim.snapshot().components.queue!.queueDepth).toBeLessThan(before / 5);
  });

  it("holds messages while nothing consumes them", () => {
    const design: DesignInput = {
      components: [
        { id: "client", kind: "client", params: { rps: 50 } },
        { id: "queue", kind: "queue", params: { serviceTime: exp(1) } },
      ],
      edges: [{ id: "e1", from: "client", to: "queue" }],
    };
    const sim = createSimulation(design, { seed: 1 });
    sim.advanceTo(10_000);
    expect(sim.snapshot().components.queue!.queueDepth).toBeGreaterThan(400);
  });
});

describe("live Database replicas", () => {
  it("measures utilization from the moment a replica exists", () => {
    const sim = createSimulation(clientToDb({}, 50), { seed: 1, requestClasses: mix(1) });
    sim.advanceTo(50_000); // primary only, ~50% busy
    sim.setParams("db", { readReplicas: 1 }); // the idle replica doubles... adds half the capacity
    sim.advanceTo(100_000);
    // Busy ~50 server-seconds over 100 (primary) + 50 (replica) server-seconds = ~0.33.
    const { utilization } = sim.result().components.db!;
    expect(utilization).toBeGreaterThan(0.3);
    expect(utilization).toBeLessThan(0.37);
  });

  it("delivers to a free consumer even when the next one in turn is busy", () => {
    const design: DesignInput = {
      components: [
        { id: "client", kind: "client", params: { rps: 20 } },
        { id: "queue", kind: "queue", params: { serviceTime: exp(1), concurrency: 8 } },
        { id: "slow", kind: "worker", params: { serviceTime: { meanMs: 1_000_000, distribution: "exponential" } } },
        { id: "fast", kind: "worker", params: { serviceTime: exp(5), concurrency: 4 } },
      ],
      edges: [
        { id: "e1", from: "client", to: "queue" },
        { id: "e2", from: "queue", to: "slow" },
        { id: "e3", from: "queue", to: "fast" },
      ],
    };
    const result = simulate(design, { seed: 1, durationMs: 10_000 });
    expect(result.components.fast!.served).toBeGreaterThan(150); // ~200 arrive, the slow one holds one
  });
});
