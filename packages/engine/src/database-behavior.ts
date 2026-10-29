import type { Component } from "@sysbox/schema";
import type { Behavior, BehaviorRequest, Counts, Decision, Held } from "./behavior";

export interface DatabaseParams {
  readReplicas: number;
  replicaLagMs: number;
}

const nothingHeld: Held<never> = { size: 0, capacity: 0, maxDepth: 0, push: () => {}, peek: () => undefined, shift: () => undefined };

/**
 * Writes go to the primary (lane 0); reads rotate over the primary and the read replicas
 * (lanes 1..n). A replica serves stale data for `replicaLagMs` after a write.
 */
export class DatabaseBehavior<R extends BehaviorRequest = BehaviorRequest> implements Behavior<R> {
  readonly held: Held<R> = nothingHeld;
  private lastWriteAt = -Infinity;
  private nextRead = 0;
  private staleReads = 0;

  constructor(private params: DatabaseParams) {}

  get laneCount(): number {
    return 1 + this.params.readReplicas;
  }

  route(req: R): number {
    if (req.write || this.params.readReplicas === 0) return 0;
    return this.nextRead++ % this.laneCount;
  }

  admits(): boolean {
    return true;
  }

  afterService(req: R, lane: number, now: number): Decision {
    if (req.write) this.lastWriteAt = now;
    else if (lane > 0 && now - this.lastWriteAt < this.params.replicaLagMs) this.staleReads++;
    return { kind: "forward" };
  }

  reconfigure(component: Component): void {
    if (component.kind === "database") this.params = component.params;
  }

  counts(): Counts {
    return { staleReads: this.staleReads };
  }
}
