// @vitest-environment happy-dom
import { act, renderHook } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { createEditor } from "../model/editor";
import type { EvaluationReport } from "../model/evaluation";
import { BUNDLED_SCENARIOS } from "../scenarios";
import { useEvaluation } from "./use-evaluation";

const evaluateAsync = vi.fn();
vi.mock("../model/evaluation-client", () => ({ evaluateAsync: (...args: unknown[]) => evaluateAsync(...args) }));

const scenario = BUNDLED_SCENARIOS[0]!;
const { design } = createEditor(scenario.design);
const done = { status: "failed", message: "x" } as unknown as EvaluationReport;

/** An Evaluation the test settles by hand. */
function pending() {
  let settle!: (report: EvaluationReport) => void;
  evaluateAsync.mockReturnValueOnce(new Promise<EvaluationReport>((resolve) => (settle = resolve)));
  return (report: EvaluationReport) => act(async () => settle(report));
}

beforeEach(() => evaluateAsync.mockReset());

describe("useEvaluation", () => {
  it("starts with no report", () => {
    const { result } = renderHook(() => useEvaluation(scenario, design));
    expect(result.current).toMatchObject({ report: null, running: false });
  });

  it("runs, then keeps the report", async () => {
    const settle = pending();
    const { result } = renderHook(() => useEvaluation(scenario, design));
    act(() => result.current.run());
    expect(result.current.running).toBe(true);
    await settle(done);
    expect(result.current).toMatchObject({ report: done, running: false });
  });

  it("does nothing without a Scenario", () => {
    const { result } = renderHook(() => useEvaluation(null, design));
    act(() => result.current.run());
    expect(evaluateAsync).not.toHaveBeenCalled();
  });

  it("reset drops the report", async () => {
    const settle = pending();
    const { result } = renderHook(() => useEvaluation(scenario, design));
    act(() => result.current.run());
    await settle(done);
    act(() => result.current.reset());
    expect(result.current).toMatchObject({ report: null, running: false });
  });

  it("reset ignores an Evaluation still running", async () => {
    const settle = pending();
    const { result } = renderHook(() => useEvaluation(scenario, design));
    act(() => result.current.run());
    act(() => result.current.reset());
    expect(result.current.running).toBe(false);
    await settle(done);
    expect(result.current).toMatchObject({ report: null, running: false });
  });

  it("drops a stale report when the Design changes", async () => {
    const settle = pending();
    const { result, rerender } = renderHook(({ d }) => useEvaluation(scenario, d), { initialProps: { d: design } });
    act(() => result.current.run());
    await settle(done);
    rerender({ d: { ...design } });
    expect(result.current.report).toBeNull();
  });
});
