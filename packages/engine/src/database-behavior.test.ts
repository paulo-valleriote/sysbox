import type { Component } from "@sysbox/schema";
import { describe, expect, it } from "vitest";
import { DatabaseBehavior } from "./database-behavior";

const read = { key: undefined, write: false };
const write = { key: undefined, write: true };
const databaseComponent = (params: { readReplicas: number; replicaLagMs: number }) =>
  ({ id: "db", kind: "database", params: { ...params } }) as unknown as Component;

describe("DatabaseBehavior routing", () => {
  it("runs a primary plus one lane per read replica", () => {
    expect(new DatabaseBehavior({ readReplicas: 0, replicaLagMs: 0 }).laneCount).toBe(1);
    expect(new DatabaseBehavior({ readReplicas: 2, replicaLagMs: 0 }).laneCount).toBe(3);
  });

  it("rotates reads over the primary and its replicas", () => {
    const db = new DatabaseBehavior({ readReplicas: 2, replicaLagMs: 0 });

    expect([1, 2, 3, 4].map(() => db.route(read))).toEqual([0, 1, 2, 0]);
  });

  it("sends writes to the primary only, without disturbing the read rotation", () => {
    const db = new DatabaseBehavior({ readReplicas: 1, replicaLagMs: 0 });

    expect(db.route(read)).toBe(0);
    expect([write, write].map((req) => db.route(req))).toEqual([0, 0]);
    expect(db.route(read)).toBe(1);
  });

  it("keeps everything on the primary without replicas", () => {
    const db = new DatabaseBehavior({ readReplicas: 0, replicaLagMs: 0 });

    expect([read, read, write].map((req) => db.route(req))).toEqual([0, 0, 0]);
  });
});

describe("DatabaseBehavior replica lag", () => {
  it("counts a replica read shortly after a write as stale, and always sends the request on", () => {
    const db = new DatabaseBehavior({ readReplicas: 1, replicaLagMs: 100 });

    expect(db.afterService(write, 0, 1000).kind).toBe("forward");
    expect(db.afterService(read, 1, 1050).kind).toBe("forward"); // 50 ms after the write
    expect(db.afterService(read, 1, 1100).kind).toBe("forward"); // lag has elapsed
    expect(db.afterService(read, 0, 1010).kind).toBe("forward"); // the primary is never stale

    expect(db.counts()).toEqual({ staleReads: 1 });
  });

  it("has no stale reads before any write", () => {
    const db = new DatabaseBehavior({ readReplicas: 1, replicaLagMs: 100 });

    db.afterService(read, 1, 0);

    expect(db.counts()).toEqual({ staleReads: 0 });
  });
});

describe("DatabaseBehavior reconfigure", () => {
  it("takes new replicas and lag from now on", () => {
    const db = new DatabaseBehavior({ readReplicas: 0, replicaLagMs: 0 });
    db.afterService(write, 0, 0);

    db.reconfigure(databaseComponent({ readReplicas: 1, replicaLagMs: 50 }));

    expect(db.laneCount).toBe(2);
    expect([db.route(read), db.route(read)]).toEqual([0, 1]);
    db.afterService(read, 1, 40);
    expect(db.counts()).toEqual({ staleReads: 1 });
  });

  it("stops using replicas that were removed", () => {
    const db = new DatabaseBehavior({ readReplicas: 2, replicaLagMs: 0 });

    db.reconfigure(databaseComponent({ readReplicas: 0, replicaLagMs: 0 }));

    expect([read, read].map((req) => db.route(req))).toEqual([0, 0]);
  });
});
