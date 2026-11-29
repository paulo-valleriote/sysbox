import type { Component } from "@sysbox/schema";
import { describe, expect, it } from "vitest";
import type { Decision } from "./behavior";
import { CacheBehavior } from "./cache-behavior";

const cacheComponent = (params: { maxKeys: number; ttlMs: number | undefined }) =>
  ({ id: "cache", kind: "cache", params: { ...params } }) as unknown as Component;
const read = (key: number) => ({ key, write: false });

/** Looks a key up and, when it goes downstream, has downstream answer ok at `now`. */
function lookup(cache: CacheBehavior, key: number, now: number, ok = true): Decision {
  const decision = cache.afterService(read(key), 0, now);
  if (ok && decision.kind === "forward") decision.onAnswered?.(now);
  return decision;
}

describe("CacheBehavior", () => {
  it("goes downstream on a miss, then answers the same key itself", () => {
    const cache = new CacheBehavior({ maxKeys: 10, ttlMs: undefined });

    expect(lookup(cache, 1, 0).kind).toBe("forward");
    expect(lookup(cache, 1, 1).kind).toBe("answer");
    expect(cache.counts()).toEqual({ hits: 1, misses: 1 });
  });

  it("does not keep a key downstream failed to answer", () => {
    const cache = new CacheBehavior({ maxKeys: 10, ttlMs: undefined });

    lookup(cache, 1, 0, false);

    expect(lookup(cache, 1, 1).kind).toBe("forward");
    expect(cache.counts()).toEqual({ hits: 0, misses: 2 });
  });

  it("evicts the least recently used key when full, and a hit counts as a use", () => {
    const cache = new CacheBehavior({ maxKeys: 2, ttlMs: undefined });
    lookup(cache, 1, 0);
    lookup(cache, 2, 0);
    lookup(cache, 1, 1); // hit: key 1 is now the most recently used
    lookup(cache, 3, 2); // evicts key 2

    expect(lookup(cache, 1, 3, false).kind).toBe("answer");
    expect(lookup(cache, 2, 3, false).kind).toBe("forward");
  });

  it("forgets a key once its ttl has passed", () => {
    const cache = new CacheBehavior({ maxKeys: 10, ttlMs: 10 });
    lookup(cache, 1, 0);

    expect(lookup(cache, 1, 9, false).kind).toBe("answer");
    expect(lookup(cache, 1, 10, false).kind).toBe("forward");
  });

  it("never answers a write from the cache and does not count it", () => {
    const cache = new CacheBehavior({ maxKeys: 10, ttlMs: undefined });
    lookup(cache, 1, 0);

    expect(cache.afterService({ key: 1, write: true }, 0, 1).kind).toBe("forward");
    expect(cache.afterService({ key: undefined, write: false }, 0, 1).kind).toBe("forward");
    expect(cache.counts()).toEqual({ hits: 0, misses: 1 });
  });

  it("takes a new capacity and ttl from the next lookup on", () => {
    const cache = new CacheBehavior({ maxKeys: 10, ttlMs: undefined });
    lookup(cache, 1, 0);

    cache.reconfigure(cacheComponent({ maxKeys: 10, ttlMs: 5 }));
    lookup(cache, 2, 0); // remembered with the new ttl

    expect(lookup(cache, 2, 5, false).kind).toBe("forward");
  });
});
