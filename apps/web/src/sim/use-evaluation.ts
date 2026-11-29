import type { Design, Scenario } from "@sysbox/schema";
import { useCallback, useEffect, useRef, useState } from "react";
import type { EvaluationReport } from "../model/evaluation";
import { evaluateAsync } from "../model/evaluation-client";

export interface EvaluationControls {
  /** The last Evaluation of the current Design, or null when none ran since the Design or Scenario changed. */
  report: EvaluationReport | null;
  running: boolean;
  run(): void;
  /** Drops the report, and ignores an Evaluation still running. */
  reset(): void;
}

/** Evaluates the learner's Design against the Scenario on demand; an edit makes the last report stale, so it is dropped. */
export function useEvaluation(scenario: Scenario | null, design: Design): EvaluationControls {
  const [report, setReport] = useState<EvaluationReport | null>(null);
  const [running, setRunning] = useState(false);
  const generation = useRef(0);

  useEffect(() => {
    generation.current++;
    setReport(null);
    setRunning(false);
  }, [scenario, design]);

  const run = useCallback(() => {
    if (scenario === null) return;
    const mine = ++generation.current;
    setRunning(true);
    void evaluateAsync(scenario, design).then((next) => {
      if (generation.current !== mine) return;
      setReport(next);
      setRunning(false);
    });
  }, [scenario, design]);

  const reset = useCallback(() => {
    generation.current++;
    setReport(null);
    setRunning(false);
  }, []);

  return { report, running, run, reset };
}
