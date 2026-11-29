/** Holds the last value shown and only replaces it once `intervalMs` has passed, so readouts do not flicker. */
export class Throttle<T> {
  private shown: T | undefined;
  private shownAt = Number.NEGATIVE_INFINITY;

  constructor(private readonly intervalMs: number) {}

  update(value: T, now: number): T {
    if (now - this.shownAt >= this.intervalMs) {
      this.shown = value;
      this.shownAt = now;
    }
    return this.shown as T;
  }

  reset(): void {
    this.shownAt = Number.NEGATIVE_INFINITY;
  }
}
