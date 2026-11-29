import type { LatencyBreakdown } from "./latency-profiler";
import type { ComponentStats } from "./simulate";

export interface Bottleneck {
  component: string;
  /** "rejecting": turned requests away; "saturated": servers busy nearly all the time. */
  problem: "rejecting" | "saturated";
  utilization: number;
  rejectedRatio: number;
}

/** A generic way to relieve a bottleneck; the UI words it, so it can be translated. */
export type Lever =
  | "add-capacity"
  | "autoscale"
  | "read-replicas"
  | "raise-cache"
  | "add-workers"
  | "send-less-work"
  | "shrink-queue"
  | "shrink-message-queue"
  | "shed-earlier";

export interface Diagnosis {
  bottleneck: Bottleneck | null;
  /** Other Components with a problem, worst first. */
  others: Bottleneck[];
  /** Generic ways to relieve the bottleneck; not a solution. */
  levers: Lever[];
}

const SATURATED_ABOVE = 0.85;
const REJECTING_ABOVE = 0.01;

/**
 * Rule-based reading of a run: Components that rejected requests come first (worst ratio
 * first), then those saturated (highest utilization first). `breakdowns` (of the failed latency
 * Objectives) tells whether waiting in the bottleneck's queue dominates its latency.
 */
export function diagnose(
  components: Record<string, ComponentStats>,
  kinds: Record<string, string>,
  breakdowns: LatencyBreakdown[] = [],
): Diagnosis {
  const found: Bottleneck[] = [];
  for (const [component, stats] of Object.entries(components)) {
    const rejectedRatio = stats.arrivals > 0 ? stats.rejected / stats.arrivals : 0;
    const problem = rejectedRatio > REJECTING_ABOVE ? "rejecting" : stats.utilization > SATURATED_ABOVE ? "saturated" : null;
    if (problem !== null) found.push({ component, problem, utilization: stats.utilization, rejectedRatio });
  }
  found.sort((a, b) =>
    a.problem !== b.problem ? (a.problem === "rejecting" ? -1 : 1) : b.rejectedRatio - a.rejectedRatio || b.utilization - a.utilization,
  );
  const [bottleneck = null, ...others] = found;
  if (bottleneck === null) return { bottleneck, others, levers: [] };
  const waiting = breakdowns.some((b) => waitDominates(b, bottleneck.component));
  return { bottleneck, others, levers: levers(kinds[bottleneck.component] ?? "", bottleneck, waiting) };
}

/** Waiting is more than half of the mean latency of the slow requests at this Component. */
function waitDominates(breakdown: LatencyBreakdown, component: string): boolean {
  const at = breakdown.components.find((c) => c.id === component);
  return at !== undefined && at.waitMs > breakdown.meanMs / 2;
}

function levers(kind: string, { problem }: Bottleneck, waiting: boolean): Lever[] {
  const out: Lever[] = ["add-capacity", "autoscale"];
  if (kind === "database") out.push("read-replicas");
  if (kind === "cache") out.push("raise-cache");
  if (kind === "queue" || kind === "worker") out.push("add-workers");
  if (kind === "service" || kind === "load-balancer") out.push("send-less-work");
  if (waiting) out.push(kind === "queue" ? "shrink-message-queue" : "shrink-queue");
  if (problem === "rejecting") out.push("shed-earlier");
  return out;
}
