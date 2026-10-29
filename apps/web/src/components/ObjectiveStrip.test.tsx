// @vitest-environment happy-dom
import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { PrefsProvider } from "../prefs";
import { BUNDLED_SCENARIOS } from "../scenarios";
import { ObjectiveStrip } from "./ObjectiveStrip";

const scenario = BUNDLED_SCENARIOS[0]!;

const renderStrip = (props: Partial<Parameters<typeof ObjectiveStrip>[0]> = {}) =>
  render(
    <PrefsProvider>
      <ObjectiveStrip scenario={scenario} {...props} />
    </PrefsProvider>,
  );

describe("ObjectiveStrip", () => {
  it("shows every Objective as not measured before anything runs", () => {
    renderStrip();
    expect(screen.getAllByRole("listitem")).toHaveLength(scenario.objectives.length);
    expect(screen.getAllByText("to measure")).toHaveLength(scenario.objectives.length);
  });

  it("says in words whether each Objective was met once evaluated", () => {
    const evaluated = scenario.objectives.map((o, i) => ({ id: o.id, kind: o.kind, passed: i === 0, actual: 1, limit: 1 }));
    renderStrip({ evaluated });
    expect(screen.getAllByText("met")).toHaveLength(1);
    expect(screen.getAllByText("not met")).toHaveLength(scenario.objectives.length - 1);
  });
});
