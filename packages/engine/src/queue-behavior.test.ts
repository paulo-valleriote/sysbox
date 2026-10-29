import type { Component } from "@sysbox/schema";
import { describe, expect, it } from "vitest";
import { QueueBehavior } from "./queue-behavior";

const message = (id: number) => ({ key: undefined, write: false, id });
const queueComponent = (maxMessages: number) =>
  ({ id: "q", kind: "queue", params: { maxMessages } }) as unknown as Component;

describe("QueueBehavior", () => {
  it("acknowledges a served message and holds it for its consumers, oldest first", () => {
    const queue = new QueueBehavior({ maxMessages: 10 });

    expect(queue.afterService()).toEqual({ kind: "store" });
    queue.held.push(message(1));
    queue.held.push(message(2));

    expect(queue.held.size).toBe(2);
    expect(queue.held.peek()).toEqual(message(1));
    expect(queue.held.shift()).toEqual(message(1));
    expect(queue.held.shift()).toEqual(message(2));
    expect(queue.held.shift()).toBeUndefined();
  });

  it("turns producers away once it holds maxMessages, and admits again as consumers take messages", () => {
    const queue = new QueueBehavior({ maxMessages: 2 });
    expect(queue.admits()).toBe(true);
    queue.held.push(message(1));
    queue.held.push(message(2));

    expect(queue.admits()).toBe(false);
    queue.held.shift();
    expect(queue.admits()).toBe(true);
  });

  it("remembers the deepest backlog it reached", () => {
    const queue = new QueueBehavior({ maxMessages: 10 });
    for (const id of [1, 2, 3]) queue.held.push(message(id));
    queue.held.shift();
    queue.held.shift();

    expect(queue.held.size).toBe(1);
    expect(queue.held.maxDepth).toBe(3);
  });

  it("takes a new maxMessages from now on", () => {
    const queue = new QueueBehavior({ maxMessages: 1 });
    queue.held.push(message(1));
    expect(queue.admits()).toBe(false);

    queue.reconfigure(queueComponent(5));

    expect(queue.held.capacity).toBe(5);
    expect(queue.admits()).toBe(true);
  });

  it("holds the caller's request instead of acknowledging it in sync mode", () => {
    expect(new QueueBehavior({ maxMessages: 10, mode: "sync" }).afterService()).toEqual({ kind: "hold" });
    expect(new QueueBehavior({ maxMessages: 10, mode: "async" }).afterService()).toEqual({ kind: "store" });
  });

  it("delivers fan-out as pull when sync, since one caller waits for one answer", () => {
    expect(new QueueBehavior({ maxMessages: 10, mode: "sync", delivery: "fan-out" }).delivery).toBe("pull");
    expect(new QueueBehavior({ maxMessages: 10, mode: "async", delivery: "fan-out" }).delivery).toBe("fan-out");
    expect(new QueueBehavior({ maxMessages: 10, mode: "sync", delivery: "push" }).delivery).toBe("push");
  });

  it("runs a single lane and keeps no counters of its own", () => {
    const queue = new QueueBehavior({ maxMessages: 1 });

    expect(queue.laneCount).toBe(1);
    expect(queue.route()).toBe(0);
    expect(queue.counts()).toEqual({});
  });

  it("keeps its messages apart from other queues", () => {
    const first = new QueueBehavior({ maxMessages: 10 });
    const second = new QueueBehavior({ maxMessages: 10 });

    first.held.push(message(1));

    expect(first.held.size).toBe(1);
    expect(second.held.size).toBe(0);
  });
});
