import { describe, expect, it } from "vitest";
import { createRng } from "./rng";

const draw = (n: number, f: () => number) => Array.from({ length: n }, f);
const mean = (xs: number[]) => xs.reduce((a, b) => a + b, 0) / xs.length;

describe("createRng", () => {
  it("replays the same sequence for the same seed", () => {
    const a = createRng(42);
    const b = createRng(42);
    expect(draw(20, () => a.next())).toEqual(draw(20, () => b.next()));
  });

  it("produces different sequences for different seeds", () => {
    expect(draw(5, () => createRng(1).next())).not.toEqual(draw(5, () => createRng(2).next()));
    const a = createRng(1);
    const b = createRng(2);
    expect(draw(5, () => a.next())).not.toEqual(draw(5, () => b.next()));
  });

  it("draws uniformly from [0, 1)", () => {
    const rng = createRng(7);
    const xs = draw(100_000, () => rng.next());
    expect(Math.min(...xs)).toBeGreaterThanOrEqual(0);
    expect(Math.max(...xs)).toBeLessThan(1);
    expect(mean(xs)).toBeCloseTo(0.5, 2);
    const bins = new Array(10).fill(0);
    for (const x of xs) bins[Math.floor(x * 10)]++;
    for (const count of bins) expect(count / xs.length).toBeCloseTo(0.1, 2);
  });

  it("draws exponentials with the requested mean", () => {
    const rng = createRng(3);
    expect(mean(draw(200_000, () => rng.exponential(25)))).toBeCloseTo(25, 0);
  });

  it("draws lognormals whose arithmetic mean is the requested mean", () => {
    const rng = createRng(5);
    expect(mean(draw(400_000, () => rng.lognormal(40, 0.5)))).toBeGreaterThan(39);
    const rng2 = createRng(5);
    expect(mean(draw(400_000, () => rng2.lognormal(40, 0.5)))).toBeLessThan(41);
  });
});
