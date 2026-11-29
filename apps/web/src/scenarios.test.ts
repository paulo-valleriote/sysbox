import { describe, expect, it } from "vitest";
import { BUNDLED_SCENARIOS, scenarioKinds } from "./scenarios";

describe("bundled scenarios", () => {
  it("ships the five scenarios with distinct ids", () => {
    expect(BUNDLED_SCENARIOS).toHaveLength(5);
    expect(new Set(BUNDLED_SCENARIOS.map((s) => s.id)).size).toBe(5);
  });
});

describe("scenarioKinds", () => {
  it("lists the available kinds and always allows Clients, once", () => {
    const [scenario] = BUNDLED_SCENARIOS;
    const kinds = scenarioKinds({ ...scenario!, availableComponents: ["service", "cache"] });
    expect(kinds).toEqual(["client", "service", "cache"]);
    expect(scenarioKinds({ ...scenario!, availableComponents: ["client", "service"] })).toEqual(["client", "service"]);
  });
});
