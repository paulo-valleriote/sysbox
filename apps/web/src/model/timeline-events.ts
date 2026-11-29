import type { Timeline } from "@sysbox/schema";
import type { MessageKey } from "../i18n";

/** One thing the Timeline does, ready to be written out with `t(key, params)`. */
export interface TimelineEntry {
  atMs: number;
  key: MessageKey;
  params: Record<string, string | number>;
  /** How long a Fault lasts; omitted for a rate change or a Fault that lasts to the end. */
  lastsMs?: number;
}

/** What the Timeline of a Scenario does, in time order. */
export function describeTimeline(timeline: Timeline): TimelineEntry[] {
  const entries = timeline.events.map(({ atMs, action }): TimelineEntry => {
    if (action.kind === "set-rate") {
      return action.client === undefined
        ? { atMs, key: "timeline.setRate", params: { rps: action.rps } }
        : { atMs, key: "timeline.setRateClient", params: { rps: action.rps, client: action.client } };
    }
    const { fault } = action;
    const lasts = action.durationMs === undefined ? {} : { lastsMs: action.durationMs };
    const percent = (ratio: number) => Math.round(ratio * 100);
    switch (fault.kind) {
      case "kill-instances":
        return { atMs, key: "timeline.fault.kill-instances", params: { target: fault.target, count: fault.count }, ...lasts };
      case "slow-down":
        return { atMs, key: "timeline.fault.slow-down", params: { target: fault.target, factor: fault.factor }, ...lasts };
      case "error-rate":
        return { atMs, key: "timeline.fault.error-rate", params: { target: fault.target, percent: percent(fault.ratio) }, ...lasts };
      case "network-latency":
        return { atMs, key: "timeline.fault.network-latency", params: { target: fault.target, addedMs: fault.addedMs, percent: percent(fault.lossRatio) }, ...lasts };
      case "partition":
        return { atMs, key: "timeline.fault.partition", params: { target: fault.target }, ...lasts };
      case "saturate":
        return { atMs, key: "timeline.fault.saturate", params: { target: fault.target, percent: percent(fault.ratio) }, ...lasts };
    }
  });
  return entries.sort((a, b) => a.atMs - b.atMs);
}
