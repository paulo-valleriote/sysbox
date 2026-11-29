import { designSchema, type DesignInput, type Design, type Scenario } from "@sysbox/schema";
import { designCost } from "./cost";
import { diagnose, type Diagnosis } from "./diagnosis";
import { TimelineRun, type ObjectiveResult } from "./timeline-run";
import type { LatencyBreakdown, LatencyProfile, SimulationResult } from "./simulate";

export interface Evaluation {
  passed: boolean;
  objectives: ObjectiveResult[];
  cost: number;
  result: SimulationResult;
  diagnosis: Diagnosis;
  /**
   * For each latency Objective that failed, where the time of the requests slower than its limit
   * went (by Objective id). Found by a second, identical run that watches the first.
   */
  latencyBreakdowns: Record<string, LatencyBreakdown>;
}

export interface EvaluateOptions {
  /** Defaults to 1: an Evaluation is deterministic. */
  seed?: number;
  /** The Design to evaluate; defaults to the Scenario's starting Design. */
  design?: DesignInput;
}

/** Runs a Scenario's Timeline against a Design and checks each Objective. */
export function evaluate(scenario: Scenario, options: EvaluateOptions = {}): Evaluation {
  const design = designSchema.parse(options.design ?? scenario.design);
  const seed = options.seed ?? 1;
  const run = new TimelineRun(scenario, design, seed);
  run.advanceTo(scenario.timeline.durationMs);
  const result = run.result();
  const objectives = run.objectives();
  const kinds = Object.fromEntries(design.components.map((c) => [c.id, c.kind]));
  const latencyBreakdowns = explainLatency(scenario, design, seed, objectives);
  return {
    passed: objectives.every((o) => o.passed),
    objectives,
    cost: designCost(design),
    result,
    diagnosis: diagnose(result.components, kinds, Object.values(latencyBreakdowns)),
    latencyBreakdowns,
  };
}

/** Reruns the Timeline, watching the requests slower than each failed latency Objective's limit. */
function explainLatency(scenario: Scenario, design: Design, seed: number, results: ObjectiveResult[]): Record<string, LatencyBreakdown> {
  const failed = scenario.objectives.flatMap((o): { id: string; profile: LatencyProfile }[] => {
    const failedHere = results.some((r) => r.id === o.id && !r.passed);
    return failedHere && (o.kind === "latency-p50" || o.kind === "latency-p95" || o.kind === "latency-p99")
      ? [{ id: o.id, profile: { classId: o.class, aboveMs: o.maxMs } }]
      : [];
  });
  if (failed.length === 0) return {};
  const run = new TimelineRun(scenario, design, seed, failed.map((f) => f.profile));
  run.advanceTo(scenario.timeline.durationMs);
  const { breakdowns } = run.result();
  return Object.fromEntries(failed.map((f, i) => [f.id, breakdowns![i]!]));
}
