export interface Rng {
  /** Uniform in [0, 1). */
  next(): number;
  /** Exponential with the given arithmetic mean. */
  exponential(mean: number): number;
  /** Lognormal with the given arithmetic mean and sigma of the underlying normal. */
  lognormal(mean: number, sigma: number): number;
}

/** Seeded PRNG (mulberry32): same seed, same sequence. */
export function createRng(seed: number): Rng {
  let state = seed >>> 0;

  const next = () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };

  const normal = () => {
    // Box-Muller; 1 - next() is in (0, 1] so the log is finite.
    return Math.sqrt(-2 * Math.log(1 - next())) * Math.cos(2 * Math.PI * next());
  };

  return {
    next,
    exponential: (mean) => -mean * Math.log(1 - next()),
    lognormal: (mean, sigma) => Math.exp(Math.log(mean) - (sigma * sigma) / 2 + sigma * normal()),
  };
}
