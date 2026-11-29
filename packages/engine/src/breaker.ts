import type { Edge } from "@sysbox/schema";

type BreakerConfig = NonNullable<Edge["breaker"]>;

/**
 * Closed: calls go through and the last `minRequests` outcomes are watched. Open: calls fail
 * at once for `openMs`. Then half-open: one probe call goes through; its outcome closes the
 * breaker or opens it again.
 */
export class CircuitBreaker {
  private outcomes: boolean[] = [];
  private openUntil = -Infinity;
  private probing = false;
  private probedAt = -Infinity;
  private isOpen = false;

  constructor(private config: BreakerConfig) {}

  /** Whether a call may go through now. */
  allow(now: number): boolean {
    if (!this.isOpen) return true;
    if (now < this.openUntil) return false;
    // a probe that never answers (lost, no timeout) counts as failed after another open period
    if (this.probing && now - this.probedAt < this.config.openMs) return false;
    this.probing = true;
    this.probedAt = now;
    return true;
  }

  /** Outcome of a call that `allow` let through. */
  record(ok: boolean, now: number): void {
    if (this.probing) {
      this.probing = false;
      if (ok) this.close();
      else this.openUntil = now + this.config.openMs;
      return;
    }
    if (this.isOpen) return; // a call from before it opened, finishing late
    this.outcomes.push(ok);
    if (this.outcomes.length > this.config.minRequests) this.outcomes.shift();
    if (this.outcomes.length < this.config.minRequests) return;
    const failures = this.outcomes.filter((o) => !o).length;
    if (failures / this.outcomes.length >= this.config.failureRatio) {
      this.isOpen = true;
      this.openUntil = now + this.config.openMs;
    }
  }

  private close() {
    this.isOpen = false;
    this.outcomes = [];
  }
}
