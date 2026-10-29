import type { Component } from "@sysbox/schema";
import { CacheBehavior } from "./cache-behavior";
import { DatabaseBehavior } from "./database-behavior";
import { LimitedBehavior } from "./limited-behavior";
import { QueueBehavior } from "./queue-behavior";
import { ServerlessBehavior } from "./serverless-behavior";

/** What a Component's behavior needs to know about a request. */
export interface BehaviorRequest {
  key: number | undefined;
  write: boolean;
}

/** What happens to a request once a Component has served it. */
export type Decision =
  /** Send it downstream; `onAnswered` runs, with the time, if downstream answers ok. */
  | { kind: "forward"; onAnswered?: (now: number) => void }
  /** The Component answered it itself. */
  | { kind: "answer" }
  /** The Component acknowledged it and holds it for its consumers. */
  | { kind: "store" }
  /** The Component holds it for its consumers and the caller keeps waiting for the answer. */
  | { kind: "hold" };

/** Messages a Component holds for later delivery, oldest first. */
export interface Held<R> {
  readonly size: number;
  readonly capacity: number;
  /** Most messages held at once. */
  readonly maxDepth: number;
  push(message: R): void;
  peek(): R | undefined;
  shift(): R | undefined;
}

export interface Counts {
  /** Cache only: lookups answered from the cache, and lookups that went downstream. */
  hits?: number;
  misses?: number;
  /** Database only: reads served by a replica that had not yet applied a recent write. */
  staleReads?: number;
  /** Serverless Function only: requests that waited for a cold container. */
  coldStarts?: number;
}

/**
 * What sets a kind of Component apart. The engine owns servers, queues and edges; a behavior
 * decides which lane serves a request, whether it is admitted, and what follows service.
 */
export interface Behavior<R extends BehaviorRequest = BehaviorRequest> {
  /** Lanes (server pools) the Component runs: a Database has its primary plus read replicas. */
  readonly laneCount: number;
  /** Index of the lane that serves the request; lane 0 is the primary. */
  route(req: R): number;
  /** False when the Component turns the request away before it reaches a lane. */
  admits(now: number): boolean;
  /** Queue only: how held messages reach consumers (default pull). */
  readonly delivery?: "pull" | "push" | "fan-out";
  /** Extra wait before a request starts on a server, given how many servers are busy with it. */
  serviceDelayMs?(busy: number, now: number): number;
  afterService(req: R, lane: number, now: number): Decision;
  /** Takes in changed parameters from `now` on. */
  reconfigure(component: Component): void;
  counts(): Counts;
  readonly held: Held<R>;
}

const nothingHeld: Held<never> = { size: 0, capacity: 0, maxDepth: 0, push: () => {}, peek: () => undefined, shift: () => undefined };

/** A Component with nothing special: serves a request, then sends it on. */
class PlainBehavior<R extends BehaviorRequest> implements Behavior<R> {
  readonly laneCount = 1;
  readonly held: Held<R> = nothingHeld;
  route = () => 0;
  admits = () => true;
  afterService = (): Decision => ({ kind: "forward" });
  reconfigure = () => {};
  counts = (): Counts => ({});
}

/** The behavior for a Component's kind. */
export function createBehavior<R extends BehaviorRequest>(component: Component): Behavior<R> {
  switch (component.kind) {
    case "cache":
    case "cdn":
      return new CacheBehavior<R>(component.params);
    case "database":
      return new DatabaseBehavior<R>(component.params);
    case "queue":
      return new QueueBehavior<R>(component.params);
    case "waf":
    case "api-gateway":
    case "external-api":
      return new LimitedBehavior<R>(component.params.rateLimitRps);
    case "serverless-function":
      return new ServerlessBehavior<R>(component.params);
    default:
      return new PlainBehavior<R>();
  }
}
