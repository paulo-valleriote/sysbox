import { describe, expect, it } from "vitest";
import { parseScenario } from "./index";
import { minimalScenario } from "./fixtures";

describe("parseScenario", () => {
  it("accepts a minimal scenario and fills defaults", () => {
    const result = parseScenario(minimalScenario());
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    const api = result.scenario.design.components.find((c) => c.id === "api");
    expect(api?.kind).toBe("service");
    expect(api && "params" in api && api.params).toMatchObject({
      instances: 1,
      concurrency: 1,
      serviceTime: { meanMs: 10, distribution: "lognormal", sigma: 0.5 },
    });
  });

  it("ignores the waiting-room fields of older files, since only a Queue holds requests", () => {
    const input = minimalScenario();
    Object.assign(input.design.components[1].params, { queueCapacity: 500, shedQueueRatio: 0.5 });
    const result = parseScenario(input);
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    const api = result.scenario.design.components.find((c) => c.id === "api");
    expect(api && "params" in api && api.params).not.toHaveProperty("queueCapacity");
    expect(api && "params" in api && api.params).not.toHaveProperty("shedQueueRatio");
  });

  it("gives a Queue the async mode unless told otherwise", () => {
    const input = minimalScenario();
    input.design.components.push({ id: "line", kind: "queue", params: { serviceTime: { meanMs: 1 } } });
    const result = parseScenario(input);
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    const line = result.scenario.design.components.find((c) => c.id === "line");
    expect(line && "params" in line && line.params).toMatchObject({ mode: "async", delivery: "pull" });
  });

  it("asks a max-queue-depth Objective to name a Queue, in the design or the reference design", () => {
    const aimedAt = (component: string, referenceQueue = false) => {
      const input = minimalScenario();
      input.objectives = [{ id: "q", kind: "max-queue-depth", component, max: 10 }];
      if (referenceQueue) {
        input.referenceDesign = {
          components: [...input.design.components, { id: "line", kind: "queue", params: { serviceTime: { meanMs: 1 } } }],
          edges: input.design.edges,
        };
      }
      return parseScenario(input);
    };
    expect(aimedAt("api").ok).toBe(false); // a Service holds no requests
    expect(aimedAt("ghost").ok).toBe(false);
    expect(aimedAt("line", true).ok).toBe(true);
    const bad = aimedAt("api");
    if (!bad.ok) expect(bad.issues).toContainEqual({ path: "objectives.0.component", message: expect.stringContaining("not a Queue") });
  });

  it("reports the path of an invalid field", () => {
    const input = minimalScenario();
    input.design.components[1].kind = "teleporter";
    const result = parseScenario(input);
    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.issues.map((i) => i.path)).toContain("design.components.1.kind");
  });

  it("rejects an edge that points to a missing component", () => {
    const input = minimalScenario();
    input.design.edges[0].to = "ghost";
    const result = parseScenario(input);
    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.issues).toContainEqual({
      path: "design.edges.0.to",
      message: expect.stringContaining("ghost"),
    });
  });

  it("rejects request class shares that do not sum to 1", () => {
    const input = minimalScenario();
    input.requestClasses = [
      { id: "read", share: 0.6 },
      { id: "write", share: 0.6 },
    ];
    const result = parseScenario(input);
    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.issues).toContainEqual({
      path: "requestClasses",
      message: expect.stringContaining("sum to 1"),
    });
  });

  it("rejects duplicate component ids", () => {
    const input = minimalScenario();
    input.design.components[1].id = "client";
    const result = parseScenario(input);
    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.issues).toContainEqual({
      path: "design.components.1.id",
      message: expect.stringContaining("duplicate"),
    });
  });

  it("rejects an edge or objective that names an undeclared request class", () => {
    const input = minimalScenario();
    input.design.edges[0].classes = ["nope"];
    input.objectives[0].class = "nope2";
    const result = parseScenario(input);
    expect(result.ok).toBe(false);
    if (result.ok) return;
    const paths = result.issues.map((i) => i.path);
    expect(paths).toContain("design.edges.0.classes.0");
    expect(paths).toContain("objectives.0.class");
  });

  it.each([
    { kind: "latency-p50", maxMs: 20 },
    { kind: "latency-p95", maxMs: 100 },
    { kind: "latency-p99", maxMs: 200 },
    { kind: "availability", minRatio: 0.999 },
    { kind: "throughput", minRps: 500 },
    { kind: "error-rate", maxRatio: 0.01 },
    { kind: "cost", maxPoints: 40 },
    { kind: "max-queue-depth", component: "line", max: 50 },
    { kind: "recovery-time", faultId: "f1", maxMs: 30_000 },
  ])("accepts the $kind objective", (objective) => {
    const input = minimalScenario();
    input.design.components.push({ id: "line", kind: "queue", params: { serviceTime: { meanMs: 1 } } });
    input.objectives = [{ id: "o", ...objective }];
    input.timeline.events.push({
      atMs: 10_000,
      action: { kind: "inject-fault", fault: { id: "f1", kind: "error-rate", target: "api", ratio: 0.5 } },
    });
    expect(parseScenario(input).ok).toBe(true);
  });

  it("rejects an objective without its threshold", () => {
    const input = minimalScenario();
    input.objectives = [{ id: "o", kind: "availability" }];
    const result = parseScenario(input);
    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.issues.map((i) => i.path)).toContain("objectives.0.minRatio");
  });

  it.each([
    { kind: "kill-instances", target: "api", count: 1 },
    { kind: "slow-down", target: "api", factor: 3 },
    { kind: "error-rate", target: "api", ratio: 0.2 },
    { kind: "network-latency", target: "e1", addedMs: 80, lossRatio: 0.05 },
    { kind: "partition", target: "e1" },
    { kind: "saturate", target: "api", ratio: 0.7 },
  ])("accepts the $kind fault in the timeline", (fault) => {
    const input = minimalScenario();
    input.timeline.events.push({
      atMs: 5_000,
      action: { kind: "inject-fault", fault: { id: "f", ...fault }, durationMs: 10_000 },
    });
    expect(parseScenario(input).ok).toBe(true);
  });

  it("rejects a fault that targets a missing component or edge", () => {
    const input = minimalScenario();
    input.timeline.events.push({
      atMs: 5_000,
      action: { kind: "inject-fault", fault: { id: "f", kind: "partition", target: "ghost" } },
    });
    const result = parseScenario(input);
    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.issues.map((i) => i.path)).toContain("timeline.events.1.action.fault.target");
  });

  it("rejects an edge that points into a client", () => {
    const input = minimalScenario();
    input.design.edges.push({ id: "e2", from: "api", to: "client" });
    const result = parseScenario(input);
    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.issues).toContainEqual({
      path: "design.edges.1.to",
      message: expect.stringContaining("client"),
    });
  });

  it("gives a cache a key capacity and an optional ttl", () => {
    const input = minimalScenario();
    input.design.components.push({
      id: "cache",
      kind: "cache",
      params: { serviceTime: { meanMs: 1 }, maxKeys: 500, ttlMs: 60_000 },
    });
    const result = parseScenario(input);
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    const cache = result.scenario.design.components.find((c) => c.id === "cache");
    expect(cache && "params" in cache && cache.params).toMatchObject({ maxKeys: 500, ttlMs: 60_000 });

    const defaulted = minimalScenario();
    defaulted.design.components.push({ id: "c2", kind: "cache", params: { serviceTime: { meanMs: 1 } } });
    const parsed = parseScenario(defaulted);
    expect(parsed.ok && parsed.scenario.design.components.at(-1)).toMatchObject({
      params: { maxKeys: 1000 },
    });
  });

  it("marks request classes as reads unless they write", () => {
    const input = minimalScenario();
    input.requestClasses = [
      { id: "read", share: 0.8 },
      { id: "save", share: 0.2, write: true },
    ];
    const result = parseScenario(input);
    expect(result.ok && result.scenario.requestClasses.map((c) => c.write)).toEqual([false, true]);
  });

  it("bounds a queue by the messages it can hold", () => {
    const input = minimalScenario();
    input.design.components.push(
      { id: "q1", kind: "queue", params: { serviceTime: { meanMs: 1 } } },
      { id: "q2", kind: "queue", params: { serviceTime: { meanMs: 1 }, maxMessages: 50 } },
    );
    const result = parseScenario(input);
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    const queues = result.scenario.design.components.filter((c) => c.kind === "queue");
    expect(queues.map((q) => "params" in q && "maxMessages" in q.params && q.params.maxMessages)).toEqual([
      100_000,
      50,
    ]);
  });
});
