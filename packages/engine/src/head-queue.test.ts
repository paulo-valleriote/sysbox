import { describe, expect, it } from "vitest";
import { HeadQueue } from "./head-queue";

describe("HeadQueue", () => {
  it("is first in, first out and reports its size", () => {
    const q = new HeadQueue<number>();
    expect(q.shift()).toBeUndefined();
    [1, 2, 3].forEach((n) => q.push(n));
    expect(q.size).toBe(3);
    expect(q.peek()).toBe(1);
    expect([q.shift(), q.shift()]).toEqual([1, 2]);
    expect(q.toArray()).toEqual([3]);
  });

  it("keeps order across many pushes and shifts (compaction)", () => {
    const q = new HeadQueue<number>();
    for (let i = 0; i < 5000; i++) q.push(i);
    for (let i = 0; i < 4000; i++) expect(q.shift()).toBe(i);
    expect(q.size).toBe(1000);
    expect(q.peek()).toBe(4000);
    expect(q.toArray()[999]).toBe(4999);
  });

  it("drops from the front while a condition holds", () => {
    const q = new HeadQueue<number>();
    [1, 2, 3, 10, 1].forEach((n) => q.push(n));
    q.dropWhile((n) => n < 5);
    expect(q.toArray()).toEqual([10, 1]);
  });
});
