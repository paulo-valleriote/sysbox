import { parseScenario, type Scenario } from "@sysbox/schema";
import { describe, expect, it } from "vitest";
import { designCost, evaluate } from "./index";

const exp = (meanMs: number) => ({ meanMs, distribution: "exponential" as const });

function scenario(overrides: Record<string, unknown> = {}): Scenario {
  const parsed = parseScenario({
    id: "s",
    title: "S",
    description: "",
    requestClasses: [
      { id: "read", share: 0.8 },
      { id: "write", share: 0.2, write: true },
    ],
    availableComponents: ["service"],
    design: {
      components: [
        { id: "client", kind: "client", params: { rps: 50 } },
        { id: "api", kind: "service", params: { serviceTime: exp(10), concurrency: 4 } },
      ],
      edges: [{ id: "e1", from: "client", to: "api" }],
    },
    timeline: { durationMs: 60_000, events: [] },
    objectives: [{ id: "fast", kind: "latency-p99", maxMs: 500 }],
    ...overrides,
  });
  if (!parsed.ok) throw new Error(JSON.stringify(parsed.issues));
  return parsed.scenario;
}

const byId = (e: ReturnType<typeof evaluate>, id: string) => e.objectives.find((o) => o.id === id)!;

describe("evaluate", () => {
  it("is deterministic for a seed", () => {
    expect(evaluate(scenario(), { seed: 4 })).toEqual(evaluate(scenario(), { seed: 4 }));
  });

  it("runs the Timeline: rate changes and Faults that are lifted after their duration", () => {
    const s = scenario({
      timeline: {
        durationMs: 60_000,
        events: [
          { atMs: 20_000, action: { kind: "set-rate", rps: 0 } },
          { atMs: 40_000, action: { kind: "set-rate", rps: 100 } },
        ],
      },
    });
    const generated = evaluate(s).result.requests.generated;
    // 20 s at 50 rps, 20 s at none, 20 s at 100 rps
    expect(generated).toBeGreaterThan(2800);
    expect(generated).toBeLessThan(3200);

    const withFault = scenario({
      timeline: {
        durationMs: 60_000,
        events: [{ atMs: 10_000, action: { kind: "inject-fault", durationMs: 10_000, fault: { id: "f", target: "e1", kind: "partition" } } }],
      },
      requestClasses: [{ id: "read", share: 1 }],
    });
    const { result } = evaluate(withFault);
    // ~10 s of 50 rps dropped on the floor and never answered
    expect(result.requests.inFlight).toBeGreaterThan(400);
    expect(result.requests.completed).toBeGreaterThan(2000);
  });

  it("evaluates the given Design instead of the starting one, ignoring Faults aimed at parts it lacks", () => {
    const s = scenario({
      timeline: {
        durationMs: 30_000,
        events: [{ atMs: 5000, action: { kind: "inject-fault", fault: { id: "f", target: "api", kind: "error-rate", ratio: 1 } } }],
      },
    });
    const design = {
      components: [
        { id: "client", kind: "client" as const, params: { rps: 50 } },
        { id: "web", kind: "service" as const, params: { serviceTime: exp(10), concurrency: 20 } },
      ],
      edges: [{ id: "e1", from: "client", to: "web" }],
    };
    expect(evaluate(s, { design }).result.requests.failed).toBe(0);
  });

  describe("Objectives", () => {
    it("checks latency percentiles, availability, throughput and error rate against what happened", () => {
      const e = evaluate(
        scenario({
          objectives: [
            { id: "p50", kind: "latency-p50", maxMs: 1 },
            { id: "p95", kind: "latency-p95", maxMs: 1000 },
            { id: "p99", kind: "latency-p99", maxMs: 1000 },
            { id: "up", kind: "availability", minRatio: 0.99 },
            { id: "tp", kind: "throughput", minRps: 45 },
            { id: "tp-high", kind: "throughput", minRps: 55 },
            { id: "err", kind: "error-rate", maxRatio: 0.01 },
          ],
        }),
      );
      const passed = Object.fromEntries(e.objectives.map((o) => [o.id, o.passed]));
      expect(passed).toEqual({ p50: false, p95: true, p99: true, up: true, tp: true, "tp-high": false, err: true });
      expect(byId(e, "p50").actual).toBeGreaterThan(1);
      expect(byId(e, "up").actual).toBeGreaterThan(0.99);
      expect(byId(e, "tp").actual).toBeGreaterThan(45);
      expect(e.passed).toBe(false);
    });

    it("passes overall when every Objective passes", () => {
      expect(evaluate(scenario()).passed).toBe(true);
    });

    it("restricts a check to one Request class", () => {
      const s = scenario({
        requestClasses: [
          { id: "read", share: 0.5 },
          { id: "slow", share: 0.5 },
        ],
        design: {
          components: [
            { id: "client", kind: "client", params: { rps: 20 } },
            { id: "fast", kind: "service", params: { serviceTime: exp(1) } },
            { id: "slow", kind: "service", params: { serviceTime: { meanMs: 400, distribution: "exponential" }, concurrency: 50 } },
          ],
          edges: [
            { id: "e1", from: "client", to: "fast", classes: ["read"] },
            { id: "e2", from: "client", to: "slow", classes: ["slow"] },
          ],
        },
        objectives: [
          { id: "read-fast", kind: "latency-p95", maxMs: 50, class: "read" },
          { id: "slow-fast", kind: "latency-p95", maxMs: 50, class: "slow" },
        ],
      });
      const e = evaluate(s);
      expect(byId(e, "read-fast").passed).toBe(true);
      expect(byId(e, "slow-fast").passed).toBe(false);
    });

    it("checks cost and the deepest backlog of a Queue", () => {
      const withQueue = scenario({
        availableComponents: ["service", "queue"],
        design: {
          components: [
            { id: "client", kind: "client", params: { rps: 50 } },
            { id: "api", kind: "service", params: { serviceTime: exp(10), concurrency: 4 } },
            { id: "jobs", kind: "queue", params: { serviceTime: exp(1) } }, // nothing consumes it, so it only grows
          ],
          edges: [
            { id: "e1", from: "client", to: "api" },
            { id: "e2", from: "api", to: "jobs" },
          ],
        },
        objectives: [
          { id: "cheap", kind: "cost", maxPoints: 1 },
          { id: "afford", kind: "cost", maxPoints: 100 },
          { id: "shallow", kind: "max-queue-depth", component: "jobs", max: 0 },
          { id: "deep-ok", kind: "max-queue-depth", component: "jobs", max: 100_000 },
        ],
      });
      const e = evaluate(withQueue);
      expect(e.cost).toBe(designCost(withQueue.design));
      expect(e.objectives.map((o) => o.passed)).toEqual([false, true, false, true]);
    });

    it("measures recovery time from the moment a Fault is lifted", () => {
      const events = [
        { atMs: 20_000, action: { kind: "inject-fault", durationMs: 10_000, fault: { id: "broken", target: "api", kind: "error-rate", ratio: 1 } } },
      ];
      const e = evaluate(
        scenario({
          timeline: { durationMs: 90_000, events },
          objectives: [
            { id: "quick", kind: "recovery-time", faultId: "broken", maxMs: 20_000 },
            { id: "instant", kind: "recovery-time", faultId: "broken", maxMs: 1000 },
            { id: "missing", kind: "recovery-time", faultId: "nope", maxMs: 20_000 },
          ],
        }),
      );
      expect(byId(e, "quick").passed).toBe(true);
      expect(byId(e, "quick").actual).toBeGreaterThan(1000); // the 5 s window still holds failures
      expect(byId(e, "instant").passed).toBe(false);
      expect(byId(e, "missing")).toMatchObject({ passed: false, actual: null });
    });

    it("fails recovery when the system never comes back", () => {
      const e = evaluate(
        scenario({
          timeline: {
            durationMs: 60_000,
            events: [
              { atMs: 10_000, action: { kind: "inject-fault", durationMs: 5_000, fault: { id: "kill", target: "api", kind: "kill-instances", count: 1 } } },
              { atMs: 15_000, action: { kind: "set-rate", rps: 5000 } },
            ],
          },
          objectives: [{ id: "back", kind: "recovery-time", faultId: "kill", maxMs: 30_000 }],
        }),
      );
      expect(byId(e, "back")).toMatchObject({ passed: false, actual: null });
    });
  });

  describe("Diagnosis", () => {
    const overloaded = scenario({ timeline: { durationMs: 60_000, events: [{ atMs: 0, action: { kind: "set-rate", rps: 1000 } }] } });

    it("names the bottleneck and offers generic levers", () => {
      const { diagnosis } = evaluate(overloaded);
      expect(diagnosis.bottleneck).toMatchObject({ component: "api", problem: "rejecting" });
      expect(diagnosis.bottleneck!.rejectedRatio).toBeGreaterThan(0.5);
      expect(diagnosis.levers).toContain("add-capacity");
    });

    it("suggests a smaller Queue when the requests spend most of their latency waiting in it", () => {
      const waiting = scenario({
        availableComponents: ["service", "queue"],
        design: {
          components: [
            { id: "client", kind: "client", params: { rps: 1000 } },
            { id: "line", kind: "queue", params: { mode: "sync", serviceTime: exp(0.1), concurrency: 200, maxMessages: 100_000 } },
            { id: "api", kind: "service", params: { serviceTime: exp(10), concurrency: 4 } },
          ],
          edges: [
            { id: "e0", from: "client", to: "line" },
            { id: "e1", from: "line", to: "api" },
          ],
        },
      });
      const { diagnosis, latencyBreakdowns } = evaluate(waiting);
      expect(latencyBreakdowns["fast"]!.components[0]).toMatchObject({ id: "line" });
      expect(diagnosis.bottleneck).toMatchObject({ component: "api" });
      expect(diagnosis.levers).toContain("shrink-message-queue");
    });

    it("finds none when the Design is healthy", () => {
      expect(evaluate(scenario()).diagnosis.bottleneck).toBeNull();
    });
  });
});

describe("designCost", () => {
  const design = (params: Record<string, unknown>, kind = "service") =>
    parseScenario({
      id: "s", title: "S", description: "", requestClasses: [{ id: "r", share: 1 }], availableComponents: ["service"],
      design: { components: [{ id: "c", kind, params: { serviceTime: exp(1), ...params } }] },
      timeline: { durationMs: 1 }, objectives: [{ id: "o", kind: "cost", maxPoints: 1 }],
    });
  const cost = (params: Record<string, unknown>, kind?: string) => {
    const parsed = design(params, kind);
    if (!parsed.ok) throw new Error(JSON.stringify(parsed.issues));
    return designCost(parsed.scenario.design);
  };

  it("grows with instances, and with read replicas for a database", () => {
    expect(cost({ instances: 2, concurrency: 4 })).toBe(2 * cost({ instances: 1, concurrency: 4 }));
    expect(cost({ readReplicas: 2 }, "database")).toBe(3 * cost({}, "database"));
  });

  it("counts an autoscaled Component at its maximum size", () => {
    expect(cost({ concurrency: 4, autoscale: { maxInstances: 5 } })).toBe(5 * cost({ concurrency: 4 }));
  });

  it("is free for Clients", () => {
    expect(designCost({ components: [{ id: "c", kind: "client", params: { rps: 1 } }], edges: [] })).toBe(0);
  });
});

describe("evaluate at scale", () => {
  it("plans for the Timeline's peak rate and finishes a 1M rps ramp quickly", () => {
    const scenario = parseScenario({
      id: "huge",
      title: "Huge",
      description: "A million requests per second.",
      requestClasses: [{ id: "read", share: 1 }],
      availableComponents: ["service"],
      design: {
        components: [
          { id: "client", kind: "client", params: { rps: 1000 } },
          { id: "api", kind: "service", params: { instances: 20_000, concurrency: 10, serviceTime: { meanMs: 5 } } },
        ],
        edges: [{ id: "e1", from: "client", to: "api" }],
      },
      timeline: { durationMs: 20_000, events: [{ atMs: 5000, action: { kind: "set-rate", rps: 1_000_000 } }] },
      objectives: [{ id: "up", kind: "availability", minRatio: 0.99 }],
    });
    if (!scenario.ok) throw new Error(JSON.stringify(scenario.issues));
    const started = Date.now();
    const evaluation = evaluate(scenario.scenario);
    expect(Date.now() - started).toBeLessThan(10_000);
    expect(evaluation.result.requests.generated).toBeGreaterThan(14_000_000);
    expect(evaluation.passed).toBe(true);
  });
});
