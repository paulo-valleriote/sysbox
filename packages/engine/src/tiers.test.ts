import { componentSchema, type Component, type ComponentKind } from "@sysbox/schema";
import { describe, expect, it } from "vitest";
import { designCost, tierConcurrency, tierOf, TIERS } from "./index";

const make = (kind: ComponentKind, concurrency: number): Component =>
  componentSchema.parse({ id: "c", kind, params: { instances: 2, concurrency, serviceTime: { meanMs: 10 } } });

describe("Tiers", () => {
  it("size a Component around the concurrency its kind is built for: medium is the reference, small half, large double", () => {
    expect(TIERS.map((tier) => tierConcurrency("service", tier))).toEqual([2, 4, 8]);
    expect(TIERS.map((tier) => tierConcurrency("cache", tier))).toEqual([32, 64, 128]);
    expect(TIERS.map((tier) => tierConcurrency("api-gateway", tier))).toEqual([250, 500, 1000]);
  });

  it("are not offered where half of the reference is not a whole number of slots", () => {
    expect(tierConcurrency("serverless-function", "small")).toBeUndefined();
    expect(tierConcurrency("client", "medium")).toBeUndefined();
    expect(tierOf(make("serverless-function", 1))).toBeUndefined();
  });

  it("name the Tier a Component is in, or custom when no Tier matches", () => {
    expect(tierOf(make("service", 2))).toBe("small");
    expect(tierOf(make("service", 4))).toBe("medium");
    expect(tierOf(make("service", 8))).toBe("large");
    expect(tierOf(make("service", 5))).toBe("custom");
  });

  it("scale cost by 0.5, 1 and 2 of the kind's unit cost", () => {
    const cost = (concurrency: number) => designCost({ components: [make("service", concurrency)], edges: [] });
    expect(cost(2)).toBe(cost(4) / 2);
    expect(cost(8)).toBe(cost(4) * 2);
    expect(cost(4)).toBe(2 * 4);
  });
});
