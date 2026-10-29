import { designSchema } from "@sysbox/schema";
import { describe, expect, it } from "vitest";
import { PlaygroundRunner } from "./sim/runner";
import { COACH_PRESSURE, STARTER_DESIGN } from "./starter";
import { TRAFFIC_PRESETS } from "./traffic";

function errorRateAfter(pressure: number, seconds: number): number {
  const runner = new PlaygroundRunner(designSchema.parse(STARTER_DESIGN), { requestClasses: TRAFFIC_PRESETS[0]!.classes });
  runner.setPressure(pressure);
  runner.setSpeed(1);
  runner.play();
  let errorRate = 0;
  for (let i = 0; i < seconds; i++) errorRate = runner.tick(1000).snapshot.window.errorRate;
  return errorRate;
}

describe("the starter Design", () => {
  it("holds at Pressure 1, so the Playground opens healthy", () => {
    expect(errorRateAfter(1, 20)).toBe(0);
  });

  it("fails at the Pressure the Playground suggests trying, so the suggestion pays off", () => {
    expect(errorRateAfter(COACH_PRESSURE, 20)).toBeGreaterThan(0);
  });
});
