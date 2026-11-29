/** Token bucket: lets `rps` requests through per second, with up to one second of burst. */
export class RateLimiter {
  private tokens: number;
  private lastAt = 0;

  constructor(private rps: number) {
    this.tokens = Math.max(1, rps);
  }

  /** Takes a token if there is one. */
  tryTake(now: number): boolean {
    const burst = Math.max(1, this.rps);
    this.tokens = Math.min(burst, this.tokens + ((now - this.lastAt) / 1000) * this.rps);
    this.lastAt = now;
    if (this.tokens < 1) return false;
    this.tokens--;
    return true;
  }

  setRate(rps: number) {
    this.rps = rps;
  }
}
