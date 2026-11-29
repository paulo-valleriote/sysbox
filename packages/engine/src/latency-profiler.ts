/** Asks where the time went for the requests slower than `aboveMs` (of one Request class, or of all). */
export interface LatencyProfile {
  classId?: string;
  aboveMs: number;
}

/** Mean time per slow request: at each Component waiting and in service, and what no Component accounts for. */
export interface LatencyBreakdown {
  /** Requests that completed slower than the profile's limit. */
  requests: number;
  /** Mean latency of those requests, in ms. */
  meanMs: number;
  /** Worst first (wait + service). */
  components: { id: string; waitMs: number; serviceMs: number }[];
  /** Hops between Components, timeouts and retries. */
  otherMs: number;
}

/**
 * Collects a LatencyBreakdown per profile. A request carries one `spent` array (wait and service
 * per Component) only when some profile wants its class; with no profiles nothing is tracked.
 */
export class LatencyProfiler {
  private readonly sums: Float64Array[];
  private readonly counts: number[];
  private readonly latencyTotals: number[];

  constructor(
    private readonly ids: string[],
    private readonly profiles: LatencyProfile[],
  ) {
    this.sums = profiles.map(() => new Float64Array(ids.length * 2));
    this.counts = profiles.map(() => 0);
    this.latencyTotals = profiles.map(() => 0);
  }

  /** The array a request of this class carries, or undefined when no profile cares. */
  track(classId: string): Float64Array | undefined {
    return this.profiles.some((p) => p.classId === undefined || p.classId === classId) ? new Float64Array(this.ids.length * 2) : undefined;
  }

  /** A request spent `waitMs` queued and `serviceMs` in service at the Component at `index`. */
  spend(spent: Float64Array, index: number, waitMs: number, serviceMs: number) {
    spent[index * 2]! += waitMs;
    spent[index * 2 + 1]! += serviceMs;
  }

  /** A tracked request completed after `latencyMs`. */
  complete(classId: string, spent: Float64Array, latencyMs: number) {
    this.profiles.forEach((profile, i) => {
      if ((profile.classId !== undefined && profile.classId !== classId) || latencyMs <= profile.aboveMs) return;
      const sum = this.sums[i]!;
      for (let j = 0; j < sum.length; j++) sum[j]! += spent[j]!;
      this.counts[i]!++;
      this.latencyTotals[i]! += latencyMs;
    });
  }

  result(): LatencyBreakdown[] {
    return this.profiles.map((_, i) => {
      const requests = this.counts[i]!;
      if (requests === 0) return { requests: 0, meanMs: 0, components: [], otherMs: 0 };
      const sum = this.sums[i]!;
      const components = this.ids
        .map((id, c) => ({ id, waitMs: sum[c * 2]! / requests, serviceMs: sum[c * 2 + 1]! / requests }))
        .filter((c) => c.waitMs + c.serviceMs > 0)
        .sort((a, b) => b.waitMs + b.serviceMs - (a.waitMs + a.serviceMs));
      const meanMs = this.latencyTotals[i]! / requests;
      const accounted = components.reduce((total, c) => total + c.waitMs + c.serviceMs, 0);
      return { requests, meanMs, components, otherMs: Math.max(0, meanMs - accounted) };
    });
  }
}
