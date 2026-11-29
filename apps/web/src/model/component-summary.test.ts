import { describe, expect, it } from "vitest";
import { summaryOf } from "./component-summary";
import { defaultComponent } from "./defaults";

describe("component summary", () => {
  it("writes capacity with a multiplication sign", () => {
    expect(summaryOf(defaultComponent("service", "api"))).toBe("1 × 4 slots, 20 ms");
  });

  it("keeps the extras each kind adds", () => {
    expect(summaryOf(defaultComponent("cache", "c"))).toBe("1 × 64 slots, 1 ms, 1000 keys");
    expect(summaryOf(defaultComponent("database", "d"))).toBe("1 × 8 slots, 10 ms, 0 replicas");
    expect(summaryOf(defaultComponent("client", "k"))).toBe("50 req/s");
  });
});
