import { describe, expect, it } from "vitest";
import { Throttle } from "./throttle";

describe("Throttle", () => {
  it("shows the first value at once, then holds it until the interval has passed", () => {
    const throttle = new Throttle<number>(500);
    expect(throttle.update(1, 0)).toBe(1);
    expect(throttle.update(2, 100)).toBe(1);
    expect(throttle.update(3, 499)).toBe(1);
    expect(throttle.update(4, 500)).toBe(4);
    expect(throttle.update(5, 900)).toBe(4);
    expect(throttle.update(6, 1000)).toBe(6);
  });

  it("can be reset so the next value shows at once", () => {
    const throttle = new Throttle<string>(500);
    throttle.update("a", 0);
    throttle.reset();
    expect(throttle.update("b", 10)).toBe("b");
  });
});
