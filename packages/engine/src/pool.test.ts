import { describe, expect, it } from "vitest";
import { combine, Pool } from "./pool";

describe("combine", () => {
  it("totals pools that share one component, counting a late pool's capacity from its creation", () => {
    const primary = new Pool<string>({ servers: 1, queueCapacity: 0 });
    const replica = new Pool<string>({ servers: 1, queueCapacity: 0 }, 5);
    primary.offer("a", 0);
    primary.release(10, 0); // busy for all 10 ms
    replica.offer("b", 5);
    replica.release(7, 5); // busy 2 of the 5 ms it existed

    const total = combine([primary, replica], 10);

    expect(total).toMatchObject({
      arrivals: 2,
      served: 2,
      utilization: (10 + 2) / (10 + 5),
      meanSojournMs: (10 + 2) / 2,
    });
    expect(total.meanInSystem).toBeCloseTo(10 / 10 + 2 / 10);
  });

  it("reports the deepest queue seen in any pool", () => {
    const a = new Pool<string>({ servers: 1, queueCapacity: 5 });
    const b = new Pool<string>({ servers: 1, queueCapacity: 5 });
    for (const job of ["1", "2", "3"]) a.offer(job, 0); // 2 waiting
    for (const job of ["4", "5"]) b.offer(job, 0); // 1 waiting

    expect(combine([a, b], 1).maxQueueDepth).toBe(2);
  });
});

describe("Pool admission", () => {
  it("starts a job at once while a server is free", () => {
    const pool = new Pool<string>({ servers: 2, queueCapacity: 1 });

    expect(pool.offer("a", 0)).toBe("started");
    expect(pool.busy).toBe(1);
    expect(pool.hasFreeServer()).toBe(true);
  });

  it("queues when all servers are busy and turns jobs away once the queue is full", () => {
    const pool = new Pool<string>({ servers: 1, queueCapacity: 1 });

    expect([pool.offer("a", 0), pool.offer("b", 0), pool.offer("c", 0)]).toEqual([
      "started",
      "queued",
      "rejected",
    ]);
    expect(pool.hasFreeServer()).toBe(false);
    expect(pool.stats(0)).toMatchObject({ arrivals: 3, rejected: 1, maxQueueDepth: 1 });
  });
});

describe("Pool turn away", () => {
  it("counts an arrival the owner refuses before it reaches a server", () => {
    const pool = new Pool<string>({ servers: 1, queueCapacity: 1 });

    pool.turnAway(3);

    expect(pool.stats(3)).toMatchObject({ arrivals: 1, rejected: 1 });
    expect(pool.busy).toBe(0);
    expect(pool.hasFreeServer()).toBe(true);
  });
});

describe("Pool service", () => {
  it("hands a freed server to the longest-waiting job and tracks time in the system", () => {
    const pool = new Pool<string>({ servers: 1, queueCapacity: 2 });
    pool.offer("a", 0);
    pool.offer("b", 1);
    pool.offer("c", 2);

    expect(pool.release(4, 0)).toEqual(["b"]);
    expect(pool.busy).toBe(1);
    expect(pool.release(6, 1)).toEqual(["c"]);
    expect(pool.stats(6)).toMatchObject({ served: 2, meanSojournMs: 4.5 }); // (4 + 5) / 2

    expect(pool.release(9, 2)).toEqual([]);
    expect(pool.busy).toBe(0);
    expect(pool.hasFreeServer()).toBe(true);
  });
});

describe("Pool resize", () => {
  it("keeps utilization right when servers change mid-run", () => {
    const pool = new Pool<string>({ servers: 1, queueCapacity: 0 });
    pool.offer("a", 0);
    pool.resize({ servers: 3, queueCapacity: 0 }, 10);

    // 1 busy of 1 server for 10 ms, then 1 busy of 3 servers for 10 ms
    expect(pool.stats(20).utilization).toBe((10 + 10) / (10 + 30));
  });

  it("starts waiting jobs on newly added servers, oldest first", () => {
    const pool = new Pool<string>({ servers: 1, queueCapacity: 3 });
    pool.offer("a", 0);
    pool.offer("b", 1);
    pool.offer("c", 2);
    pool.offer("d", 3);

    expect(pool.resize({ servers: 3, queueCapacity: 3 }, 5)).toEqual(["b", "c"]);
    expect(pool.busy).toBe(3);
    expect(pool.offer("e", 6)).toBe("queued"); // "d" still waits, so "e" queues behind it
  });

  it("lets jobs already in service finish after servers shrink, and admits no more until there is room", () => {
    const pool = new Pool<string>({ servers: 2, queueCapacity: 0 });
    pool.offer("a", 0);
    pool.offer("b", 0);
    pool.resize({ servers: 1, queueCapacity: 0 }, 1);

    expect(pool.busy).toBe(2);
    expect(pool.offer("c", 2)).toBe("rejected");
    pool.release(3, 0);
    expect(pool.offer("d", 3)).toBe("rejected"); // 1 busy, 1 server
    pool.release(4, 0);
    expect(pool.offer("e", 4)).toBe("started");
  });
});

describe("Pool time-weighted stats", () => {
  it("measures utilization and mean jobs in system over the observed time", () => {
    const pool = new Pool<string>({ servers: 2, queueCapacity: 1 });
    pool.offer("a", 0);
    pool.release(5, 0); // one of two servers busy during [0, 5]

    expect(pool.stats(10)).toMatchObject({
      utilization: 5 / 20,
      meanInSystem: 5 / 10,
    });
  });

  it("counts waiting jobs in the mean jobs in system", () => {
    const pool = new Pool<string>({ servers: 1, queueCapacity: 1 });
    pool.offer("a", 0);
    pool.offer("b", 0); // 2 in system during [0, 4]
    pool.release(4, 0); // b starts; 1 in system during [4, 8]

    expect(pool.stats(8).meanInSystem).toBe((2 * 4 + 1 * 4) / 8);
  });
});
