import { HeadQueue } from "./head-queue";

export interface PoolConfig {
  servers: number;
  queueCapacity: number;
}

export type Admission = "started" | "queued" | "rejected";

export interface PoolStats {
  /** Jobs offered, including rejected ones. */
  arrivals: number;
  rejected: number;
  /** Jobs that finished service. */
  served: number;
  /** Fraction of server-time spent busy. */
  utilization: number;
  /** Time-average number of jobs waiting or in service (L). */
  meanInSystem: number;
  /** Mean time from arrival to end of service for served jobs, in ms. */
  meanSojournMs: number;
  maxQueueDepth: number;
}

/** Servers behind a bounded FIFO queue; `offer` says what became of a job. */
export class Pool<J> {
  busy = 0;
  private servers: number;
  private queueCapacity: number;
  private waiting = new HeadQueue<J>();
  private arrivals = 0;
  private rejected = 0;
  private served = 0;
  private sojournSum = 0;
  private maxQueueDepth = 0;
  private busyArea = 0;
  private serverArea = 0;
  private inSystemArea = 0;
  private lastChange: number;

  /** `createdAt` is when the pool's capacity starts counting (a replica added mid-run). */
  constructor(config: PoolConfig, createdAt = 0) {
    this.lastChange = createdAt;
    this.servers = config.servers;
    this.queueCapacity = config.queueCapacity;
  }

  get capacity(): PoolConfig {
    return { servers: this.servers, queueCapacity: this.queueCapacity };
  }

  get queued(): number {
    return this.waiting.size;
  }

  hasFreeServer(): boolean {
    return this.busy < this.servers && this.waiting.size === 0;
  }

  offer(job: J, now: number): Admission {
    this.accrue(now);
    this.arrivals++;
    if (this.busy < this.servers) {
      this.busy++;
      return "started";
    }
    if (this.waiting.size < this.queueCapacity) {
      this.waiting.push(job);
      this.maxQueueDepth = Math.max(this.maxQueueDepth, this.waiting.size);
      return "queued";
    }
    this.rejected++;
    return "rejected";
  }

  /** An arrival its owner refuses before it reaches the servers (e.g. a full message backlog). */
  turnAway(now: number): void {
    this.accrue(now);
    this.arrivals++;
    this.rejected++;
  }

  /**
   * A job that arrived at `arrivedAt` finished service. Returns the waiting jobs moved into
   * the servers that freed up (oldest first); the caller starts them.
   */
  release(now: number, arrivedAt: number): J[] {
    this.accrue(now);
    this.busy--;
    this.served++;
    this.sojournSum += now - arrivedAt;
    return this.promote();
  }

  /**
   * Changes capacity from `now` on. Jobs in service are left alone (a smaller pool drains
   * as they finish). Returns the waiting jobs moved onto added servers; the caller starts them.
   */
  resize(config: PoolConfig, now: number): J[] {
    this.accrue(now);
    this.servers = config.servers;
    this.queueCapacity = config.queueCapacity;
    return this.promote();
  }

  private promote(): J[] {
    const started: J[] = [];
    while (this.waiting.size > 0 && this.busy < this.servers) {
      this.busy++;
      started.push(this.waiting.shift()!);
    }
    return started;
  }

  /** Brings the time-weighted integrals up to `now`; runs before anything they weigh changes. */
  private accrue(now: number) {
    const dt = now - this.lastChange;
    this.busyArea += this.busy * dt;
    this.serverArea += this.servers * dt;
    this.inSystemArea += (this.busy + this.waiting.size) * dt;
    this.lastChange = now;
  }

  stats(now: number): PoolStats {
    return combine([this], now);
  }

  /** Raw sums up to `now`, for `combine`. */
  totals(now: number): PoolTotals {
    this.accrue(now);
    return {
      arrivals: this.arrivals,
      rejected: this.rejected,
      served: this.served,
      sojournSum: this.sojournSum,
      maxQueueDepth: this.maxQueueDepth,
      busyArea: this.busyArea,
      serverArea: this.serverArea,
      inSystemArea: this.inSystemArea,
    };
  }
}

type PoolTotals = Pick<PoolStats, "arrivals" | "rejected" | "served" | "maxQueueDepth"> & {
  sojournSum: number;
  busyArea: number;
  serverArea: number;
  inSystemArea: number;
};

/** Stats of several pools serving as one: counts add up, utilization weighs each by its server-time. */
export function combine(pools: Pool<unknown>[], now: number): PoolStats {
  const sum: PoolTotals = {
    arrivals: 0,
    rejected: 0,
    served: 0,
    sojournSum: 0,
    maxQueueDepth: 0,
    busyArea: 0,
    serverArea: 0,
    inSystemArea: 0,
  };
  let meanInSystem = 0;
  for (const pool of pools) {
    const t = pool.totals(now);
    sum.arrivals += t.arrivals;
    sum.rejected += t.rejected;
    sum.served += t.served;
    sum.sojournSum += t.sojournSum;
    sum.maxQueueDepth = Math.max(sum.maxQueueDepth, t.maxQueueDepth);
    sum.busyArea += t.busyArea;
    sum.serverArea += t.serverArea;
    meanInSystem += now > 0 ? t.inSystemArea / now : 0;
  }
  return {
    arrivals: sum.arrivals,
    rejected: sum.rejected,
    served: sum.served,
    utilization: sum.serverArea > 0 ? sum.busyArea / sum.serverArea : 0,
    meanInSystem,
    meanSojournMs: sum.served > 0 ? sum.sojournSum / sum.served : 0,
    maxQueueDepth: sum.maxQueueDepth,
  };
}
