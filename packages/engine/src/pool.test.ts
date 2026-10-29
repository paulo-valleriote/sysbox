import { describe, expect, it } from "vitest";
import { combine, Pool } from "./pool";

describe("combine", () => {
  it("totals pools that share one component, counting a late pool's capacity from its creation", () => {
    const primary = new Pool({ servers: 1 });
    const replica = new Pool({ servers: 1 }, 5);
    primary.offer(0);
    primary.release(10, 0); // busy for all 10 ms
    replica.offer(5);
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
});

describe("Pool admission", () => {
  it("starts a job at once while a server is free", () => {
    const pool = new Pool({ servers: 2 });

    expect(pool.offer(0)).toBe("started");
    expect(pool.busy).toBe(1);
    expect(pool.hasFreeServer()).toBe(true);
  });

  it("turns a job away when every server is busy: there is no waiting room", () => {
    const pool = new Pool({ servers: 1 });

    expect([pool.offer(0), pool.offer(0)]).toEqual(["started", "rejected"]);
    expect(pool.hasFreeServer()).toBe(false);
    expect(pool.stats(0)).toMatchObject({ arrivals: 2, rejected: 1 });
  });
});

describe("Pool turn away", () => {
  it("counts an arrival the owner refuses before it reaches a server", () => {
    const pool = new Pool({ servers: 1 });

    pool.turnAway(3);

    expect(pool.stats(3)).toMatchObject({ arrivals: 1, rejected: 1 });
    expect(pool.busy).toBe(0);
    expect(pool.hasFreeServer()).toBe(true);
  });
});

describe("Pool service", () => {
  it("frees the server and tracks time in the system", () => {
    const pool = new Pool({ servers: 1 });
    pool.offer(0);
    pool.release(4, 0);
    pool.offer(5);
    pool.release(6, 5);

    expect(pool.busy).toBe(0);
    expect(pool.hasFreeServer()).toBe(true);
    expect(pool.stats(6)).toMatchObject({ served: 2, meanSojournMs: 2.5 }); // (4 + 1) / 2
  });
});

describe("Pool resize", () => {
  it("keeps utilization right when servers change mid-run", () => {
    const pool = new Pool({ servers: 1 });
    pool.offer(0);
    pool.resize({ servers: 3 }, 10);

    // 1 busy of 1 server for 10 ms, then 1 busy of 3 servers for 10 ms
    expect(pool.stats(20).utilization).toBe((10 + 10) / (10 + 30));
  });

  it("lets jobs already in service finish after servers shrink, and admits no more until there is room", () => {
    const pool = new Pool({ servers: 2 });
    pool.offer(0);
    pool.offer(0);
    pool.resize({ servers: 1 }, 1);

    expect(pool.busy).toBe(2);
    expect(pool.offer(2)).toBe("rejected");
    pool.release(3, 0);
    expect(pool.offer(3)).toBe("rejected"); // 1 busy, 1 server
    pool.release(4, 0);
    expect(pool.offer(4)).toBe("started");
  });
});

describe("Pool time-weighted stats", () => {
  it("measures utilization and mean jobs in system over the observed time", () => {
    const pool = new Pool({ servers: 2 });
    pool.offer(0);
    pool.release(5, 0); // one of two servers busy during [0, 5]

    expect(pool.stats(10)).toMatchObject({
      utilization: 5 / 20,
      meanInSystem: 5 / 10,
    });
  });
});
