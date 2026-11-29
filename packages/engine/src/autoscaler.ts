import type { Component } from "@sysbox/schema";

type Autoscale = NonNullable<Extract<Component, { params: { autoscale?: unknown } }>["params"]["autoscale"]>;

/** How often the autoscaler looks at utilization, in ms of simulated time. */
export const AUTOSCALE_CHECK_MS = 5000;

/** What a Component's servers did since the last check. */
export interface Usage {
  /** Server-time spent busy and server-time available, accumulated since the start. */
  busyArea: number;
  serverArea: number;
}

/**
 * Decides how many instances a Component should run: enough to bring utilization (over the
 * time since the last check) to its target, within bounds. Growing is immediate; shrinking
 * waits for the cooldown after the last change.
 */
export class Autoscaler {
  private last: Usage = { busyArea: 0, serverArea: 0 };
  private lastChangeAt = -Infinity;

  /** The instance count to run from `now` on (unchanged when the answer is `instances`). */
  decide(now: number, instances: number, autoscale: Autoscale, usage: Usage): number {
    const span = usage.serverArea - this.last.serverArea;
    const utilization = span > 0 ? (usage.busyArea - this.last.busyArea) / span : 0;
    this.last = usage;
    const wanted = Math.ceil((instances * utilization) / autoscale.targetUtilization);
    const target = Math.min(autoscale.maxInstances, Math.max(autoscale.minInstances, wanted));
    if (target === instances || (target < instances && now - this.lastChangeAt < autoscale.cooldownMs)) return instances;
    this.lastChangeAt = now;
    return target;
  }
}
