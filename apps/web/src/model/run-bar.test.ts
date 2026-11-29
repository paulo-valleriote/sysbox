import { describe, expect, it } from "vitest";
import { MAX_TOTAL_RPS } from "@sysbox/schema";
import { errorSeverity, formatClock, formatPressure, totalRate } from "./run-bar";

describe("run bar clock", () => {
  it("shows simulated time as mm:ss, dropping the fraction of a second", () => {
    expect(formatClock(0)).toBe("00:00");
    expect(formatClock(999)).toBe("00:00");
    expect(formatClock(61_500)).toBe("01:01");
    expect(formatClock(600_000)).toBe("10:00");
  });

  it("labels Pressure briefly with a multiplication sign, one decimal", () => {
    expect(formatPressure(1)).toBe("1.0×");
    expect(formatPressure(2.5)).toBe("2.5×");
    expect(formatPressure(0)).toBe("0.0×");
  });

  it("totals the Clients' rate times Pressure, never above the engine limit", () => {
    expect(totalRate(80, 1)).toBe(80);
    expect(totalRate(80, 2.5)).toBe(200);
    expect(totalRate(80, 0)).toBe(0);
    expect(totalRate(MAX_TOTAL_RPS, 10)).toBe(MAX_TOTAL_RPS);
  });

  it("colors the error rate: none is fine, up to 1% is a warning, above is bad", () => {
    expect(errorSeverity(0)).toBe("ok");
    expect(errorSeverity(0.004)).toBe("warn");
    expect(errorSeverity(0.01)).toBe("warn");
    expect(errorSeverity(0.0101)).toBe("bad");
    expect(errorSeverity(1)).toBe("bad");
  });
});
