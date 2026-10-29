// @vitest-environment happy-dom
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeAll, describe, expect, it, vi } from "vitest";
import { PrefsProvider } from "../prefs";
import { BUNDLED_SCENARIOS } from "../scenarios";
import type { EvaluationReport } from "../model/evaluation";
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

  it("puts the Objectives before the Timeline and keeps the reference traffic closed", () => {
    setup();
    const details = [...document.querySelectorAll("details.scenario-section")];
    expect(details.map((d) => d.querySelector("summary")?.textContent)).toEqual([
      "Problem statement",
      "Objectives",
      "Follow-ups",
      "Expected traffic",
    ]);
    expect(details.map((d) => (d as HTMLDetailsElement).open)).toEqual([true, true, true, false]);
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

  it("puts the result and the Diagnosis above the sections, where Evaluate is", () => {
    const report: EvaluationReport = {
      status: "done",
      passed: false,
      objectives: scenario.objectives.map((o, i) => ({ id: o.id, kind: o.kind, passed: i === 0, actual: 1, limit: 1 })),
      cost: 12.4,
      diagnosis: { bottleneck: { component: "api", problem: "rejecting", utilization: 1, rejectedRatio: 0.4 }, others: [], levers: ["add-capacity"] },
      latencyBreakdowns: {},
    };
    setup({ report });
    const head = document.querySelector(".scenario-head")!;
    expect(head).toHaveTextContent(`1 of ${scenario.objectives.length} Objectives met.`);
    expect(head).toHaveTextContent("Design cost: 12 pts");
    const diagnosis = document.querySelector(".diagnosis")!;
    expect(diagnosis).toHaveTextContent('Bottleneck: "api" is turning requests away.');
    expect(head.compareDocumentPosition(diagnosis) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(diagnosis.compareDocumentPosition(document.querySelector("details.scenario-section")!) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });

  it("evaluates on demand", async () => {
    const { controls } = setup();
    await userEvent.click(screen.getByRole("button", { name: "Evaluate" }));
    expect(controls.run).toHaveBeenCalledOnce();
  });

  it("stops Evaluate while an Evaluation runs without taking the focus from it", () => {
    const { controls } = setup({ running: true });
    const button = screen.getByRole("button", { name: "Evaluating..." });
    expect(button).toHaveAttribute("aria-disabled", "true");
    return userEvent.click(button).then(() => expect(controls.run).not.toHaveBeenCalled());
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
  describe("the Diagnosis", () => {
    const report: EvaluationReport = {
      status: "done",
      passed: false,
      objectives: scenario.objectives.map((o) => ({ id: o.id, kind: o.kind, passed: false, actual: 1, limit: 1 })),
      cost: 12,
      diagnosis: { bottleneck: { component: "api", problem: "rejecting", utilization: 1, rejectedRatio: 0.4 }, others: [], levers: ["add-capacity", "autoscale", "add-workers", "add-queue", "shrink-message-queue"] },
      latencyBreakdowns: {},
    };
    const controls: EvaluationControls = { report, running: false, run: vi.fn(), reset: vi.fn() };

    it("lists three levers and keeps the rest behind a disclosure", () => {
      render(
        <PrefsProvider>
          <ScenarioPanel scenario={scenario} evaluation={controls} onReset={vi.fn()} />
        </PrefsProvider>,
      );
      expect(document.querySelectorAll(".diagnosis > ul > li")).toHaveLength(3);
      expect(document.querySelectorAll(".more-levers li")).toHaveLength(2);
      expect(screen.getByText("2 more ways")).toBeInTheDocument();
    });

    it("selects the bottleneck on the canvas", async () => {
      const onSelect = vi.fn();
      render(
        <PrefsProvider>
          <ScenarioPanel scenario={scenario} evaluation={controls} onReset={vi.fn()} onSelect={onSelect} />
        </PrefsProvider>,
      );
      await userEvent.click(screen.getByRole("button", { name: "Select api" }));
      expect(onSelect).toHaveBeenCalledWith("api");
    });
  });

  it("folds the Problem statement once the learner evaluates, and leaves the other sections open", () => {
    const report: EvaluationReport = {
      status: "done",
      passed: true,
      objectives: scenario.objectives.map((o) => ({ id: o.id, kind: o.kind, passed: true, actual: 1, limit: 1 })),
      cost: 1,
      diagnosis: { bottleneck: null, others: [], levers: [] },
      latencyBreakdowns: {},
    };
    setup({ report });
    const open = [...document.querySelectorAll("details.scenario-section")].map((d) => (d as HTMLDetailsElement).open);
    expect(open).toEqual([false, true, true, false]);
  });
});
