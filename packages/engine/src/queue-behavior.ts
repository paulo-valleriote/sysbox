import type { Component } from "@sysbox/schema";
import type { Behavior, BehaviorRequest, Counts, Decision, Held } from "./behavior";
import { HeadQueue } from "./head-queue";

export interface QueueParams {
  maxMessages: number;
  delivery?: "pull" | "push" | "fan-out";
}

/** Acknowledges a message once served, then holds it until a consumer can take it. */
export class QueueBehavior<R extends BehaviorRequest = BehaviorRequest> implements Behavior<R> {
  readonly laneCount = 1;
  private messages = new HeadQueue<R>();
  private maxDepth = 0;

  /** A live view: it keeps reflecting the queue after the engine holds on to it. */
  readonly held: Held<R>;

  constructor(private params: QueueParams) {
    const queue = this;
    this.held = {
      get size() {
        return queue.messages.size;
      },
      get capacity() {
        return queue.params.maxMessages;
      },
      get maxDepth() {
        return queue.maxDepth;
      },
      peek: () => queue.messages.peek(),
      shift: () => queue.messages.shift(),
    };
  }

  get delivery() {
    return this.params.delivery ?? "pull";
  }

  route(): number {
    return 0;
  }

  admits(): boolean {
    return this.messages.size < this.params.maxMessages;
  }

  afterService(req: R, _lane: number, _now: number): Decision {
    this.messages.push(req);
    this.maxDepth = Math.max(this.maxDepth, this.messages.size);
    return { kind: "store" };
  }

  reconfigure(component: Component): void {
    if (component.kind === "queue") this.params = component.params;
  }

  counts(): Counts {
    return {};
  }
}
