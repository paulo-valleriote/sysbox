import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import type { DesignInput, RequestClassInput } from "@sysbox/schema";
import { describe, expect, it } from "vitest";
import { createSimulation } from "./index";

/**
 * Pins the exact output of a run per seed, so internal rewrites (recorder, event queue) that must not
 * change behavior are caught. Regenerate on purpose with `UPDATE_GOLDEN=1 npx vitest run golden`.
 */
const dir = join(dirname(fileURLToPath(import.meta.url)), "__golden__");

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

const cachedQueue: DesignInput = {
  components: [
    { id: "client", kind: "client", params: { rps: 800 } },
    { id: "cache", kind: "cache", params: { serviceTime: exp(1), concurrency: 8, maxKeys: 100 } },
    { id: "queue", kind: "queue", params: { serviceTime: exp(1), concurrency: 8, queueCapacity: 200 } },
    { id: "worker", kind: "worker", params: { serviceTime: exp(20), instances: 2, concurrency: 8 } },
  ],
  edges: [
    { id: "e1", from: "client", to: "cache" },
    { id: "e2", from: "cache", to: "queue", timeoutMs: 500 },
    { id: "e3", from: "queue", to: "worker" },
  ],
};

const autoscaled: DesignInput = {
  components: [
    { id: "client", kind: "client", params: { rps: 400 } },
    {
      id: "api",
      kind: "service",
      params: {
        concurrency: 1,
        queueCapacity: 50,
        serviceTime: exp(10),
        autoscale: { minInstances: 1, maxInstances: 10, targetUtilization: 0.6, cooldownMs: 10_000 },
      },
    },
  ],
  edges: [{ id: "e1", from: "client", to: "api" }],
};

const cacheable: RequestClassInput[] = [
  { id: "read", share: 0.8, cacheable: true, keyPopularity: { kind: "uniform", keys: 100 } },
  { id: "write", share: 0.2 },
];

function record(name: string, run: () => unknown) {
  it(`${name} matches its golden output`, () => {
    // JSON round-trip: what is pinned is what a consumer could serialize.
    const actual = JSON.parse(JSON.stringify(run()));
    const file = join(dir, `${name}.json`);
    if (process.env.UPDATE_GOLDEN || !existsSync(file)) {
      mkdirSync(dir, { recursive: true });
      writeFileSync(file, JSON.stringify(actual, null, 1) + "\n");
    }
    expect(actual).toEqual(JSON.parse(readFileSync(file, "utf8")));
  });
}

describe("golden runs", () => {
  record("two-tier-12k", () => {
    const sim = createSimulation(twoTier(12_000), { seed: 1, traceEvery: 1000 });
    sim.advanceTo(10_000);
    return { weight: sim.weight, snapshot: sim.snapshot(), trace: sim.drainTrace(), result: sim.result() };
  });

  record("cache-and-queue", () => {
    const sim = createSimulation(cachedQueue, { seed: 7, requestClasses: cacheable });
    sim.advanceTo(30_000);
    return { snapshot: sim.snapshot(), result: sim.result() };
  });

  record("autoscale-and-faults", () => {
    const sim = createSimulation(autoscaled, { seed: 3 });
    const checkpoints: unknown[] = [];
    sim.advanceTo(20_000);
    checkpoints.push(sim.snapshot());
    sim.injectFault({ id: "f1", target: "api", kind: "error-rate", ratio: 0.3 });
    sim.setRateMultiplier(1.5);
    sim.advanceTo(40_000);
    checkpoints.push(sim.snapshot());
    sim.clearFault("f1");
    sim.advanceTo(60_000);
    checkpoints.push(sim.snapshot());
    return { checkpoints, result: sim.result() };
  });

  record("weighted-60k", () => {
    const sim = createSimulation(twoTier(60_000), { seed: 2 });
    sim.advanceTo(5000);
    return { weight: sim.weight, snapshot: sim.snapshot(), result: sim.result() };
  });
});
