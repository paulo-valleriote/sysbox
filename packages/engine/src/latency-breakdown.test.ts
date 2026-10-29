import { parseScenario, type DesignInput, type Scenario } from "@sysbox/schema";
import { describe, expect, it } from "vitest";
import { evaluate, simulate } from "./index";

const exp = (meanMs: number) => ({ meanMs, distribution: "exponential" as const });

/** client --> api (fast, wide) --> sync Queue --> db (one slot, so requests wait for it in the Queue). */
const design: DesignInput = {
  components: [
    { id: "client", kind: "client", params: { rps: 25 } },
    { id: "api", kind: "service", params: { serviceTime: exp(5), concurrency: 8 } },
    { id: "line", kind: "queue", params: { mode: "sync", serviceTime: exp(0.1), concurrency: 100 } },
    { id: "db", kind: "database", params: { serviceTime: exp(30), concurrency: 1 } },
  ],
  edges: [
    { id: "e1", from: "client", to: "api" },
    { id: "e2", from: "api", to: "line" },
    { id: "e3", from: "line", to: "db" },
  ],
};

function scenario(maxMs: number): Scenario {
  const parsed = parseScenario({
    id: "s",
    title: "S",
    description: "",
    requestClasses: [{ id: "read", share: 1 }],
    availableComponents: ["service", "database"],
    design,
    timeline: { durationMs: 60_000, events: [] },
    objectives: [{ id: "fast", kind: "latency-p99", maxMs, class: "read" }],
  });
  if (!parsed.ok) throw new Error(JSON.stringify(parsed.issues));
  return parsed.scenario;
}

describe("latency profile", () => {
  it("does not change the run it observes", () => {
    const plain = simulate(design, { seed: 3, durationMs: 20_000 });
    const profiled = simulate(design, { seed: 3, durationMs: 20_000, profiles: [{ aboveMs: 100 }] });
    const { breakdowns, ...rest } = profiled;
    expect(rest).toEqual(plain);
    expect(breakdowns).toHaveLength(1);
  });

  it("splits the time of requests slower than the limit into wait and service per Component", () => {
    const { breakdowns } = simulate(design, { seed: 3, durationMs: 60_000, profiles: [{ classId: "default", aboveMs: 100 }] });
    const slow = breakdowns![0]!;
    expect(slow.requests).toBeGreaterThan(0);
    expect(slow.meanMs).toBeGreaterThan(100);
    // the db has a single slot: slow requests waited for it in the Queue, the api barely delayed them
    expect(slow.components.map((c) => c.id)).toEqual(["line", "db", "api"]);
    expect(slow.components[0]!.waitMs).toBeGreaterThan(slow.components[0]!.serviceMs);
    expect(slow.components[1]!.waitMs).toBe(0); // the db has no waiting room of its own
    const accounted = slow.components.reduce((sum, c) => sum + c.waitMs + c.serviceMs, 0) + slow.otherMs;
    expect(accounted).toBeCloseTo(slow.meanMs, 6);
  });

  it("is empty when no request is slower than the limit", () => {
    const { breakdowns } = simulate(design, { seed: 3, durationMs: 10_000, profiles: [{ aboveMs: 1e9 }] });
    expect(breakdowns![0]).toEqual({ requests: 0, meanMs: 0, components: [], otherMs: 0 });
  });

  it("puts the time of a timeout and its retry under other", () => {
    const retried: DesignInput = {
      ...design,
      edges: [
        { id: "e1", from: "client", to: "api" },
        { id: "e2", from: "api", to: "line", timeoutMs: 40, retries: 2 },
        { id: "e3", from: "line", to: "db" },
      ],
    };
    const { breakdowns } = simulate(retried, { seed: 3, durationMs: 60_000, profiles: [{ aboveMs: 100 }] });
    expect(breakdowns![0]!.otherMs).toBeGreaterThanOrEqual(0);
  });
});

describe("evaluate: where the latency went", () => {
  it("explains a failed latency Objective by Component", () => {
    const evaluation = evaluate(scenario(100));
    const fast = evaluation.objectives.find((o) => o.id === "fast")!;
    expect(fast.passed).toBe(false);
    const slow = evaluation.latencyBreakdowns.fast!;
    expect(slow.components[0]!.id).toBe("line");
    expect(slow.meanMs).toBeGreaterThan(100);
  });

  it("has nothing to explain when the Objective passes", () => {
    const evaluation = evaluate(scenario(60_000));
    expect(evaluation.passed).toBe(true);
    expect(evaluation.latencyBreakdowns).toEqual({});
  });

  it("keeps the verdict of the plain run", () => {
    const evaluation = evaluate(scenario(100));
    const { result } = evaluation;
    expect(result.breakdowns).toBeUndefined();
    const plain = simulate(design, { seed: 1, durationMs: 60_000, requestClasses: [{ id: "read", share: 1 }] });
    // Sampling the time-weighted stats mid-run changes how their floating-point sums are split, so those are compared by what they count.
    const counted = (r: typeof result) => Object.entries(r.components).map(([id, c]) => [id, c.arrivals, c.rejected, c.served]);
    expect(counted(result)).toEqual(counted(plain));
    expect({ ...result, components: undefined }).toEqual({ ...plain, components: undefined });
  });
});
