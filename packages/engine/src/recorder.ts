import { percentile } from "./stats";

/** Length of the rolling window used by `Recorder.window`. */
export const WINDOW_MS = 5000;

export interface ClassStats {
  generated: number;
  completed: number;
  failed: number;
}

export interface RequestTotals extends ClassStats {
  inFlight: number;
}

export interface RecorderResult {
  requests: RequestTotals;
  /** End-to-end latency of completed requests, in ms. */
  latencyMs: { mean: number; p50: number; p95: number; p99: number };
  /** Time-average number of requests in flight. */
  meanInFlight: number;
  byClass: Record<string, ClassStats>;
  /** Latency percentiles of completed requests, per Request class (needs `keepLatencies`). */
  latencyMsByClass: Record<string, { p50: number; p95: number; p99: number }>;
}

export interface RecentWindow {
  spanMs: number;
  rps: number;
  errorRate: number;
  latencyMs: { p50: number; p95: number; p99: number };
}

/** Append-only list of numbers in a typed array that doubles when full. */
class Samples {
  private values = new Float64Array(1024);
  private length = 0;

  push(value: number) {
    if (this.length === this.values.length) {
      const grown = new Float64Array(this.length * 2);
      grown.set(this.values);
      this.values = grown;
    }
    this.values[this.length++] = value;
  }

  /** Ascending copy; the samples themselves keep their order. */
  sorted(): Float64Array {
    return this.values.slice(0, this.length).sort();
  }
}

/** Finish times, latencies and outcomes of recent requests, oldest first, in a ring of typed arrays. */
class RecentRing {
  private at = new Float64Array(1024);
  private latencyMs = new Float64Array(1024);
  private ok = new Uint8Array(1024);
  private head = 0;
  size = 0;

  push(at: number, latencyMs: number, ok: boolean, keepFrom: number) {
    if (this.size === this.at.length) {
      this.dropBefore(keepFrom);
      if (this.size === this.at.length) this.grow();
    }
    const slot = (this.head + this.size) % this.at.length;
    this.at[slot] = at;
    this.latencyMs[slot] = latencyMs;
    this.ok[slot] = ok ? 1 : 0;
    this.size++;
  }

  /** Forgets requests that finished before `time`. */
  dropBefore(time: number) {
    while (this.size > 0 && this.at[this.head]! < time) {
      this.head = (this.head + 1) % this.at.length;
      this.size--;
    }
  }

  /** Latencies of the requests that succeeded, ascending. */
  okLatenciesSorted(): Float64Array {
    const out = new Float64Array(this.size);
    let n = 0;
    for (let i = 0; i < this.size; i++) {
      const slot = (this.head + i) % this.at.length;
      if (this.ok[slot] === 1) out[n++] = this.latencyMs[slot]!;
    }
    return out.subarray(0, n).sort();
  }

  private grow() {
    const capacity = this.at.length * 2;
    const at = new Float64Array(capacity);
    const latencyMs = new Float64Array(capacity);
    const ok = new Uint8Array(capacity);
    for (let i = 0; i < this.size; i++) {
      const slot = (this.head + i) % this.at.length;
      at[i] = this.at[slot]!;
      latencyMs[i] = this.latencyMs[slot]!;
      ok[i] = this.ok[slot]!;
    }
    this.at = at;
    this.latencyMs = latencyMs;
    this.ok = ok;
    this.head = 0;
  }
}

/** Accounts for every request from start to finish: totals, latencies, time in flight, recent window. */
export class Recorder {
  private byClass: Record<string, ClassStats> = {};
  private generated = 0;
  private completed = 0;
  private failed = 0;
  private inFlight = 0; // tracked on its own so conservation is a real check, not a definition
  private inFlightArea = 0;
  private lastChange = 0;
  private latencies = new Samples();
  private latenciesByClass: Record<string, Samples> = {};
  private recent = new RecentRing();

  constructor(
    classIds: string[],
    private keepLatencies: boolean,
  ) {
    for (const id of classIds) {
      this.byClass[id] = { generated: 0, completed: 0, failed: 0 };
      this.latenciesByClass[id] = new Samples();
    }
  }

  /** Registers a new request; call the returned function, once, when it finishes. */
  start(classId: string, now: number): (ok: boolean, now: number) => void {
    this.accrue(now);
    this.generated++;
    this.inFlight++;
    this.byClass[classId]!.generated++;
    return (ok, at) => {
      this.accrue(at);
      this.inFlight--;
      this.recent.push(at, at - now, ok, at - WINDOW_MS);
      if (ok) {
        this.completed++;
        this.byClass[classId]!.completed++;
        if (this.keepLatencies) {
          this.latencies.push(at - now);
          this.latenciesByClass[classId]!.push(at - now);
        }
      } else {
        this.failed++;
        this.byClass[classId]!.failed++;
      }
    };
  }

  private accrue(now: number) {
    this.inFlightArea += this.inFlight * (now - this.lastChange);
    this.lastChange = now;
  }

  requests(): RequestTotals {
    return { generated: this.generated, completed: this.completed, failed: this.failed, inFlight: this.inFlight };
  }

  result(now: number): RecorderResult {
    this.accrue(now);
    const sorted = this.latencies.sorted();
    const singleClass = Object.keys(this.latenciesByClass).length === 1;
    let sum = 0;
    for (let i = 0; i < sorted.length; i++) sum += sorted[i]!;
    return {
      requests: this.requests(),
      latencyMs: {
        mean: sorted.length === 0 ? 0 : sum / sorted.length,
        p50: percentile(sorted, 0.5),
        p95: percentile(sorted, 0.95),
        p99: percentile(sorted, 0.99),
      },
      meanInFlight: now > 0 ? this.inFlightArea / now : 0,
      byClass: structuredClone(this.byClass),
      latencyMsByClass: Object.fromEntries(
        Object.entries(this.latenciesByClass).map(([id, list]) => {
          // With a single class its latencies are the overall ones: no need to sort them twice.
          const sortedClass = singleClass ? sorted : list.sorted();
          return [id, { p50: percentile(sortedClass, 0.5), p95: percentile(sortedClass, 0.95), p99: percentile(sortedClass, 0.99) }];
        }),
      ),
    };
  }

  /** Requests that finished during the last `spanMs` (at most WINDOW_MS). */
  window(now: number): RecentWindow {
    this.recent.dropBefore(now - WINDOW_MS);
    const count = this.recent.size;
    const okLatencies = this.recent.okLatenciesSorted();
    const spanMs = Math.min(WINDOW_MS, now);
    return {
      spanMs,
      rps: spanMs > 0 ? (count / spanMs) * 1000 : 0,
      errorRate: count === 0 ? 0 : (count - okLatencies.length) / count,
      latencyMs: {
        p50: percentile(okLatencies, 0.5),
        p95: percentile(okLatencies, 0.95),
        p99: percentile(okLatencies, 0.99),
      },
    };
  }
}
