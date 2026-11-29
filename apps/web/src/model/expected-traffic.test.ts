import type { Scenario } from "@sysbox/schema";
import { describe, expect, it } from "vitest";
import { expectedTraffic } from "./expected-traffic";

const client = (id: string, rps: number) => ({ id, kind: "client" as const, params: { rps } });
const rate = (atMs: number, rps: number, clientId?: string) => ({
  atMs,
  action: { kind: "set-rate" as const, rps, ...(clientId === undefined ? {} : { client: clientId }) },
});

function make(clients: ReturnType<typeof client>[], events: ReturnType<typeof rate>[], shares: [string, number][] = [["read", 1]]): Scenario {
  return {
    id: "s",
    title: "S",
    description: "",
    requestClasses: shares.map(([id, share]) => ({ id, share })),
    design: { components: clients, edges: [] },
    timeline: { durationMs: 60_000, events },
  } as unknown as Scenario;
}

describe("expectedTraffic", () => {
  it("is flat without events", () => {
    expect(expectedTraffic(make([client("c", 100)], []))).toEqual([{ class: "read", fromRps: 100, peakRps: 100 }]);
  });

  it("peaks at a spike and a ramp", () => {
    const spike = make([client("c", 100)], [rate(10_000, 500), rate(20_000, 100)]);
    expect(expectedTraffic(spike)).toEqual([{ class: "read", fromRps: 100, peakRps: 500 }]);
    const ramp = make([client("c", 50)], [rate(10_000, 100), rate(20_000, 200), rate(30_000, 400)]);
    expect(expectedTraffic(ramp)[0]).toMatchObject({ fromRps: 50, peakRps: 400 });
  });

  it("treats an event at 0 as the start", () => {
    expect(expectedTraffic(make([client("c", 10)], [rate(0, 80)]))[0]).toMatchObject({ fromRps: 80, peakRps: 80 });
  });

  it("splits the total by class share", () => {
    const s = make([client("c", 100)], [rate(5_000, 200)], [["read", 0.8], ["write", 0.2]]);
    expect(expectedTraffic(s)).toEqual([
      { class: "read", fromRps: 80, peakRps: 160 },
      { class: "write", fromRps: 20, peakRps: 40 },
    ]);
  });

  it("sums Clients and applies per-Client and global rates like the engine", () => {
    const s = make([client("a", 100), client("b", 50)], [rate(1_000, 300, "a"), rate(2_000, 10), rate(3_000, 999, "ghost")]);
    // 150 -> 350 (peak) -> 20 (all set to 10) -> ghost ignored
    expect(expectedTraffic(s)[0]).toMatchObject({ fromRps: 150, peakRps: 350 });
  });

  it("ignores events after the Timeline ends and handles unordered events", () => {
    const s = make([client("c", 100)], [rate(90_000, 900), rate(30_000, 300), rate(10_000, 50)]);
    expect(expectedTraffic(s)[0]).toMatchObject({ fromRps: 100, peakRps: 300 });
  });

  it("is zero without traffic", () => {
    expect(expectedTraffic(make([], []))).toEqual([{ class: "read", fromRps: 0, peakRps: 0 }]);
  });
});
