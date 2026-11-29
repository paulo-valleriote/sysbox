import { MAX_TOTAL_RPS } from "@sysbox/schema";

/** Simulated time as mm:ss. */
export function formatClock(ms: number): string {
  const total = Math.floor(ms / 1000);
  return `${String(Math.floor(total / 60)).padStart(2, "0")}:${String(total % 60).padStart(2, "0")}`;
}

export function formatPressure(pressure: number): string {
  return `${pressure.toFixed(1)}×`;
}

/** What the Clients send together at this Pressure, capped at what the engine accepts. */
export function totalRate(clientRps: number, pressure: number): number {
  return Math.min(Math.round(clientRps * pressure), MAX_TOTAL_RPS);
}

export type Severity = "ok" | "warn" | "bad";

/** How worried the Errors figure should look; `rate` is a fraction, 0 to 1. */
export function errorSeverity(rate: number): Severity {
  if (rate === 0) return "ok";
  return rate > 0.01 ? "bad" : "warn";
}
