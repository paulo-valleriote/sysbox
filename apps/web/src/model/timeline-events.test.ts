import { parseScenario } from "@sysbox/schema";
import { describe, expect, it } from "vitest";
import { BUNDLED_SCENARIOS } from "../scenarios";
import { describeTimeline } from "./timeline-events";

const timeline = (events: unknown[]) => {
  const parsed = parseScenario({
    id: "s",
    title: "S",
    description: "",
    requestClasses: [{ id: "r", share: 1 }],
    availableComponents: ["service"],
    design: {
      components: [
        { id: "client", kind: "client", params: { rps: 10 } },
        { id: "api", kind: "service", params: { serviceTime: { meanMs: 10 } } },
      ],
      edges: [{ id: "e1", from: "client", to: "api" }],
    },
    timeline: { durationMs: 100_000, events },
    objectives: [{ id: "o", kind: "cost", maxPoints: 10 }],
  });
  if (!parsed.ok) throw new Error(JSON.stringify(parsed.issues));
  return parsed.scenario.timeline;
};

describe("describeTimeline", () => {
  it("lists rate changes and Faults in time order, with how long a Fault lasts", () => {
    const entries = describeTimeline(
      timeline([
        { atMs: 60_000, action: { kind: "inject-fault", durationMs: 30_000, fault: { id: "f", target: "api", kind: "kill-instances", count: 2 } } },
        { atMs: 20_000, action: { kind: "set-rate", rps: 500 } },
        { atMs: 30_000, action: { kind: "set-rate", rps: 800, client: "client" } },
      ]),
    );
    expect(entries.map((e) => [e.atMs, e.key])).toEqual([
      [20_000, "timeline.setRate"],
      [30_000, "timeline.setRateClient"],
      [60_000, "timeline.fault.kill-instances"],
    ]);
    expect(entries[0]!.params).toEqual({ rps: 500 });
    expect(entries[1]!.params).toEqual({ rps: 800, client: "client" });
    expect(entries[2]!).toMatchObject({ params: { target: "api", count: 2 }, lastsMs: 30_000 });
  });

  it("covers every kind of Fault the schema has", () => {
    const faults = [
      { kind: "kill-instances", count: 1 },
      { kind: "slow-down", factor: 3 },
      { kind: "error-rate", ratio: 0.25 },
      { kind: "network-latency", addedMs: 200, lossRatio: 0.1 },
      { kind: "partition" },
      { kind: "saturate", ratio: 0.5 },
    ];
    const entries = describeTimeline(
      timeline(faults.map((fault, i) => ({ atMs: i * 1000, action: { kind: "inject-fault", fault: { id: `f${i}`, target: "api", ...fault } } }))),
    );
    expect(entries.map((e) => e.key)).toEqual(faults.map((f) => `timeline.fault.${f.kind}`));
    expect(entries.every((e) => e.lastsMs === undefined)).toBe(true);
    expect(entries[2]!.params).toMatchObject({ percent: 25 });
    expect(entries[3]!.params).toMatchObject({ addedMs: 200, percent: 10 });
  });

  it("describes the bundled Scenarios", () => {
    for (const s of BUNDLED_SCENARIOS) expect(describeTimeline(s.timeline).length).toBe(s.timeline.events.length);
  });
});
