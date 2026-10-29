import { evaluate, SimulationError, type Evaluation, type SimulationErrorCode, type LatencyBreakdown, type ObjectiveResult } from "@sysbox/engine";
import type { Design, Objective, Scenario } from "@sysbox/schema";

/** What the Scenario screen needs from an Evaluation; the full simulation result stays in the worker. */
export type EvaluationReport =
  | {
      status: "done";
      passed: boolean;
      objectives: ObjectiveResult[];
      cost: number;
      diagnosis: Evaluation["diagnosis"];
      /** By Objective id, for the latency Objectives that failed. */
      latencyBreakdowns: Evaluation["latencyBreakdowns"];
    }
  /** The Timeline could not run (e.g. the Clients together ask for more than the ceiling). */
  | { status: "failed"; message: string; failure?: Failure };

/** Why a run failed, when the UI can word it; otherwise only `message` (English) is left. */
export interface Failure {
  code: SimulationErrorCode | "timeout" | "crashed";
  params: Record<string, string | number>;
}

/** Runs the Scenario's Timeline against the learner's Design. */
export function evaluateDesign(scenario: Scenario, design: Design): EvaluationReport {
  try {
    const { passed, objectives, cost, diagnosis, latencyBreakdowns } = evaluate(scenario, { design });
    return { status: "done", passed, objectives, cost, diagnosis, latencyBreakdowns };
  } catch (error) {
    if (error instanceof SimulationError) return { status: "failed", message: error.message, failure: { code: error.code, params: error.params } };
    return { status: "failed", message: error instanceof Error ? error.message : "the evaluation crashed" };
  }
}

/** How an Objective's measured value compares with its bound. */
export function objectiveDirection(kind: Objective["kind"]): "at-most" | "at-least" {
  return kind === "availability" || kind === "throughput" ? "at-least" : "at-most";
}

const percent = (ratio: number) => `${+(ratio * 100).toFixed(2)}%`;

/** 12 ms, 3.4 ms, 35.1 s: a fraction only where it matters, seconds once milliseconds stop being readable. */
export function formatDuration(ms: number): string {
  if (ms >= 10_000) return `${+(ms / 1000).toFixed(1)} s`;
  return `${ms >= 10 ? Math.round(ms) : +ms.toFixed(1)} ms`;
}

/** A bound or measurement of an Objective in its own unit (ms, %, req/s, points, requests). */
export function formatObjectiveValue(kind: Objective["kind"], value: number): string {
  switch (kind) {
    case "latency-p50":
    case "latency-p95":
    case "latency-p99":
    case "recovery-time":
      return formatDuration(value);
    case "availability":
    case "error-rate":
      return percent(value);
    case "throughput":
      return `${Math.round(value)} req/s`;
    case "cost":
      return `${Math.round(value)} pts`;
    case "max-queue-depth":
      return `${Math.round(value)}`;
  }
}

/** "≤ 100 ms" / "≥ 99%": what the Objective asks for. */
export function formatObjectiveLimit(result: Pick<ObjectiveResult, "kind" | "limit">): string {
  return `${objectiveDirection(result.kind) === "at-least" ? "≥" : "≤"} ${formatObjectiveValue(result.kind, result.limit)}`;
}

/** What was measured, or a dash when the run could not measure it. */
export function formatObjectiveActual(result: Pick<ObjectiveResult, "kind" | "actual">): string {
  return result.actual === null ? "-" : formatObjectiveValue(result.kind, result.actual);
}

/** The bound an Objective sets, in the unit of its kind. */
export function objectiveLimit(objective: Objective): number {
  switch (objective.kind) {
    case "latency-p50":
    case "latency-p95":
    case "latency-p99":
    case "recovery-time":
      return objective.maxMs;
    case "availability":
      return objective.minRatio;
    case "error-rate":
      return objective.maxRatio;
    case "throughput":
      return objective.minRps;
    case "cost":
      return objective.maxPoints;
    case "max-queue-depth":
      return objective.max;
  }
}

/** What weighs most in the time of the slow requests: a Component's queue or service, or the time between Components. */
export function whereTheTimeWent(breakdown: LatencyBreakdown): { component: string; kind: "queue" | "service" } | { kind: "other" } | null {
  const [top] = breakdown.components;
  if (breakdown.requests === 0 || top === undefined) return null;
  if (breakdown.otherMs > top.waitMs + top.serviceMs) return { kind: "other" };
  return { component: top.id, kind: top.waitMs >= top.serviceMs ? "queue" : "service" };
}

/** How an Objective stands while the Timeline is still playing. */
export type LiveStatus = "within" | "over" | "pending";

/** Within or over its bound so far; throughput and a recovery not yet measured wait for the end. */
export function liveStatus(result: ObjectiveResult, finished: boolean): LiveStatus {
  if (finished) return result.passed ? "within" : "over";
  if (result.kind === "throughput" || (result.kind === "recovery-time" && result.actual === null)) return "pending";
  return result.passed ? "within" : "over";
}

/** Time the slow requests spent waiting for and being served by one Component, taken from the worst breakdown that names it. */
export function componentTiming(latencyBreakdowns: Evaluation["latencyBreakdowns"], componentId: string): { waitMs: number; serviceMs: number } | null {
  let worst: { waitMs: number; serviceMs: number } | null = null;
  for (const breakdown of Object.values(latencyBreakdowns)) {
    if (breakdown.requests === 0) continue;
    const row = breakdown.components.find((c) => c.id === componentId);
    if (row !== undefined && (worst === null || row.waitMs + row.serviceMs > worst.waitMs + worst.serviceMs)) worst = { waitMs: row.waitMs, serviceMs: row.serviceMs };
  }
  return worst;
}
