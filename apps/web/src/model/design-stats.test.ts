import { designSchema } from "@sysbox/schema";
import { describe, expect, it } from "vitest";
import { summarizeDesign, totalClientRps } from "./design-stats";

describe("totalClientRps", () => {
  it("sums the rate of every Client and ignores other components", () => {
    const design = designSchema.parse({
      components: [
        { id: "a", kind: "client", params: { rps: 30 } },
        { id: "b", kind: "client", params: { rps: 12.5 } },
        { id: "api", kind: "service", params: { serviceTime: { meanMs: 10 } } },
      ],
    });
    expect(totalClientRps(design)).toBe(42.5);
    expect(totalClientRps(designSchema.parse({}))).toBe(0);
  });
});

describe("summarizeDesign", () => {
  it("counts components and connections, and the instances behind them", () => {
    const design = designSchema.parse({
      components: [
        { id: "c", kind: "client", params: { rps: 30 } },
        { id: "api", kind: "service", params: { instances: 3, serviceTime: { meanMs: 10 } } },
        { id: "db", kind: "database", params: { instances: 2, serviceTime: { meanMs: 10 } } },
      ],
      edges: [
        { id: "c-api", from: "c", to: "api" },
        { id: "api-db", from: "api", to: "db" },
      ],
    });
    expect(summarizeDesign(design)).toEqual({ components: 3, connections: 2, instances: 5, clientRps: 30 });
    expect(summarizeDesign(designSchema.parse({}))).toEqual({ components: 0, connections: 0, instances: 0, clientRps: 0 });
  });
});
