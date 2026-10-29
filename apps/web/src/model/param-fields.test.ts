import { describe, expect, it } from "vitest";
import { defaultComponent } from "./defaults";
import { changedPaths, fieldPatch, paramFields, readPath, revertPatch } from "./param-fields";

describe("paramFields", () => {
  it("keeps Instances in the basic level and the rest in the advanced one", () => {
    const fields = paramFields("service");
    expect(fields.filter((f) => f.level === "basic").map((f) => f.id)).toEqual(["instances"]);
    expect(fields.filter((f) => f.level === "advanced").map((f) => f.id)).toEqual([
      "concurrency",
      "serviceTime",
      "distribution",
      "maxConnections",
      "autoscaleMax",
      "rateLimitRps",
    ]);
  });

  it("adds what is specific to a kind", () => {
    expect(paramFields("cache").map((f) => f.id)).toEqual(expect.arrayContaining(["maxKeys", "ttlMs"]));
    expect(paramFields("database").map((f) => f.id)).toEqual(expect.arrayContaining(["readReplicas", "replicaLagMs"]));
    expect(paramFields("queue").map((f) => f.id)).toEqual(expect.arrayContaining(["maxMessages", "mode", "delivery"]));
    expect(paramFields("api-gateway").map((f) => f.id)).toContain("rateLimitRps");
    expect(paramFields("serverless-function").map((f) => f.id)).toEqual(expect.arrayContaining(["coldStartMs", "idleMs"]));
    expect(paramFields("client").map((f) => f.id)).toEqual(["rps"]);
  });
});

describe("changedPaths", () => {
  const start = defaultComponent("service", "api");

  it("lists the parameters that differ from the starting Component, nested ones included", () => {
    const { serviceTime } = start.params as { serviceTime: object };
    const now = { ...start, params: { ...start.params, instances: 3, serviceTime: { ...serviceTime, meanMs: 5 } } } as typeof start;
    expect([...changedPaths(now, start)].sort()).toEqual(["instances", "serviceTime.meanMs"]);
  });

  it("is empty when nothing changed, or when there is nothing to compare with", () => {
    expect(changedPaths(start, start).size).toBe(0);
    expect(changedPaths(start, undefined).size).toBe(0);
  });

  it("sees an optional parameter being set or cleared", () => {
    const base = defaultComponent("cache", "c");
    const cache = { ...base, params: { ...base.params, ttlMs: 5000 } } as typeof base;
    const without = { ...cache, params: { ...cache.params, ttlMs: undefined } } as typeof cache;
    expect([...changedPaths(cache, without)]).toEqual(["ttlMs"]);
    expect([...changedPaths(without, cache)]).toEqual(["ttlMs"]);
  });
});

describe("revertPatch", () => {
  it("puts back the starting value, nested under its parent", () => {
    const start = defaultComponent("service", "api");
    expect(revertPatch("instances", start)).toEqual({ instances: 1 });
    expect(revertPatch("serviceTime.meanMs", start)).toEqual({ serviceTime: { meanMs: 20 } });
    expect(readPath(start.params, "serviceTime.meanMs")).toBe(20);
  });

  it("clears a parameter the starting Component did not have", () => {
    const cache = defaultComponent("cache", "c");
    expect(revertPatch("ttlMs", cache)).toEqual({ ttlMs: undefined });
  });
});

describe("autoscale", () => {
  const field = paramFields("service").find((f) => f.id === "autoscaleMax")!;

  it("sets the maximum under autoscale, and drops autoscale when the field is emptied", () => {
    expect(fieldPatch(field, 8)).toEqual({ autoscale: { maxInstances: 8 } });
    expect(fieldPatch(field, undefined)).toEqual({ autoscale: undefined });
  });

  it("reverts to a Component that had no autoscaling by dropping it", () => {
    expect(revertPatch("autoscale.maxInstances", defaultComponent("service", "api"))).toEqual({ autoscale: undefined });
  });
});
