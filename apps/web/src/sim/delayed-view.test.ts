import type { Snapshot } from "@sysbox/engine";
import { describe, expect, it } from "vitest";
import { DelayedSnapshots, hopDepths } from "./delayed-view";

const snap = (busy: number): Snapshot =>
  ({ now: busy, components: { a: { busy }, b: { busy } } }) as unknown as Snapshot;

describe("DelayedSnapshots", () => {
  it("shows a component as it was one travel per edge ago", () => {
    const frames = new DelayedSnapshots();
    frames.push(0, snap(0));
    frames.push(100, snap(1));
    frames.push(200, snap(2));
    const depth = (id: string) => (id === "a" ? 0 : 1);
    const view = frames.view(200, 100, depth)!;
    expect(view.components["a"]).toEqual({ busy: 2 });
    expect(view.components["b"]).toEqual({ busy: 1 });
  });

  it("falls back to the oldest frame while the delay has not elapsed", () => {
    const frames = new DelayedSnapshots();
    frames.push(1000, snap(5));
    expect(frames.view(1000, 600, () => 2)!.components["a"]).toEqual({ busy: 5 });
  });
});

describe("hopDepths", () => {
  it("counts edges from the nearest Client", () => {
    const design = {
      components: [{ id: "c", kind: "client" }, { id: "x", kind: "server" }, { id: "y", kind: "database" }],
      edges: [{ id: "1", from: "c", to: "x" }, { id: "2", from: "x", to: "y" }],
    } as never;
    expect([...hopDepths(design)]).toEqual([["c", 0], ["x", 1], ["y", 2]]);
  });
});

describe("DelayedSnapshots smoothing", () => {
  it("averages busy over half a travel, so the meter does not flicker faster than the particles", () => {
    const frames = new DelayedSnapshots();
    [0, 1, 0, 1].forEach((busy, i) => frames.push(i * 100, snap(busy)));
    expect(frames.view(300, 200, () => 0)!.components["a"]).toEqual({ busy: 0.5 });
  });
});
