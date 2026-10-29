import type { Component } from "@sysbox/schema";
import type { Behavior, BehaviorRequest, Counts, Decision, Held } from "./behavior";

export interface ServerlessParams {
  coldStartMs: number;
  idleMs: number;
}

const nothingHeld: Held<never> = { size: 0, capacity: 0, maxDepth: 0, push: () => {}, peek: () => undefined, shift: () => undefined };

/**
 * Containers start cold: a request that needs one more container than are warm waits for the
 * cold start. Every container goes cold again after `idleMs` with no request at all.
 */
export class ServerlessBehavior<R extends BehaviorRequest = BehaviorRequest> implements Behavior<R> {
  readonly laneCount = 1;
  readonly held: Held<R> = nothingHeld;
  private warm = 0;
  private lastRequestAt = -Infinity;
  private coldStarts = 0;

  constructor(private params: ServerlessParams) {}

  route = () => 0;
  admits = () => true;
  afterService = (): Decision => ({ kind: "forward" });

  serviceDelayMs(busy: number, now: number): number {
    if (now - this.lastRequestAt > this.params.idleMs) this.warm = 0;
    this.lastRequestAt = now;
    if (busy <= this.warm) return 0;
    this.warm = busy;
    this.coldStarts++;
    return this.params.coldStartMs;
  }

  reconfigure(component: Component): void {
    if (component.kind === "serverless-function") this.params = component.params;
  }

  counts(): Counts {
    return { coldStarts: this.coldStarts };
  }
}
