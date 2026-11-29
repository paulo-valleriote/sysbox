import type { Component } from "@sysbox/schema";

/** Above this many simulated requests per second, each one stands for several real ones (ADR 0003). */
export const WEIGHT_THRESHOLD_RPS = 20_000;

/** Counts a Component reports that the Weight multiplies back to real scale. */
interface ScalableStats {
  arrivals: number;
  rejected: number;
  served: number;
  meanInSystem: number;
  maxQueueDepth: number;
  hits?: number | undefined;
  misses?: number | undefined;
  staleReads?: number | undefined;
  coldStarts?: number | undefined;
}

/**
 * ADR 0003: each simulated request stands for `weight` real ones. The engine simulates with
 * `toSimulated*` (capacities and rates divided by the weight, service times untouched so latency
 * is preserved) and reports with `toReal*` (counts multiplied back; ratios and times unchanged).
 */
export class Weighting {
  private constructor(readonly weight: number) {}

  /** `explicit` wins; otherwise the weight that keeps the peak rate under the threshold. */
  static for(explicit: number | undefined, peakRps: number): Weighting {
    const weight = explicit ?? Math.max(1, Math.ceil(peakRps / WEIGHT_THRESHOLD_RPS));
    if (!Number.isInteger(weight) || weight < 1) throw new Error(`weight must be an integer >= 1 (got ${weight})`);
    return new Weighting(weight);
  }

  /** A capacity in real units as simulated: never below 1 unless it is 0. */
  toSimulatedCount(n: number): number {
    return this.weight === 1 || n === 0 ? n : Math.max(1, Math.round(n / this.weight));
  }

  toSimulatedRate(rps: number): number {
    return rps / this.weight;
  }

  /** The Component as simulated: limits counted in requests are divided by the weight. */
  toSimulatedComponent(component: Component): Component {
    if (this.weight === 1) return component;
    if (component.kind === "queue") {
      return { ...component, params: { ...component.params, maxMessages: this.toSimulatedCount(component.params.maxMessages) } };
    }
    if (component.kind === "waf" || component.kind === "api-gateway" || component.kind === "external-api") {
      const { rateLimitRps } = component.params;
      if (rateLimitRps === undefined) return component;
      return { ...component, params: { ...component.params, rateLimitRps: this.toSimulatedRate(rateLimitRps) } };
    }
    return component;
  }

  toReal(n: number): number {
    return n * this.weight;
  }

  toRealRequests<T extends { generated: number; completed: number; failed: number; inFlight?: number }>(r: T): T {
    return {
      ...r,
      generated: this.toReal(r.generated),
      completed: this.toReal(r.completed),
      failed: this.toReal(r.failed),
      ...(r.inFlight !== undefined && { inFlight: this.toReal(r.inFlight) }),
    };
  }

  toRealStats<T extends ScalableStats>(stats: T): T {
    if (this.weight === 1) return stats;
    return {
      ...stats,
      arrivals: this.toReal(stats.arrivals),
      rejected: this.toReal(stats.rejected),
      served: this.toReal(stats.served),
      meanInSystem: this.toReal(stats.meanInSystem),
      maxQueueDepth: this.toReal(stats.maxQueueDepth),
      ...(stats.hits !== undefined && { hits: this.toReal(stats.hits), misses: this.toReal(stats.misses ?? 0) }),
      ...(stats.staleReads !== undefined && { staleReads: this.toReal(stats.staleReads) }),
      ...(stats.coldStarts !== undefined && { coldStarts: this.toReal(stats.coldStarts) }),
    };
  }
}
