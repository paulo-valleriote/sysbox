import type { Scenario } from "@sysbox/schema";
import type { ObjectiveResult } from "@sysbox/engine";
import { formatObjectiveLimit } from "../model/evaluation";
import { objectiveState, type ObjectiveState } from "../model/objective-state";
import { usePrefs } from "../prefs";
import type { EvaluationControls } from "../sim/use-evaluation";
import type { LiveRun } from "./ScenarioPanel";

const STATE_KEYS = {
  pass: "scenario.result.pass",
  fail: "scenario.result.fail",
  "live-within": "scenario.live.within",
  "live-over": "scenario.live.over",
  pending: "objectives.strip.pending",
} as const satisfies Record<ObjectiveState, string>;

interface Props {
  scenario: Scenario;
  live?: LiveRun;
  /** The Objectives as the last Evaluation judged them. */
  evaluated?: ObjectiveResult[];
  /** On a narrow screen the panel with Evaluate sits far below the canvas, so the strip carries its own button. */
  evaluation?: Pick<EvaluationControls, "run" | "running">;
}

/** The Objectives pinned above the canvas, so the goal stays in view while the Design runs. */
export function ObjectiveStrip({ scenario, live, evaluated, evaluation }: Props) {
  const { t } = usePrefs();
  const results = new Map(evaluated?.map((r) => [r.id, r]));
  const measures = new Map(live?.objectives.map((r) => [r.id, r]));
  const finished = live !== undefined && live.now >= live.durationMs;
  return (
    <div className="objective-bar">
      <ul className="objective-strip" aria-label={t("scenario.objectives")}>
        {scenario.objectives.map((objective) => {
          const result = results.get(objective.id);
          const measured = result === undefined ? measures.get(objective.id) : undefined;
          const state = objectiveState(result, measured, finished);
          const limit = result ?? measured;
          return (
            <li key={objective.id} className={state}>
              <span className="strip-name">{objective.description ?? t(`objective.${objective.kind}`)}</span>
              {limit !== undefined && <span className="strip-limit">{formatObjectiveLimit(limit)}</span>}
              <strong>{t(STATE_KEYS[state])}</strong>
            </li>
          );
        })}
      </ul>
      {evaluation !== undefined && (
        <button type="button" className="primary strip-evaluate" aria-disabled={evaluation.running} onClick={evaluation.running ? undefined : evaluation.run}>
          {evaluation.running ? t("scenario.evaluating") : t("scenario.evaluate")}
        </button>
      )}
    </div>
  );
}
