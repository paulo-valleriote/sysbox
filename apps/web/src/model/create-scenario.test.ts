import { componentKindSchema, parseScenario } from "@sysbox/schema";
import { describe, expect, it } from "vitest";
import {
  buildPrompt,
  buildRepairPrompt,
  checkFeasibility,
  checkScenarioText,
  EXAMPLE_SCENARIO,
  feasibilityProblems,
  problemsOf,
} from "./create-scenario";

const valid = () => structuredClone(EXAMPLE_SCENARIO);

describe("the prompt", () => {
  it("shows an example that really is a valid, feasible Scenario", () => {
    const parsed = parseScenario(EXAMPLE_SCENARIO);
    expect(parsed.ok).toBe(true);
    if (parsed.ok) expect(checkFeasibility(parsed.scenario).status).toBe("feasible");
  });

  it("carries the idea and names every Component kind", () => {
    const prompt = buildPrompt("a ticketing site during a concert sale");
    expect(prompt).toContain("a ticketing site during a concert sale");
    for (const kind of componentKindSchema.options) expect(prompt).toContain(kind);
  });

  it("still asks for something when the idea is empty", () => {
    expect(buildPrompt("  ")).toContain("describe the system design challenge");
  });

  it("repair prompt repeats the answer and each problem", () => {
    const prompt = buildRepairPrompt("idea", '{"id": 1}', ["id: expected string", "title: required"]);
    expect(prompt).toContain('{"id": 1}');
    expect(prompt).toContain("- id: expected string");
    expect(prompt).toContain("- title: required");
  });
});

describe("checkScenarioText", () => {
  it("asks for text when there is none", () => {
    expect(checkScenarioText("   ").status).toBe("empty");
  });

  it("accepts a valid Scenario, also inside a code fence", () => {
    const json = JSON.stringify(valid());
    expect(checkScenarioText(json).status).toBe("valid");
    expect(checkScenarioText("Here you go:\n```json\n" + json + "\n```\nEnjoy!").status).toBe("valid");
  });

  it("reports text that is not JSON", () => {
    const check = checkScenarioText("{ nope");
    expect(check.status).toBe("invalid-json");
    expect(problemsOf(check)[0]).toMatch(/not valid JSON/);
  });

  it("reports schema problems with their paths", () => {
    const bad = valid();
    bad.requestClasses[0]!.share = 0.5;
    const check = checkScenarioText(JSON.stringify(bad));
    expect(check.status).toBe("invalid");
    expect(problemsOf(check).join("\n")).toMatch(/requestClasses.*sum to 1/);
  });
});

describe("checkFeasibility", () => {
  const scenario = () => {
    const check = checkScenarioText(JSON.stringify(valid()));
    if (check.status !== "valid") throw new Error("fixture");
    return check.scenario;
  };

  it("passes when the reference design meets every Objective", () => {
    expect(checkFeasibility(scenario())).toEqual({ status: "feasible" });
  });

  it("flags an Objective the reference design cannot meet", () => {
    const s = scenario();
    s.objectives.push({ id: "impossible", kind: "latency-p99", maxMs: 1 });
    const feasibility = checkFeasibility(s);
    expect(feasibility.status).toBe("infeasible");
    expect(feasibilityProblems(feasibility).join("\n")).toContain('"impossible"');
  });

  it("says so when there is no reference design", () => {
    const s = scenario();
    delete s.referenceDesign;
    expect(checkFeasibility(s).status).toBe("no-reference");
    expect(feasibilityProblems({ status: "no-reference" })[0]).toMatch(/referenceDesign/);
  });

  it("reports a Timeline that cannot run instead of throwing", () => {
    const s = scenario();
    s.design.components.push({ id: "c2", kind: "client", params: { rps: 1 } });
    s.referenceDesign!.components.push({ id: "c2", kind: "client", params: { rps: 1 } });
    s.timeline.events.push({ atMs: 1000, action: { kind: "set-rate", rps: 1_000_000 } });
    const feasibility = checkFeasibility(s);
    expect(feasibility.status).toBe("failed");
    expect(feasibilityProblems(feasibility)[0]).toMatch(/could not be run/);
  });

  it("flags a Scenario whose starting Design already meets every Objective", () => {
    const s = scenario();
    s.design = structuredClone(s.referenceDesign!);
    const feasibility = checkFeasibility(s);
    expect(feasibility.status).toBe("too-easy");
    expect(feasibilityProblems(feasibility)[0]).toMatch(/starting design/i);
  });
});

describe("checkScenarioText with fences", () => {
  it("keeps JSON whose strings contain a code fence", () => {
    const s = valid();
    s.description = "Use ``` for code. Then scale.";
    const check = checkScenarioText("```json\n" + JSON.stringify(s) + "\n```");
    expect(check.status).toBe("valid");
    if (check.status === "valid") expect(check.scenario.description).toContain("```");
  });
});
