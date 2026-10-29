import type { Component } from "@sysbox/schema";
import type { Behavior, BehaviorRequest, Counts, Decision, Held } from "./behavior";

export interface CacheParams {
  maxKeys: number;
  ttlMs?: number | undefined;
}

const nothingHeld: Held<never> = { size: 0, capacity: 0, maxDepth: 0, push: () => {}, peek: () => undefined, shift: () => undefined };

/** Answers repeated reads of a key itself; only a key downstream answered is worth keeping. */
export class CacheBehavior<R extends BehaviorRequest = BehaviorRequest> implements Behavior<R> {
  readonly laneCount = 1;
  readonly held: Held<R> = nothingHeld;
  private entries = new Map<number, number>();
  private hits = 0;
  private misses = 0;

  constructor(private params: CacheParams) {}

  route(): number {
    return 0;
  }

  admits(): boolean {
    return true;
  }

  afterService(req: R, _lane: number, now: number): Decision {
    const key = req.key;
    if (key === undefined || req.write) return { kind: "forward" };
    const expiresAt = this.entries.get(key);
    if (expiresAt !== undefined && expiresAt > now) {
      this.hits++;
      this.entries.delete(key);
      this.entries.set(key, expiresAt); // most recently used goes last
      return { kind: "answer" };
    }
    this.misses++;
    return { kind: "forward", onAnswered: (at) => this.remember(key, at) };
  }

  /** Keeps a key, evicting the least recently used ones beyond the capacity. */
  private remember(key: number, now: number) {
    this.entries.delete(key);
    while (this.entries.size >= this.params.maxKeys) this.entries.delete(this.entries.keys().next().value!);
    this.entries.set(key, this.params.ttlMs === undefined ? Infinity : now + this.params.ttlMs);
  }

  reconfigure(component: Component): void {
    if (component.kind === "cache") this.params = component.params;
  }

  counts(): Counts {
    return { hits: this.hits, misses: this.misses };
  }
}
