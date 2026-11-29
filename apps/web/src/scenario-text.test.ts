import { describe, expect, it } from "vitest";
import { BUNDLED_SCENARIOS } from "./scenarios";
import { localizeScenario } from "./scenario-text";

describe("localizeScenario", () => {
  it("leaves a Scenario as it is in English", () => {
    for (const scenario of BUNDLED_SCENARIOS) expect(localizeScenario(scenario, "en")).toBe(scenario);
  });

  it("translates the title, the story and every Objective description of the bundled Scenarios", () => {
    for (const scenario of BUNDLED_SCENARIOS) {
      const pt = localizeScenario(scenario, "pt-BR");
      expect(pt.title, scenario.id).not.toBe(scenario.title);
      expect(pt.description, scenario.id).not.toBe(scenario.description);
      scenario.objectives.forEach((objective, i) => {
        if (objective.description !== undefined) expect(pt.objectives[i]!.description, `${scenario.id}:${objective.id}`).not.toBe(objective.description);
      });
    }
  });

  it("keeps what the simulation reads", () => {
    const [scenario] = BUNDLED_SCENARIOS;
    const pt = localizeScenario(scenario!, "pt-BR");
    expect(pt.id).toBe(scenario!.id);
    expect(pt.design).toBe(scenario!.design);
    expect(pt.timeline).toBe(scenario!.timeline);
    expect(pt.objectives.map((o) => [o.id, o.kind])).toEqual(scenario!.objectives.map((o) => [o.id, o.kind]));
  });
});
