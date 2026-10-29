import { createEditor } from "./editor";
import { describe, expect, it } from "vitest";
import { BUNDLED_SCENARIOS } from "../scenarios";
import { componentTiming, evaluateDesign, formatDuration, formatObjectiveActual, formatObjectiveLimit, formatObjectiveValue, objectiveDirection, liveStatus, objectiveLimit, whereTheTimeWent } from "./evaluation";
import { evaluateAsync, type EvaluationWorker } from "./evaluation-client";
import { designSchema, MAX_TOTAL_RPS } from "@sysbox/schema";

const scenario = BUNDLED_SCENARIOS[0]!;

describe("evaluateDesign", () => {
  it("fails the starting Design and passes the reference Design, like the engine does", () => {
    const start = evaluateDesign(scenario, scenario.design);
    expect(start.status === "done" && start.passed).toBe(false);
    const reference = evaluateDesign(scenario, designSchema.parse(scenario.referenceDesign));
    expect(reference.status === "done" && reference.passed).toBe(true);
    if (reference.status === "done") expect(reference.objectives).toHaveLength(scenario.objectives.length);
  });

  it("explains a failed latency Objective by Component", () => {
    const slow = BUNDLED_SCENARIOS.find((s) => s.id === "upload-pipeline")!; // its starting Design misses the views-fast latency Objective
    const start = evaluateDesign(slow, slow.design);
    if (start.status !== "done") throw new Error("expected a report");
    const failed = start.objectives.filter((o) => !o.passed && o.kind.startsWith("latency"));
    expect(failed.length).toBeGreaterThan(0);
    for (const o of failed) expect(start.latencyBreakdowns[o.id]).toBeDefined();
  });

  it("reports a Design the Timeline cannot run as failed instead of throwing", () => {
    const design = createEditor().design;
    const report = evaluateDesign(scenario, { ...design, components: [] });
    expect(report.status === "done" || report.status === "failed").toBe(true);
  });
});

describe("evaluateDesign failures", () => {
  it("says why, with a code the UI can word, when the Timeline raises the rate over the ceiling", () => {
    const design = designSchema.parse(scenario.design);
    const client = design.components.find((c) => c.kind === "client")!;
    const twoClients = { ...design, components: [...design.components, { ...client, id: "client-2" }] };
    const pushed = { ...scenario, timeline: { ...scenario.timeline, events: [{ atMs: 1, action: { kind: "set-rate" as const, rps: MAX_TOTAL_RPS } }] } };
    const report = evaluateDesign(pushed, twoClients);
    expect(report).toMatchObject({ status: "failed", failure: { code: "rate-ceiling", params: { max: MAX_TOTAL_RPS } } });
  });
});

describe("Objective formatting", () => {
  it("reads the bound in the Objective's own unit and direction", () => {
    expect(formatObjectiveLimit({ kind: "latency-p99", limit: 100 })).toBe("≤ 100 ms");
    expect(formatObjectiveLimit({ kind: "availability", limit: 0.99 })).toBe("≥ 99%");
    expect(formatObjectiveLimit({ kind: "throughput", limit: 500 })).toBe("≥ 500 req/s");
    expect(formatObjectiveLimit({ kind: "cost", limit: 40 })).toBe("≤ 40 pts");
    expect(objectiveDirection("error-rate")).toBe("at-most");
  });

  it("reads long durations in seconds and short ones in milliseconds", () => {
    expect(formatObjectiveActual({ kind: "latency-p99", actual: 35129 })).toBe("35.1 s");
    expect(formatObjectiveActual({ kind: "latency-p99", actual: 9800 })).toBe("9800 ms");
    expect(formatDuration(3.44)).toBe("3.4 ms");
    expect(formatDuration(30000)).toBe("30 s");
  });

  it("shows a dash when nothing could be measured", () => {
    expect(formatObjectiveActual({ kind: "latency-p50", actual: null })).toBe("-");
    expect(formatObjectiveActual({ kind: "error-rate", actual: 0.0123 })).toBe("1.23%");
  });
});

describe("objectiveLimit", () => {
  it("reads the bound of each kind of Objective", () => {
    expect(objectiveLimit({ id: "a", kind: "latency-p99", maxMs: 150 })).toBe(150);
    expect(objectiveLimit({ id: "a", kind: "availability", minRatio: 0.99 })).toBe(0.99);
    expect(objectiveLimit({ id: "a", kind: "throughput", minRps: 500 })).toBe(500);
    expect(objectiveLimit({ id: "a", kind: "error-rate", maxRatio: 0.01 })).toBe(0.01);
    expect(objectiveLimit({ id: "a", kind: "cost", maxPoints: 40 })).toBe(40);
    expect(objectiveLimit({ id: "a", kind: "max-queue-depth", component: "q", max: 10 })).toBe(10);
    expect(objectiveLimit({ id: "a", kind: "recovery-time", faultId: "f", maxMs: 20000 })).toBe(20000);
    expect(formatObjectiveValue("latency-p99", objectiveLimit({ id: "a", kind: "latency-p99", maxMs: 150 }))).toBe("150 ms");
  });
});

describe("liveStatus", () => {
  const result = (kind: "latency-p99" | "throughput" | "recovery-time", passed: boolean, actual: number | null) => ({ id: "o", kind, passed, actual, limit: 1 });

  it("says whether the Objective is within its bound so far", () => {
    expect(liveStatus(result("latency-p99", true, 100), false)).toBe("within");
    expect(liveStatus(result("latency-p99", false, 400), false)).toBe("over");
  });

  it("does not judge what can only be known at the end: throughput, and recovery before the Fault is over", () => {
    expect(liveStatus(result("throughput", false, 10), false)).toBe("pending");
    expect(liveStatus(result("recovery-time", false, null), false)).toBe("pending");
    expect(liveStatus(result("recovery-time", true, 4000), false)).toBe("within");
  });

  it("gives the verdict once the run is over", () => {
    expect(liveStatus(result("throughput", false, 10), true)).toBe("over");
    expect(liveStatus(result("recovery-time", false, null), true)).toBe("over");
    expect(liveStatus(result("throughput", true, 500), true)).toBe("within");
  });
});

describe("whereTheTimeWent", () => {
  const breakdown = (components: { id: string; waitMs: number; serviceMs: number }[], otherMs = 0) => ({
    requests: 10,
    meanMs: components.reduce((sum, c) => sum + c.waitMs + c.serviceMs, otherMs),
    components,
    otherMs,
  });

  it("names the Component and the kind of time that weighs most", () => {
    expect(whereTheTimeWent(breakdown([{ id: "db", waitMs: 250, serviceMs: 30 }, { id: "api", waitMs: 1, serviceMs: 5 }]))).toEqual({ component: "db", kind: "queue" });
    expect(whereTheTimeWent(breakdown([{ id: "db", waitMs: 5, serviceMs: 200 }]))).toEqual({ component: "db", kind: "service" });
    expect(whereTheTimeWent(breakdown([{ id: "db", waitMs: 5, serviceMs: 20 }], 300))).toEqual({ kind: "other" });
  });

  it("says nothing when no request was slow", () => {
    expect(whereTheTimeWent({ requests: 0, meanMs: 0, components: [], otherMs: 0 })).toBeNull();
  });
});

describe("evaluateAsync", () => {
  function fakeWorker(behavior: "answer" | "crash" | "silent") {
    const worker = {
      terminated: false,
      onmessage: null as EvaluationWorker["onmessage"],
      onerror: null as EvaluationWorker["onerror"],
      postMessage(request: { id: number }) {
        if (behavior === "answer") queueMicrotask(() => worker.onmessage?.({ data: { id: request.id, report: { status: "failed", message: "x" } } }));
        if (behavior === "crash") queueMicrotask(() => worker.onerror?.({ message: "boom" }));
      },
      terminate() {
        worker.terminated = true;
      },
    };
    return worker;
  }

  it("returns the worker's report and shuts it down", async () => {
    const worker = fakeWorker("answer");
    await expect(evaluateAsync(scenario, scenario.design, () => worker)).resolves.toEqual({ status: "failed", message: "x" });
    expect(worker.terminated).toBe(true);
  });

  it("reports a crashed or silent worker as failed", async () => {
    await expect(evaluateAsync(scenario, scenario.design, () => fakeWorker("crash"))).resolves.toMatchObject({ status: "failed", message: expect.stringContaining("boom") });
    const silent = fakeWorker("silent");
    await expect(evaluateAsync(scenario, scenario.design, () => silent, 10)).resolves.toMatchObject({ status: "failed" });
    expect(silent.terminated).toBe(true);
  });
});

describe("componentTiming", () => {
  const breakdown = (requests: number, rows: { id: string; waitMs: number; serviceMs: number }[]) => ({ requests, meanMs: 100, components: rows, otherMs: 0 });

  it("takes the worst time the slow requests spent in the Component, across Objectives", () => {
    const timing = componentTiming(
      { a: breakdown(10, [{ id: "api", waitMs: 100, serviceMs: 20 }]), b: breakdown(10, [{ id: "api", waitMs: 5790, serviceMs: 20 }]) },
      "api",
    );
    expect(timing).toEqual({ waitMs: 5790, serviceMs: 20 });
  });

  it("knows nothing about a Component the breakdowns do not name, or breakdowns without requests", () => {
    expect(componentTiming({ a: breakdown(10, [{ id: "api", waitMs: 1, serviceMs: 1 }]) }, "db")).toBeNull();
    expect(componentTiming({ a: breakdown(0, [{ id: "api", waitMs: 1, serviceMs: 1 }]) }, "api")).toBeNull();
    expect(componentTiming({}, "api")).toBeNull();
  });
});
