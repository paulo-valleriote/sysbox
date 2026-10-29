import { evaluate } from "@sysbox/engine";
import { designSchema, parseScenario, type Design, type DesignInput } from "@sysbox/schema";
import { describe, expect, it } from "vitest";
import { PlaygroundRunner } from "./runner";

/** client --> api (--> db); with `maxMessages`, a Queue sits between the client and the api. */
const design = (over: { rps?: number; instances?: number; extra?: boolean; maxMessages?: number } = {}): Design =>
  designSchema.parse({
    components: [
      { id: "client", kind: "client", params: { rps: over.rps ?? 50 } },
      ...(over.maxMessages !== undefined
        ? [{ id: "line", kind: "queue" as const, params: { maxMessages: over.maxMessages, concurrency: 100, serviceTime: { meanMs: 1 } } }]
        : []),
      {
        id: "api",
        kind: "service",
        params: { instances: over.instances ?? 1, concurrency: over.maxMessages !== undefined ? 4 : 40, serviceTime: { meanMs: 10 } },
      },
      ...(over.extra ? [{ id: "db", kind: "database" as const, params: { concurrency: 40, serviceTime: { meanMs: 5 } } }] : []),
    ],
    edges: [
      ...(over.maxMessages !== undefined
        ? [
            { id: "e0", from: "client", to: "line" },
            { id: "e1", from: "line", to: "api" },
          ]
        : [{ id: "e1", from: "client", to: "api" }]),
      ...(over.extra ? [{ id: "e2", from: "api", to: "db" }] : []),
    ],
  } satisfies DesignInput);

describe("PlaygroundRunner", () => {
  it("starts paused and advances simulated time by wall time x speed once playing", () => {
    const runner = new PlaygroundRunner(design());
    expect(runner.tick(1000).snapshot.now).toBe(0);

    runner.play();
    expect(runner.tick(100).snapshot.now).toBe(100);
    runner.setSpeed(5);
    expect(runner.tick(100).snapshot.now).toBe(600);

    runner.pause();
    expect(runner.tick(1000).snapshot.now).toBe(600);
  });

  it("steps 100ms of simulated time while paused, whatever the speed", () => {
    const runner = new PlaygroundRunner(design());
    runner.setSpeed(0.05);
    expect(runner.step().snapshot.now).toBe(100);
    expect(runner.step().snapshot.now).toBe(200);
    expect(runner.playing).toBe(false);
  });

  describe("pause on events", () => {
    const overloaded = () => new PlaygroundRunner(design({ rps: 2000, maxMessages: 10 }), { seed: 3 });
    const playUntilPaused = (runner: PlaygroundRunner) => {
      for (let i = 0; i < 50; i++) {
        const frame = runner.tick(100);
        if (!runner.playing) return frame;
      }
      return undefined;
    };

    it("does nothing unless switched on", () => {
      const runner = overloaded();
      runner.play();
      expect(playUntilPaused(runner)).toBeUndefined();
      expect(runner.playing).toBe(true);
    });

    it("pauses on the first failure and on a queue nearing capacity, naming each", () => {
      const runner = overloaded();
      runner.pauseOnEvents = true;
      runner.play();
      const frame = playUntilPaused(runner)!;
      expect(runner.playing).toBe(false);
      expect(frame.events).toContain("first-failure");
      expect(frame.events).toContain("queue-pressure");
    });

    it("reports each kind only once, so resuming is not interrupted again", () => {
      const runner = overloaded();
      runner.pauseOnEvents = true;
      runner.play();
      playUntilPaused(runner);
      runner.play();
      expect(playUntilPaused(runner)).toBeUndefined();
      expect(runner.playing).toBe(true);
    });

    it("stays quiet for a healthy design and re-arms after a reset", () => {
      const healthy = new PlaygroundRunner(design({ rps: 5 }), { seed: 3 });
      healthy.pauseOnEvents = true;
      healthy.play();
      expect(playUntilPaused(healthy)).toBeUndefined();

      const runner = overloaded();
      runner.pauseOnEvents = true;
      runner.play();
      playUntilPaused(runner);
      runner.reset();
      runner.play();
      expect(playUntilPaused(runner)?.events).toContain("first-failure");
    });
  });

  it("rejects a speed that is not positive", () => {
    const runner = new PlaygroundRunner(design());
    expect(() => runner.setSpeed(0)).toThrow();
    expect(() => runner.setSpeed(-1)).toThrow();
  });

  it("reports the Clients' rate scaled by Pressure", () => {
    const runner = new PlaygroundRunner(design({ rps: 100 }));
    runner.setPressure(3);
    expect(runner.tick(0).clientRps).toEqual({ client: 300 });
  });

  it("applies the Pressure multiplier to the request rate", () => {
    const generatedAfter = (pressure: number) => {
      const runner = new PlaygroundRunner(design({ rps: 100 }), { seed: 1 });
      runner.setPressure(pressure);
      runner.setSpeed(10);
      runner.play();
      let frame = runner.tick(0);
      for (let i = 0; i < 20; i++) frame = runner.tick(100); // 20s simulated
      return frame.snapshot.requests.generated;
    };
    const base = generatedAfter(1);
    expect(generatedAfter(3)).toBeGreaterThan(base * 2.7);
    expect(generatedAfter(3)).toBeLessThan(base * 3.3);
  });

  it("falls behind instead of freezing when the work budget runs out", () => {
    let wall = 0;
    // Every clock read costs 10ms of "work", so a 25ms budget allows a few steps only.
    const runner = new PlaygroundRunner(design(), { stepMs: 100, budgetMs: 25, clock: () => (wall += 10) });
    runner.play();
    const slow = runner.tick(1000);
    expect(slow.behind).toBe(true);
    expect(slow.snapshot.now).toBeGreaterThan(0);
    expect(slow.snapshot.now).toBeLessThan(1000);

    // The rest of that wall time is dropped: a small tick advances by its own size only.
    const before = slow.snapshot.now;
    const next = runner.tick(50);
    expect(next.snapshot.now - before).toBeLessThanOrEqual(50);
    expect(next.behind).toBe(false);
  });

  it("adjusts live when only parameters changed and keeps the clock", () => {
    const runner = new PlaygroundRunner(design({ instances: 1 }));
    runner.play();
    runner.tick(5000);
    expect(runner.updateDesign(design({ instances: 3, rps: 200 }))).toBe("live");
    const frame = runner.tick(1000);
    expect(frame.snapshot.now).toBe(6000);
    expect(frame.snapshot.components.api!.servers).toBe(120); // 3 instances x 40 slots
  });

  it("restarts from zero when the structure changed, keeping speed, Pressure and play state", () => {
    const runner = new PlaygroundRunner(design());
    runner.setSpeed(4);
    runner.setPressure(2);
    runner.play();
    runner.tick(1000);
    expect(runner.updateDesign(design({ extra: true }))).toBe("restart");
    const frame = runner.tick(100);
    expect(frame.snapshot.now).toBe(400);
    expect(frame.snapshot.components.db).toBeDefined();
    expect(runner.speed).toBe(4);
    expect(runner.pressure).toBe(2);
    expect(runner.playing).toBe(true);
  });

  it("replays identically after reset", () => {
    const runner = new PlaygroundRunner(design({ rps: 100 }), { seed: 7 });
    runner.play();
    runner.setSpeed(10);
    const first = runner.tick(1000).snapshot;
    runner.reset();
    expect(runner.tick(0).snapshot.now).toBe(0);
    runner.play();
    expect(runner.tick(1000).snapshot).toEqual(first);
  });

  it("samples traces so that animation stays light however fast the traffic", () => {
    const traced = (rps: number) => {
      const runner = new PlaygroundRunner(design({ rps }), { seed: 2 });
      runner.play();
      let hops = 0;
      for (let i = 0; i < 20; i++) hops += runner.tick(100).trace.filter((e) => e.kind === "hop").length;
      return hops;
    };
    expect(traced(10)).toBeGreaterThan(5); // quiet systems still show traffic
    expect(traced(5000)).toBeLessThan(40); // ~ 8 particles per wall second (2s run), with slack
  });

  it("restarts with a new request mix and keeps the other settings", () => {
    const runner = new PlaygroundRunner(design({ extra: true }), { seed: 1 });
    runner.setSpeed(10);
    runner.play();
    runner.tick(1000);
    runner.setRequestClasses([{ id: "save", share: 1, write: true }]);
    const frame = runner.tick(100);
    expect(frame.snapshot.now).toBe(1000); // restarted, then 100ms x 10
    expect(runner.speed).toBe(10);
    expect(runner.playing).toBe(true);
  });

  it("weighs requests for the heaviest load the Pressure slider can ask, so raising it stays fast", () => {
    expect(new PlaygroundRunner(design({ rps: 50 })).weight).toBe(1);
    // 4000 rps x 10 (slider maximum) = 40k rps: two real requests per simulated one
    expect(new PlaygroundRunner(design({ rps: 4000 })).weight).toBe(2);
  });
});

describe("PlaygroundRunner on a Scenario", () => {
  const exp = (meanMs: number) => ({ meanMs, distribution: "exponential" as const });
  const scenario = () => {
    const parsed = parseScenario({
      id: "s",
      title: "S",
      description: "",
      requestClasses: [{ id: "read", share: 1 }],
      availableComponents: ["service"],
      design: {
        components: [
          { id: "client", kind: "client", params: { rps: 40 } },
          { id: "api", kind: "service", params: { instances: 2, concurrency: 4, serviceTime: exp(10) } },
        ],
        edges: [{ id: "e1", from: "client", to: "api" }],
      },
      timeline: { durationMs: 20_000, events: [{ atMs: 8_000, action: { kind: "set-rate", rps: 120 } }] },
      objectives: [
        { id: "fast", kind: "latency-p99", maxMs: 200, class: "read" },
        { id: "up", kind: "availability", minRatio: 0.9 },
      ],
    });
    if (!parsed.ok) throw new Error(JSON.stringify(parsed.issues));
    return parsed.scenario;
  };
  const onScenario = () => {
    const s = scenario();
    const runner = new PlaygroundRunner(designSchema.parse(s.design));
    runner.setScenario(s);
    return { s, runner };
  };

  it("reports the rate the Timeline asks of each Client right now", () => {
    const { runner } = onScenario();
    runner.play();
    runner.setSpeed(50);
    expect(runner.tick(100).clientRps).toEqual({ client: 40 }); // 5 s
    expect(runner.tick(100).clientRps).toEqual({ client: 120 }); // 10 s
  });

  it("replays the Timeline, whatever the Pressure, and stops when it ends", () => {
    const { runner } = onScenario();
    runner.setPressure(10);
    runner.play();
    runner.setSpeed(50);
    const early = runner.tick(100); // 5 s of simulated time
    expect(early.snapshot.now).toBe(5_000);
    expect(early.snapshot.requests.generated).toBeLessThan(5 * 40 * 1.5); // 40 rps, not 400
    let last = early;
    for (let i = 0; i < 20 && runner.playing; i++) last = runner.tick(100);
    expect(last.snapshot.now).toBe(20_000);
    expect(last.finished).toBe(true);
    expect(runner.playing).toBe(false);
    expect(runner.tick(100).snapshot.now).toBe(20_000);
  });

  it("reports the Objectives so far, and at the end the ones Evaluation reports", () => {
    const { s, runner } = onScenario();
    expect(runner.tick(0).timeline?.durationMs).toBe(20_000);
    runner.play();
    runner.setSpeed(50);
    let frame = runner.tick(100);
    expect(frame.timeline?.objectives.map((o) => o.id)).toEqual(["fast", "up"]);
    for (let i = 0; i < 20 && runner.playing; i++) frame = runner.tick(100);
    expect(frame.timeline?.objectives).toEqual(evaluate(s).objectives);
  });

  it("plays the Timeline again from the start when asked to play after it ended", () => {
    const { runner } = onScenario();
    runner.play();
    runner.setSpeed(50);
    for (let i = 0; i < 20 && runner.playing; i++) runner.tick(100);
    expect(runner.playing).toBe(false);
    expect(runner.play()).toBe("restarted");
    expect(runner.tick(0).snapshot.now).toBe(0);
    expect(runner.tick(100).snapshot.now).toBe(5_000);
  });

  it("starts over when the Design is edited, even only a parameter", () => {
    const { s, runner } = onScenario();
    runner.play();
    runner.setSpeed(50);
    expect(runner.tick(100).snapshot.now).toBe(5_000);
    const edited = designSchema.parse({ ...s.design, components: s.design.components.map((c) => (c.id === "api" ? { ...c, params: { ...c.params, instances: 3 } } : c)) });
    expect(runner.updateDesign(edited)).toBe("restart");
    expect(runner.tick(0).snapshot.now).toBe(0);
  });

  it("goes back to the free Playground when the Scenario is taken away", () => {
    const { runner } = onScenario();
    runner.setScenario(null);
    runner.play();
    runner.setPressure(2);
    const frame = runner.tick(1000);
    expect(frame.timeline).toBeUndefined();
    expect(frame.snapshot.requests.generated).toBeGreaterThan(40);
  });
});
