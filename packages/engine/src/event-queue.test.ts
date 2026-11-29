import { describe, expect, it } from "vitest";
import { EventQueue } from "./event-queue";
import { createRng } from "./rng";

function drain(queue: EventQueue) {
  while (queue.size > 0) queue.runNext();
}

describe("EventQueue", () => {
  it("runs events in time order", () => {
    const queue = new EventQueue();
    const ran: number[] = [];
    for (const t of [5, 1, 3, 2, 4]) queue.schedule(t, () => ran.push(t));

    drain(queue);

    expect(ran).toEqual([1, 2, 3, 4, 5]);
  });

  it("breaks ties by insertion order, so runs are deterministic", () => {
    const queue = new EventQueue();
    const ran: string[] = [];
    for (const name of ["a", "b", "c", "d"]) queue.schedule(10, () => ran.push(name));
    queue.schedule(5, () => ran.push("early"));

    drain(queue);

    expect(ran).toEqual(["early", "a", "b", "c", "d"]);
  });

  it("reports the next time, Infinity when empty, and its size", () => {
    const queue = new EventQueue();
    expect(queue.peekTime()).toBe(Infinity);
    queue.runNext(); // nothing to run

    queue.schedule(7, () => {});
    queue.schedule(3, () => {});

    expect(queue.size).toBe(2);
    expect(queue.peekTime()).toBe(3);
    queue.runNext();
    expect(queue.peekTime()).toBe(7);
    queue.runNext();
    expect(queue.peekTime()).toBe(Infinity);
    expect(queue.size).toBe(0);
  });

  it("accepts events scheduled while draining, and keeps order across thousands of mixed operations", () => {
    const queue = new EventQueue();
    const rng = createRng(11);
    const ran: Array<[number, number]> = [];
    let id = 0;
    const add = (time: number) => {
      const mine = id++;
      queue.schedule(time, () => {
        ran.push([time, mine]);
        if (mine % 3 === 0 && id < 6000) add(time + Math.floor(rng.next() * 5)); // many equal times
      });
    };
    for (let i = 0; i < 2000; i++) add(Math.floor(rng.next() * 50));

    drain(queue);

    expect(ran).toHaveLength(id);
    for (let i = 1; i < ran.length; i++) {
      const [pt, pi] = ran[i - 1]!;
      const [t, n] = ran[i]!;
      expect(t > pt || (t === pt && n > pi)).toBe(true); // time, then insertion order
    }
  });
});
