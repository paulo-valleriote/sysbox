import { parseScenario, type Scenario } from "@sysbox/schema";
import { describe, expect, it } from "vitest";
import { evaluate, TimelineRun, timelineRates } from "./index";

const exp = (meanMs: number) => ({ meanMs, distribution: "exponential" as const });

function scenario(): Scenario {
  const parsed = parseScenario({
    id: "s",
    title: "S",
    description: "",
    requestClasses: [{ id: "read", share: 1 }],
    availableComponents: ["service"],
    design: {
      components: [
        { id: "client", kind: "client", params: { rps: 40 } },
        { id: "api", kind: "service", params: { instances: 2, concurrency: 4, serviceTime: exp(10) } },
      ],
      edges: [{ id: "e1", from: "client", to: "api" }],
    },
    timeline: {
      durationMs: 30_000,
      events: [
        { atMs: 10_000, action: { kind: "set-rate", rps: 120 } },
        { atMs: 15_000, action: { kind: "inject-fault", durationMs: 5_000, fault: { id: "down", target: "api", kind: "kill-instances", count: 1 } } },
      ],
    },
    objectives: [
      { id: "fast", kind: "latency-p99", maxMs: 200, class: "read" },
      { id: "up", kind: "availability", minRatio: 0.9 },
      { id: "recovers", kind: "recovery-time", faultId: "down", maxMs: 10_000 },
      { id: "budget", kind: "cost", maxPoints: 100 },
    ],
  });
  if (!parsed.ok) throw new Error(JSON.stringify(parsed.issues));
  return parsed.scenario;
}

describe("TimelineRun", () => {
  it("ends where evaluate() does, however it is sliced", () => {
    const s = scenario();
    const run = new TimelineRun(s, s.design, 1);
    for (let t = 50; t < 30_000; t += 50) run.advanceTo(t);
    run.advanceTo(30_000);
    const evaluation = evaluate(s);
    expect(run.finished).toBe(true);
    expect(run.objectives()).toEqual(evaluation.objectives);
    expect(run.result()).toEqual(evaluation.result);
  });

  it("applies the Timeline as time passes and reads the Objectives so far", () => {
    const s = scenario();
    const run = new TimelineRun(s, s.design, 1);
    run.advanceTo(5_000);
    expect(run.finished).toBe(false);
    expect(run.now).toBe(5_000);
    const early = run.objectives();
    expect(early.map((o) => o.id)).toEqual(["fast", "up", "recovers", "budget"]);
    expect(early.find((o) => o.id === "recovers")!.actual).toBeNull(); // no Fault yet
    const generatedEarly = run.result().requests.generated;
    run.advanceTo(12_000); // the rate tripled at 10 s
    // 5 s at 40 rps then 2 s at 120 rps: more than the 7 s at 40 rps it would be without the change
    expect(run.result().requests.generated - generatedEarly).toBeGreaterThan(7 * 40 + 100);
  });

  it("does not run past the end of the Timeline", () => {
    const s = scenario();
    const run = new TimelineRun(s, s.design, 1);
    run.advanceTo(99_000);
    expect(run.now).toBe(30_000);
    expect(run.finished).toBe(true);
  });

  it("knows how long the Timeline lasts", () => {
    expect(new TimelineRun(scenario(), scenario().design, 1).durationMs).toBe(30_000);
  });
});

describe("timelineRates", () => {
  it("gives the total at the start and after each set-rate event, in time order", () => {
    const base = scenario();
    const events = [
      { atMs: 20_000, action: { kind: "set-rate" as const, rps: 50 } },
      { atMs: 10_000, action: { kind: "set-rate" as const, rps: 120, client: "client" } },
      { atMs: 99_000, action: { kind: "set-rate" as const, rps: 900 } },
    ];
    expect(timelineRates(base.design, { durationMs: 30_000, events })).toEqual({
      initialRps: 40,
      steps: [
        { atMs: 10_000, rps: 120 },
        { atMs: 20_000, rps: 50 },
      ],
    });
  });
});
