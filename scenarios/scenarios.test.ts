import { readdirSync, readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { evaluate } from "@sysbox/engine";
import { parseScenario, type Scenario } from "@sysbox/schema";

const files = readdirSync(new URL(".", import.meta.url)).filter(
  (f) => f.endsWith(".json") && f !== "package.json",
);

describe("bundled scenarios", () => {
  it("includes at least one scenario", () => {
    expect(files.length).toBeGreaterThan(0);
  });

  it.each(files)("%s is a valid Scenario", (file) => {
    const json = JSON.parse(readFileSync(new URL(file, import.meta.url), "utf8"));
    const result = parseScenario(json);
    expect(result.ok ? [] : result.issues).toEqual([]);
  });
});

function load(file: string): Scenario {
  const result = parseScenario(JSON.parse(readFileSync(new URL(file, import.meta.url), "utf8")));
  if (!result.ok) throw new Error(JSON.stringify(result.issues));
  return result.scenario;
}

describe("reference designs", () => {
  it.each(["url-shortener", "flash-sale", "upload-pipeline", "social-feed-search", "realtime-chat"])("%s has one", (id) => {
    expect(load(`${id}.json`).referenceDesign).toBeDefined();
  });

  const withReference = files.filter((f) => load(f).referenceDesign !== undefined);

  it.each(withReference)("%s: the reference design passes every Objective", (file) => {
    const scenario = load(file);
    const evaluation = evaluate(scenario, { design: scenario.referenceDesign });
    expect(evaluation.objectives.filter((o) => !o.passed)).toEqual([]);
  });

  it.each(withReference)("%s: the starting design does not (there is something to learn)", (file) => {
    expect(evaluate(load(file)).passed).toBe(false);
  });
});
