import type { TraceEvent } from "@sysbox/engine";

/** How long a particle takes to cross an edge at 1x, in wall-clock ms. */
export const TRAVEL_MS = 600;
const MIN_TRAVEL_MS = 300;
const MAX_TRAVEL_MS = 3000;

/** Crossing time at a given speed: slower playback gives a slower, easier-to-follow particle. */
export function travelMsAt(speed: number): number {
  return Math.min(MAX_TRAVEL_MS, Math.max(MIN_TRAVEL_MS, TRAVEL_MS / speed));
}
/** A finished request's particle lingers this long at its last component. */
const LINGER_MS = 250;
const FLASH_MS = 600;

export interface TrackedParticle {
  request: number;
  /** Edge it is crossing, or the one it last crossed while `arrived`. */
  edge: string;
  /** Wall-clock time it entered the edge. */
  since: number;
  /** Wall-clock ms it takes to cross the edge. */
  travelMs: number;
  /** Past the end of the edge, resting at the component while its request waits. */
  arrived: boolean;
  /** Its request is known to end in failure. */
  failed: boolean;
}

export interface Flash {
  id: number;
  component: string;
}

interface Tracked {
  edge: string | undefined;
  travelStart: number;
  travelMs: number;
  arrivedAt: number | undefined;
  pending: string[];
  finish: { ok: boolean; rejectedAt?: string } | undefined;
  flashed: boolean;
}

export interface TrackerOptions {
  maxParticles?: number;
  /** A request resting this long without news is forgotten. */
  restLimitMs?: number;
}

/**
 * Turns sampled request traces into particles that follow one request along its whole path:
 * across an edge at a fixed visual pace, resting at a component while the request waits there,
 * then on to the next edge. Time is wall-clock and supplied by the caller.
 */
export class ParticleTracker {
  /** Bumped whenever what `view()` would return changes. */
  version = 0;

  private readonly requests = new Map<number, Tracked>();
  private flashes: (Flash & { at: number })[] = [];
  private nextFlashId = 0;
  private speed = 1;
  private readonly maxParticles: number;
  private readonly restLimitMs: number;

  constructor({ maxParticles = 150, restLimitMs = 60_000 }: TrackerOptions = {}) {
    this.maxParticles = maxParticles;
    this.restLimitMs = restLimitMs;
  }

  /** Particles that set off after this call cross at the pace of `speed`. */
  setSpeed(speed: number): void {
    this.speed = speed;
  }

  ingest(events: TraceEvent[]): void {
    for (const event of events) {
      let tracked = this.requests.get(event.request);
      if (event.kind === "hop") {
        if (tracked === undefined) {
          tracked = { edge: undefined, travelStart: 0, travelMs: TRAVEL_MS, arrivedAt: undefined, pending: [], finish: undefined, flashed: false };
          this.requests.set(event.request, tracked);
        }
        tracked.pending.push(event.edge);
      } else if (tracked !== undefined) {
        // A request that never left its Client has nothing to show.
        if (event.kind === "reject") tracked.finish = { ok: false, rejectedAt: event.component };
        else tracked.finish = { ...tracked.finish, ok: event.ok };
      }
    }
    for (const id of this.requests.keys()) {
      if (this.requests.size <= this.maxParticles) break;
      this.requests.delete(id);
      this.version++;
    }
  }

  tick(now: number): void {
    const before = this.flashes.length;
    this.flashes = this.flashes.filter((f) => now - f.at < FLASH_MS);
    if (this.flashes.length !== before) this.version++;

    for (const [id, t] of this.requests) {
      const crossed = t.edge === undefined || now - t.travelStart >= t.travelMs;
      if (!crossed) continue;
      const next = t.pending.shift();
      if (next !== undefined) {
        t.edge = next;
        t.travelStart = now;
        t.travelMs = travelMsAt(this.speed);
        t.arrivedAt = undefined;
        this.version++;
        continue;
      }
      if (t.edge === undefined) continue;
      if (t.arrivedAt === undefined) {
        t.arrivedAt = t.travelStart + t.travelMs;
        this.version++;
        if (t.finish?.rejectedAt !== undefined && !t.flashed) {
          t.flashed = true;
          this.flashes.push({ id: this.nextFlashId++, component: t.finish.rejectedAt, at: now });
        }
      }
      const resting = now - t.arrivedAt;
      if (t.finish !== undefined ? resting >= LINGER_MS : resting >= this.restLimitMs) {
        this.requests.delete(id);
        this.version++;
      }
    }
  }

  clear(): void {
    this.requests.clear();
    this.flashes = [];
    this.version++;
  }

  view(): { particles: TrackedParticle[]; flashes: Flash[] } {
    const particles: TrackedParticle[] = [];
    for (const [request, t] of this.requests) {
      if (t.edge === undefined) continue;
      particles.push({
        request,
        edge: t.edge,
        since: t.travelStart,
        travelMs: t.travelMs,
        arrived: t.arrivedAt !== undefined,
        failed: t.finish !== undefined && !t.finish.ok,
      });
    }
    return { particles, flashes: this.flashes.map(({ id, component }) => ({ id, component })) };
  }
}
