import type { Component } from "@sysbox/schema";
import type { Behavior, BehaviorRequest, Counts, Decision, Held } from "./behavior";
import { HeadQueue } from "./head-queue";

export interface QueueParams {
  maxMessages: number;
  mode?: "sync" | "async";
  delivery?: "pull" | "push" | "fan-out";
}

/**
 * The only Component where requests wait. Async: acknowledges a producer once served, then holds
 * the message until a consumer can take it. Sync: holds the caller's request, which keeps waiting
 * for the consumer's answer.
 */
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
      push: (message) => {
        queue.messages.push(message);
        queue.maxDepth = Math.max(queue.maxDepth, queue.messages.size);
      },
      peek: () => queue.messages.peek(),
      shift: () => queue.messages.shift(),
    };
  }

  /** A sync Queue answers one caller, so fan-out has no meaning there: it delivers as pull. */
  get delivery() {
    const delivery = this.params.delivery ?? "pull";
    return this.params.mode === "sync" && delivery === "fan-out" ? "pull" : delivery;
  }

  route(): number {
    return 0;
  }

  admits(): boolean {
    return this.messages.size < this.params.maxMessages;
  }

  afterService(): Decision {
    return { kind: this.params.mode === "sync" ? "hold" : "store" };
  }

  reconfigure(component: Component): void {
    if (component.kind === "queue") this.params = component.params;
  }

  counts(): Counts {
    return {};
  }
}
