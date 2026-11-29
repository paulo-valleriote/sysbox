import type { Design, Timeline } from "@sysbox/schema";
import { describe, expect, it } from "vitest";
import { clientRatesAt } from "./client-rates";

const client = (id: string, rps: number) => ({ id, kind: "client", params: { rps } });
const design = { components: [client("a", 100), client("b", 50), { id: "svc", kind: "service", params: {} }] } as unknown as Design;
const timeline = (events: object[]) => ({ durationMs: 60_000, events }) as unknown as Timeline;

describe("clientRatesAt", () => {
  it("starts from the Design's rates", () => {
    expect(clientRatesAt(design, undefined, 0, 1)).toEqual({ a: 100, b: 50 });
  });

  it("scales by Pressure when there is no Timeline", () => {
    expect(clientRatesAt(design, undefined, 0, 2)).toEqual({ a: 200, b: 100 });
  });

  it("follows the Timeline's rate changes up to now", () => {
    const events = timeline([
      { atMs: 10_000, action: { kind: "set-rate", rps: 1500 } },
      { atMs: 30_000, action: { kind: "set-rate", client: "a", rps: 10 } },
    ]);
    expect(clientRatesAt(design, events, 9_999, 1)).toEqual({ a: 100, b: 50 });
    expect(clientRatesAt(design, events, 10_000, 1)).toEqual({ a: 1500, b: 1500 });
    expect(clientRatesAt(design, events, 40_000, 1)).toEqual({ a: 10, b: 1500 });
  });

  it("ignores Faults", () => {
    const events = timeline([{ atMs: 1, action: { kind: "fault", fault: { kind: "partition", target: "svc" } } }]);
    expect(clientRatesAt(design, events, 5, 1)).toEqual({ a: 100, b: 50 });
  });
});
