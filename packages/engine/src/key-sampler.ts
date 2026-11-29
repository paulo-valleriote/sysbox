import type { RequestClass } from "@sysbox/schema";
import type { Rng } from "./rng";

/** Zipf popularity is tabulated for at most this many keys; the rest of a larger keyspace is ignored. */
const ZIPF_TABLE_LIMIT = 100_000;

/** Draws the key a request asks for, following the class's key popularity. */
export function createKeySampler(popularity: RequestClass["keyPopularity"], rng: Rng): () => number {
  if (popularity.kind === "uniform") {
    return () => Math.floor(rng.next() * popularity.keys);
  }
  const n = Math.min(popularity.keys, ZIPF_TABLE_LIMIT);
  const cumulative = new Float64Array(n);
  let total = 0;
  for (let rank = 0; rank < n; rank++) {
    total += 1 / Math.pow(rank + 1, popularity.skew);
    cumulative[rank] = total;
  }
  return () => {
    const u = rng.next() * total;
    let lo = 0;
    let hi = n - 1;
    while (lo < hi) {
      const mid = (lo + hi) >> 1;
      if (cumulative[mid]! < u) lo = mid + 1;
      else hi = mid;
    }
    return lo;
  };
}
