import type { TraceEvent } from "@sysbox/engine";
import { describe, expect, it } from "vitest";
import { ParticleTracker, TRAVEL_MS, travelMsAt } from "./particles";

const hop = (request: number, edge: string, at = 0): TraceEvent => ({ kind: "hop", at, request, edge });
const end = (request: number, ok = true, at = 0): TraceEvent => ({ kind: "end", at, request, ok });
const reject = (request: number, component: string, at = 0): TraceEvent => ({ kind: "reject", at, request, component });

const edgesOf = (tracker: ParticleTracker) => tracker.view().particles.map((p) => p.edge);

describe("ParticleTracker", () => {
  it("carries one particle along every edge its request took, one after another", () => {
    const tracker = new ParticleTracker();
    tracker.ingest([hop(1, "e1"), hop(1, "e2"), end(1)]);
    tracker.tick(0);
    expect(edgesOf(tracker)).toEqual(["e1"]);
    tracker.tick(TRAVEL_MS - 1);
    expect(edgesOf(tracker)).toEqual(["e1"]);
    tracker.tick(TRAVEL_MS);
    expect(edgesOf(tracker)).toEqual(["e2"]);
    tracker.tick(TRAVEL_MS * 2 + 1000);
    expect(edgesOf(tracker)).toEqual([]); // arrived, request finished
  });

  it("keeps the particle at the component while its request waits, then moves it on", () => {
    const tracker = new ParticleTracker();
    tracker.ingest([hop(1, "e1")]);
    tracker.tick(0);
    tracker.tick(TRAVEL_MS * 10); // the request sits in a queue
    expect(edgesOf(tracker)).toEqual(["e1"]);
    expect(tracker.view().particles[0]!.arrived).toBe(true);

    tracker.ingest([hop(1, "e2")]);
    tracker.tick(TRAVEL_MS * 10 + 5);
    expect(edgesOf(tracker)).toEqual(["e2"]);
    expect(tracker.view().particles[0]!.arrived).toBe(false);
  });

  it("follows several requests independently", () => {
    const tracker = new ParticleTracker();
    tracker.ingest([hop(1, "e1"), hop(2, "e1"), hop(2, "e2")]);
    tracker.tick(0);
    expect(edgesOf(tracker).sort()).toEqual(["e1", "e1"]);
    tracker.tick(TRAVEL_MS);
    expect(edgesOf(tracker).sort()).toEqual(["e1", "e2"]); // 1 rests, 2 moved on
  });

  it("flashes the component that turned the request away, and marks the particle failed", () => {
    const tracker = new ParticleTracker();
    tracker.ingest([hop(1, "e1"), reject(1, "api"), end(1, false)]);
    tracker.tick(0);
    expect(tracker.view().flashes).toEqual([]); // not there yet
    tracker.tick(TRAVEL_MS);
    expect(tracker.view().flashes.map((f) => f.component)).toEqual(["api"]);
    expect(tracker.view().particles[0]!.failed).toBe(true);
    tracker.tick(TRAVEL_MS + 5000);
    expect(tracker.view().particles).toEqual([]);
    expect(tracker.view().flashes).toEqual([]);
  });

  it("shows a hop that happens after the request was acknowledged (queue to worker)", () => {
    const tracker = new ParticleTracker();
    tracker.ingest([hop(1, "e1"), end(1)]);
    tracker.tick(0);
    tracker.tick(TRAVEL_MS + 5000); // gone
    tracker.ingest([hop(1, "e2")]);
    tracker.tick(TRAVEL_MS + 5001);
    expect(edgesOf(tracker)).toEqual(["e2"]);
  });

  it("ignores a request that ended without ever leaving the client", () => {
    const tracker = new ParticleTracker();
    tracker.ingest([end(7, false)]);
    tracker.tick(0);
    expect(tracker.view().particles).toEqual([]);
  });

  it("caps live particles, dropping the oldest requests", () => {
    const tracker = new ParticleTracker({ maxParticles: 3 });
    for (let id = 1; id <= 5; id++) tracker.ingest([hop(id, "e1")]);
    tracker.tick(0);
    expect(tracker.view().particles.map((p) => p.request)).toEqual([3, 4, 5]);
  });

  it("forgets a request that has waited far too long, and everything on clear", () => {
    const tracker = new ParticleTracker({ restLimitMs: 1000 });
    tracker.ingest([hop(1, "e1")]);
    tracker.tick(0);
    tracker.tick(TRAVEL_MS + 1001);
    expect(tracker.view().particles).toEqual([]);

    tracker.ingest([hop(2, "e1")]);
    tracker.tick(5000);
    tracker.clear();
    expect(tracker.view().particles).toEqual([]);
  });

  it("changes its version only when the picture changes", () => {
    const tracker = new ParticleTracker();
    tracker.ingest([hop(1, "e1")]);
    tracker.tick(0);
    const travelling = tracker.version;
    tracker.tick(10);
    expect(tracker.version).toBe(travelling);
    tracker.tick(TRAVEL_MS); // arrives
    const resting = tracker.version;
    expect(resting).toBeGreaterThan(travelling);
    tracker.tick(TRAVEL_MS + 500);
    expect(tracker.version).toBe(resting);
    tracker.ingest([hop(1, "e2")]);
    tracker.tick(TRAVEL_MS + 501);
    expect(tracker.version).toBeGreaterThan(resting);
  });

  it("takes inversely longer to cross an edge at lower speeds, within 300ms..3s", () => {
    expect(travelMsAt(1)).toBe(TRAVEL_MS);
    expect(travelMsAt(0.25)).toBe(2400);
    expect(travelMsAt(0.05)).toBe(3000);
    expect(travelMsAt(5)).toBe(300);
    expect(travelMsAt(50)).toBe(300);
  });

  it("crosses an edge at the pace of the speed in force when it set off", () => {
    const tracker = new ParticleTracker();
    tracker.setSpeed(0.25);
    tracker.ingest([hop(1, "e1"), hop(1, "e2"), end(1)]);
    tracker.tick(0);
    expect(tracker.view().particles[0]!.travelMs).toBe(2400);
    tracker.tick(2399);
    expect(edgesOf(tracker)).toEqual(["e1"]);
    tracker.setSpeed(5); // e2 starts after the change
    tracker.tick(2400);
    expect(edgesOf(tracker)).toEqual(["e2"]);
    expect(tracker.view().particles[0]!.travelMs).toBe(300);
    tracker.tick(2400 + 300);
    expect(tracker.view().particles[0]!.arrived).toBe(true);
  });
});
