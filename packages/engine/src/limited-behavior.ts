import type { Component } from "@sysbox/schema";
import type { Behavior, BehaviorRequest, Counts, Decision, Held } from "./behavior";
import { RateLimiter } from "./rate-limiter";

const nothingHeld: Held<never> = { size: 0, capacity: 0, maxDepth: 0, push: () => {}, peek: () => undefined, shift: () => undefined };

/** A gateway-like Component: turns away what exceeds `rateLimitRps`, forwards the rest. */
export class LimitedBehavior<R extends BehaviorRequest = BehaviorRequest> implements Behavior<R> {
  readonly laneCount = 1;
  readonly held: Held<R> = nothingHeld;
  private limiter: RateLimiter | undefined;

  constructor(rateLimitRps: number | undefined) {
    this.limiter = rateLimitRps === undefined ? undefined : new RateLimiter(rateLimitRps);
  }

  route = () => 0;
  admits = (now: number) => this.limiter?.tryTake(now) ?? true;
  afterService = (): Decision => ({ kind: "forward" });
  counts = (): Counts => ({});

  reconfigure(component: Component): void {
    if (!("rateLimitRps" in component.params)) return;
    const rps = component.params.rateLimitRps;
    if (rps === undefined) this.limiter = undefined;
    else if (this.limiter === undefined) this.limiter = new RateLimiter(rps);
    else this.limiter.setRate(rps);
  }
}
