import type { Edge } from "@sysbox/schema";
import { describe, expect, it } from "vitest";
import { Router } from "./router";

const edge = (id: string, from: string, to: string, classes?: string[]) =>
  ({ id, from, to, retries: 0, ...(classes && { classes }) }) as unknown as Edge;

const ids = (edges: (Edge | undefined)[]) => edges.map((e) => e?.id);

describe("Router", () => {
  it("rotates round-robin over a component's outgoing edges", () => {
    const router = new Router([edge("e1", "a", "x"), edge("e2", "a", "y")]);

    expect(ids([1, 2, 3].map(() => router.next("a", "default")))).toEqual(["e1", "e2", "e1"]);
  });

  it("has nothing to pick for a component without outgoing edges", () => {
    const router = new Router([edge("e1", "a", "x")]);

    expect(router.hasEdges("b")).toBe(false);
    expect(router.next("b", "default")).toBeUndefined();
    expect(router.hasEdges("a")).toBe(true);
  });

  it("only offers edges that accept the request class", () => {
    const router = new Router([edge("e1", "a", "x", ["read"]), edge("e2", "a", "y", ["write"]), edge("e3", "a", "z")]);

    expect(ids(router.candidates("a", "read"))).toEqual(["e1", "e3"]);
    expect(ids([1, 2, 3].map(() => router.next("a", "write")))).toEqual(["e2", "e3", "e2"]);
  });

  it("skips edges the caller cannot use now, and the turn moves past the one chosen", () => {
    const router = new Router([edge("e1", "a", "x"), edge("e2", "a", "y"), edge("e3", "a", "z")]);
    const notX = (e: Edge) => e.to !== "x";

    expect(router.next("a", "default", notX)?.id).toBe("e2");
    expect(router.next("a", "default")?.id).toBe("e3");
    expect(router.next("a", "default")?.id).toBe("e1");
  });

  it("keeps the turn when no edge is usable", () => {
    const router = new Router([edge("e1", "a", "x"), edge("e2", "a", "y")]);

    expect(router.next("a", "default", () => false)).toBeUndefined();
    expect(router.next("a", "default")?.id).toBe("e1");
  });

  it("tells which components feed from a queue's edges", () => {
    const router = new Router([edge("e1", "q", "w"), edge("e2", "q", "v"), edge("e3", "a", "w")]);

    expect(router.targetsOf("q")).toEqual(["w", "v"]);
  });
});
