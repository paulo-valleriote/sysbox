import { describe, expect, it } from "vitest";
import { Recorder, WINDOW_MS } from "./recorder";

describe("Recorder totals", () => {
  it("counts requests by outcome and by class, and keeps the in-flight balance", () => {
    const recorder = new Recorder(["read", "write"], true);
    const a = recorder.start("read", 0);
    const b = recorder.start("write", 1);
    recorder.start("read", 2);

    a(true, 5);
    b(false, 6);

    expect(recorder.result(10).requests).toEqual({ generated: 3, completed: 1, failed: 1, inFlight: 1 });
    expect(recorder.result(10).byClass).toEqual({
      read: { generated: 2, completed: 1, failed: 0 },
      write: { generated: 1, completed: 0, failed: 1 },
    });
  });

  it("reports latency of completed requests only", () => {
    const recorder = new Recorder(["c"], true);
    for (const [start, end, ok] of [[0, 10, true], [0, 30, true], [0, 99, false]] as const) {
      recorder.start("c", start)(ok, end);
    }

    const { latencyMs } = recorder.result(100);

    expect(latencyMs.mean).toBe(20);
    expect(latencyMs.p50).toBe(30); // sorted [10, 30]; index floor(0.5 * 2) = 1
  });

  it("can skip keeping latencies", () => {
    const recorder = new Recorder(["c"], false);
    recorder.start("c", 0)(true, 10);

    expect(recorder.result(10).latencyMs).toEqual({ mean: 0, p50: 0, p95: 0, p99: 0 });
    expect(recorder.result(10).requests.completed).toBe(1);
  });

  it("averages the requests in flight over time", () => {
    const recorder = new Recorder(["c"], true);
    const finish = recorder.start("c", 0); // 1 in flight during [0, 4]
    recorder.start("c", 2); // 2 in flight during [2, 4]
    finish(true, 4); // 1 in flight during [4, 8]

    expect(recorder.result(8).meanInFlight).toBe((1 * 2 + 2 * 2 + 1 * 4) / 8);
  });

  it("returns a copy of the per-class counts", () => {
    const recorder = new Recorder(["c"], true);
    const before = recorder.result(0);
    recorder.start("c", 0);

    expect(before.byClass.c!.generated).toBe(0);
  });
});

describe("Recorder window", () => {
  it("covers the requests that finished in the last WINDOW_MS", () => {
    const recorder = new Recorder(["c"], true);
    recorder.start("c", 0)(true, 1000); // leaves the window
    recorder.start("c", 5000)(true, 6000); // latency 1000
    recorder.start("c", 6000)(false, 7000);

    const window = recorder.window(WINDOW_MS + 2000);

    expect(window.spanMs).toBe(WINDOW_MS);
    expect(window.rps).toBe((2 / WINDOW_MS) * 1000);
    expect(window.errorRate).toBe(0.5);
    expect(window.latencyMs.p50).toBe(1000); // failures do not count toward latency
  });

  it("shrinks to the elapsed time early in the run, and is empty before any request finishes", () => {
    const recorder = new Recorder(["c"], true);

    expect(recorder.window(0)).toEqual({ spanMs: 0, rps: 0, errorRate: 0, latencyMs: { p50: 0, p95: 0, p99: 0 } });
    expect(recorder.window(1000).spanMs).toBe(1000);
  });
});

describe("Recorder at volume", () => {
  it("keeps every latency past any initial capacity, exactly", () => {
    const recorder = new Recorder(["a", "b"], true);
    for (let i = 1; i <= 5000; i++) recorder.start(i % 2 === 0 ? "a" : "b", 0)(true, i); // latency i

    const { latencyMs, latencyMsByClass } = recorder.result(5000);

    expect(latencyMs.mean).toBe(2500.5);
    expect(latencyMs.p50).toBe(2501); // sorted index floor(0.5 * 5000) = 2500
    expect(latencyMs.p99).toBe(4951);
    expect(latencyMsByClass.a!.p50).toBe(2502); // even latencies 2..5000, index 1250
    expect(latencyMsByClass.b!.p50).toBe(2501); // odd latencies 1..4999, index 1250
  });

  it("windows a long steady stream, forgetting what left it", () => {
    const recorder = new Recorder(["c"], false);
    const perSecond = 2000;
    // 30 simulated seconds, one request finishing every 0.5 ms; latency is the second it finishes in.
    for (let i = 1; i <= 30 * perSecond; i++) {
      const at = i / 2;
      recorder.start("c", at - Math.floor(at / 1000))(i % 4 !== 0, at);
    }

    const window = recorder.window(30_000);

    expect(window.spanMs).toBe(WINDOW_MS);
    expect(window.rps).toBe((10_001 / WINDOW_MS) * 1000); // finishes in [25000, 30000]: the edge stays in
    expect(window.errorRate).toBe(2501 / 10_001); // every 4th request fails; requests 50000..60000 include 2501
    expect(window.latencyMs.p50).toBe(27); // latency = whole second of finish; the median of 25..30 falls in 27
  });

  it("windows correctly after a quiet spell empties it", () => {
    const recorder = new Recorder(["c"], false);
    for (let i = 0; i < 3000; i++) recorder.start("c", 100)(true, 200 + i / 100); // 3000 finishes by ~230 ms
    expect(recorder.window(300).rps).toBe((3000 / 300) * 1000);

    expect(recorder.window(60_000).rps).toBe(0);
    recorder.start("c", 60_000)(true, 60_010);
    expect(recorder.window(60_020).rps).toBe((1 / WINDOW_MS) * 1000);
  });
});
