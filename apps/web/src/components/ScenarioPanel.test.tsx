// @vitest-environment happy-dom
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeAll, describe, expect, it, vi } from "vitest";
import { PrefsProvider } from "../prefs";
import { BUNDLED_SCENARIOS } from "../scenarios";
import type { EvaluationControls } from "../sim/use-evaluation";
import { fakeModalDialog } from "../test-dialog";
import { expectedTraffic } from "../model/expected-traffic";
import { ScenarioPanel } from "./ScenarioPanel";

beforeAll(fakeModalDialog);

const scenario = BUNDLED_SCENARIOS[0]!;

function setup(evaluation: Partial<EvaluationControls> = {}) {
  const onReset = vi.fn();
  const controls: EvaluationControls = { report: null, running: false, run: vi.fn(), reset: vi.fn(), ...evaluation };
  render(
    <PrefsProvider>
      <ScenarioPanel scenario={scenario} evaluation={controls} onReset={onReset} />
    </PrefsProvider>,
  );
  return { onReset, controls };
}

describe("ScenarioPanel", () => {
  it("shows the brief and every Objective", () => {
    setup();
    expect(screen.getByRole("heading", { name: scenario.title })).toBeInTheDocument();
    expect(document.querySelectorAll(".objectives > li")).toHaveLength(scenario.objectives.length);
  });

  it("organizes the panel in four open sections", () => {
    setup();
    const details = [...document.querySelectorAll("details.scenario-section")];
    expect(details.map((d) => d.querySelector("summary")?.textContent)).toEqual([
      "Problem statement",
      "Expected traffic",
      "Objectives",
      "Follow-ups",
    ]);
    expect(details.every((d) => (d as HTMLDetailsElement).open)).toBe(true);
  });

  it("shows the request rate the Scenario itself generates", () => {
    setup();
    const lines = [...document.querySelectorAll(".traffic > li")].map((li) => li.textContent);
    expect(lines).toEqual(
      expectedTraffic(scenario).map((row) =>
        row.fromRps === row.peakRps
          ? `${row.class}: ${Math.round(row.fromRps * 10) / 10} req/s`
          : `${row.class}: ${Math.round(row.fromRps * 10) / 10} to ${Math.round(row.peakRps * 10) / 10} req/s`,
      ),
    );
  });

  it("keeps the expected traffic across re-renders, since it comes only from the Scenario", () => {
    const { rerender } = render(
      <PrefsProvider>
        <ScenarioPanel scenario={scenario} evaluation={{ report: null, running: false, run: vi.fn(), reset: vi.fn() }} onReset={vi.fn()} />
      </PrefsProvider>,
    );
    const before = document.querySelector(".traffic")?.textContent;
    rerender(
      <PrefsProvider>
        <ScenarioPanel scenario={scenario} evaluation={{ report: null, running: true, run: vi.fn(), reset: vi.fn() }} onReset={vi.fn()} />
      </PrefsProvider>,
    );
    expect(document.querySelector(".traffic")?.textContent).toBe(before);
  });

  it("collapses a section when its summary is clicked", async () => {
    setup();
    const summary = screen.getByText("Objectives", { selector: "summary" });
    const details = summary.closest("details") as HTMLDetailsElement;
    await userEvent.click(summary);
    expect(details.open).toBe(false);
  });

  it("evaluates on demand", async () => {
    const { controls } = setup();
    await userEvent.click(screen.getByRole("button", { name: "Evaluate" }));
    expect(controls.run).toHaveBeenCalledOnce();
  });

  it("disables Evaluate while an Evaluation runs", () => {
    setup({ running: true });
    expect(screen.getByRole("button", { name: "Evaluating..." })).toBeDisabled();
  });

  it("asks before it restarts the Scenario", async () => {
    const { onReset } = setup();
    await userEvent.click(screen.getByRole("button", { name: "Restart scenario" }));
    expect(onReset).not.toHaveBeenCalled();
    await userEvent.click(document.querySelector("dialog button.danger")!);
    expect(onReset).toHaveBeenCalledOnce();
  });

  it("keeps the Scenario as it is when the answer is No", async () => {
    const { onReset } = setup();
    await userEvent.click(screen.getByRole("button", { name: "Restart scenario" }));
    await userEvent.click(document.querySelector("dialog button:not(.danger)")!);
    expect(onReset).not.toHaveBeenCalled();
  });
});
