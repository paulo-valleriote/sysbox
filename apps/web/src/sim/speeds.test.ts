import { describe, expect, it } from "vitest";
import { DEFAULT_SPEED, SCENARIO_SPEED_PRESETS, SPEEDS, SPEED_PRESETS } from "./speeds";

describe("speeds", () => {
  it("offers slow-motion speeds below 0.25x, in ascending order", () => {
    expect(SPEEDS.slice(0, 2)).toEqual([0.05, 0.1]);
    expect([...SPEEDS].sort((a, b) => a - b)).toEqual([...SPEEDS]);
  });

  it("opens at half speed, which the slider can show", () => {
    expect(DEFAULT_SPEED).toBe(0.5);
    expect(SPEEDS).toContain(DEFAULT_SPEED);
  });

  it("shows four everyday speeds in the header, each one the simulation accepts, with the default among them", () => {
    expect(SPEED_PRESETS).toEqual([0.25, 0.5, 1, 2]);
    for (const speed of SPEED_PRESETS) expect(SPEEDS).toContain(speed);
    expect(SPEED_PRESETS).toContain(DEFAULT_SPEED);
  });

  it("offers faster ones on a Scenario, whose Timeline lasts minutes, still with the default among them", () => {
    expect(SCENARIO_SPEED_PRESETS).toEqual([0.5, 1, 5, 10]);
    for (const speed of SCENARIO_SPEED_PRESETS) expect(SPEEDS).toContain(speed);
    expect(SCENARIO_SPEED_PRESETS).toContain(DEFAULT_SPEED);
  });
});
