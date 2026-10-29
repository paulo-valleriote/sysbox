import type { Objective, Scenario } from "@sysbox/schema";
import type { LatencyBreakdown, ObjectiveResult } from "@sysbox/engine";
import { objectiveState } from "../model/objective-state";
import { useEffect, useRef, useState, type CSSProperties } from "react";
import { formatDuration, formatObjectiveActual, formatObjectiveLimit, formatObjectiveValue, liveStatus, objectiveLimit, whereTheTimeWent } from "../model/evaluation";
import { formatClock } from "../model/run-bar";
import { expectedTraffic } from "../model/expected-traffic";
import { describeTimeline } from "../model/timeline-events";
import { usePrefs } from "../prefs";
import type { EvaluationControls } from "../sim/use-evaluation";
import { DesignMap } from "./DesignMap";
import { InfoTip } from "./InfoTip";
import { ResetControl } from "./ResetControl";

/** What an Objective applies to, beyond its kind: a Request class, a Component or a Fault. */
function scope(objective: Objective): string {
  const parts: string[] = [];
  if (objective.class !== undefined) parts.push(objective.class);
  if (objective.kind === "max-queue-depth") parts.push(objective.component);
  if (objective.kind === "recovery-time") parts.push(objective.faultId);
  return parts.join(", ");
}

/** 12.34 req/s -> 12.3 req/s. */
const rounded = (value: number) => Math.round(value * 10) / 10;

const ms = formatDuration;

/** The Diagnosis names the few levers worth trying first; the rest wait behind a disclosure. */
const MAX_LEVERS = 3;

function Breakdown({ breakdown, limit }: { breakdown: LatencyBreakdown; limit: number }) {
  const { t, locale } = usePrefs();
  const verdict = whereTheTimeWent(breakdown);
  const rows = [
    ...breakdown.components.map((c) => ({ key: c.id, name: c.id, total: c.waitMs + c.serviceMs, detail: [t("scenario.breakdown.waiting", { ms: ms(c.waitMs) }), t("scenario.breakdown.service", { ms: ms(c.serviceMs) })].join(" · ") })),
    ...(breakdown.otherMs > 0 ? [{ key: "other", name: t("scenario.breakdown.other"), total: breakdown.otherMs, detail: "" }] : []),
  ];
  return (
    <div className="breakdown">
      <h4>{t("scenario.breakdown.title", { count: breakdown.requests.toLocaleString(locale), limit: ms(limit), mean: ms(breakdown.meanMs) })}</h4>
      <ul>
        {rows.map((row) => (
          <li key={row.key}>
            <span className="breakdown-name">{row.name}</span>
            <span className="breakdown-bar" aria-hidden><span style={{ width: `${Math.min(100, (row.total / breakdown.meanMs) * 100)}%` }} /></span>
            <span className="breakdown-total">{ms(row.total)}</span>
            {row.detail !== "" && <span className="hint breakdown-detail">{row.detail}</span>}
          </li>
        ))}
      </ul>
      {verdict !== null && (
        <p className="hint">
          {verdict.kind === "other"
            ? t("scenario.breakdown.timeouts")
            : t(verdict.kind === "queue" ? "scenario.breakdown.queue" : "scenario.breakdown.slow", { component: verdict.component })}
        </p>
      )}
    </div>
  );
}

/** The Timeline playing live: how far it got and the Objectives measured so far. */
export interface LiveRun {
  now: number;
  durationMs: number;
  objectives: ObjectiveResult[];
}

/** Seconds between the ruler's ticks: the smallest round step that keeps the ruler under about two dozen marks. */
const TICK_STEPS_S = [1, 2, 5, 10, 15, 30, 60, 120, 300, 600];
function tickCount(durationMs: number): number {
  const step = TICK_STEPS_S.find((s) => durationMs / 1000 / s <= 24) ?? TICK_STEPS_S[TICK_STEPS_S.length - 1]!;
  return Math.max(1, Math.round(durationMs / 1000 / step));
}

function TimelineStrip({ scenario, now }: { scenario: Scenario; now: number }) {
  const { t } = usePrefs();
  const { durationMs } = scenario.timeline;
  const entries = describeTimeline(scenario.timeline);
  return (
    <>
      <div
        className="timeline"
        style={{ "--ticks": tickCount(durationMs) } as CSSProperties}
        role="progressbar"
        aria-label={t("scenario.timeline.progress")}
        aria-valuemin={0}
        aria-valuemax={durationMs}
        aria-valuenow={Math.min(now, durationMs)}
        aria-valuetext={`${formatClock(now)} / ${formatClock(durationMs)}`}
      >
        <span className="timeline-fill" style={{ width: `${Math.min(100, (now / durationMs) * 100)}%` }} />
        {entries.map((e, i) => (
          <span key={i} className="timeline-mark" style={{ left: `${(e.atMs / durationMs) * 100}%` }} aria-hidden />
        ))}
      </div>
      <ul className="timeline-events">
        <li className="hint">{formatClock(now)} / {formatClock(durationMs)}</li>
        {entries.map((e, i) => (
          <li key={i} className={now >= e.atMs ? "done" : undefined}>
            <time>{formatClock(e.atMs)}</time>{" "}
            {t(e.key, e.params)}
            {e.lastsMs !== undefined && t("timeline.lasts", { seconds: Math.round(e.lastsMs / 1000) })}
          </li>
        ))}
      </ul>
    </>
  );
}

interface Props {
  scenario: Scenario;
  /** Set while the Timeline plays in the simulation. */
  live?: LiveRun;
  evaluation: EvaluationControls;
  onReset(): void;
  /** Selects a Component on the canvas, so the Diagnosis can point at it. */
  onSelect?(componentId: string): void;
}

/** The brief of the Scenario being played, its Objectives and the result of the last Evaluation. */
export function ScenarioPanel({ scenario, live, evaluation, onReset, onSelect }: Props) {
  const { t } = usePrefs();
  const { report, running } = evaluation;
  const results = new Map<string, ObjectiveResult>(report?.status === "done" ? report.objectives.map((r) => [r.id, r]) : []);
  const breakdowns = report?.status === "done" ? report.latencyBreakdowns : {};
  const liveResults = new Map<string, ObjectiveResult>(live?.objectives.map((r) => [r.id, r]));
  const finished = live !== undefined && live.now >= live.durationMs;
  const met = report?.status === "done" ? report.objectives.filter((r) => r.passed).length : 0;
  const traffic = expectedTraffic(scenario);

  // The brief has done its job once the learner runs or evaluates; it folds away, and opens again on a restart.
  const started = (live?.now ?? 0) > 0 || report !== null;
  const [briefOpen, setBriefOpen] = useState(true);
  const folded = useRef(false);
  useEffect(() => {
    if (started && !folded.current) {
      folded.current = true;
      setBriefOpen(false);
    } else if (!started) {
      folded.current = false;
      setBriefOpen(true);
    }
  }, [started]);

  return (
    <section className="scenario-panel" aria-label={scenario.title}>
      <header className="scenario-head">
        <h2>{scenario.title}</h2>
        <div className="row">
          <button type="button" className="primary" aria-disabled={running} onClick={running ? undefined : evaluation.run}>
            {running ? t("scenario.evaluating") : t("scenario.evaluate")}
          </button>
          <ResetControl label={t("scenario.reset")} title={t("reset.scenario.title")} message={t("reset.scenario.message")} onConfirm={onReset} />
        </div>
        <div className="result" role="status" aria-live="polite">
          {report === null && !running && !finished && <p className="hint">{t("scenario.notEvaluated")}</p>}
          {report?.status === "failed" && <p className="bad">{t("scenario.failed", { message: report.failure === undefined ? report.message : t(`failure.${report.failure.code}`, report.failure.params) })}</p>}
          {report?.status === "done" && (
            <p className="result-line">
              <strong className={report.passed ? "ok" : "bad"}>
                {report.passed ? t("scenario.passed") : t("scenario.failedCount", { met, total: report.objectives.length })}
              </strong>
              <span className="hint">{t("scenario.cost", { points: Math.round(report.cost) })}</span>
            </p>
          )}
          {/* Said once with the result; the Diagnosis below is the same sentence for those who read the page. */}
          {report?.status === "done" && report.diagnosis.bottleneck !== null && (
            <p className="sr-only">{t(`scenario.bottleneck.${report.diagnosis.bottleneck.problem}`, { component: report.diagnosis.bottleneck.component })}</p>
          )}
        </div>
      </header>

      {report?.status === "done" && report.diagnosis.bottleneck !== null && (
        <div className="diagnosis">
          <span className="diagnosis-flag" aria-hidden>{t("node.bottleneck")}</span>
          <p><strong>{t(`scenario.bottleneck.${report.diagnosis.bottleneck.problem}`, { component: report.diagnosis.bottleneck.component })}</strong></p>
          {onSelect !== undefined && (
            <button type="button" onClick={() => onSelect(report.diagnosis.bottleneck!.component)}>
              {t("scenario.bottleneck.select", { component: report.diagnosis.bottleneck.component })}
            </button>
          )}
          <h4>{t("scenario.levers")}</h4>
          <ul>
            {report.diagnosis.levers.slice(0, MAX_LEVERS).map((lever) => (
              <li key={lever}>{t(`lever.${lever}`)}</li>
            ))}
          </ul>
          {report.diagnosis.levers.length > MAX_LEVERS && (
            <details className="more-levers">
              <summary>{t("scenario.levers.more", { count: report.diagnosis.levers.length - MAX_LEVERS })}</summary>
              <ul>
                {report.diagnosis.levers.slice(MAX_LEVERS).map((lever) => (
                  <li key={lever}>{t(`lever.${lever}`)}</li>
                ))}
              </ul>
            </details>
          )}
        </div>
      )}

      <details className="scenario-section" open={briefOpen} onToggle={(event) => setBriefOpen(event.currentTarget.open)}>
        <summary>{t("scenario.brief")}</summary>
        <DesignMap design={scenario.design} />
        <p>{scenario.description}</p>
      </details>

      <details className="scenario-section" open>
        <summary>{t("scenario.objectives")}</summary>
        <ul className="objectives">
          {scenario.objectives.map((objective) => {
            const result = results.get(objective.id);
            const measured = result === undefined ? liveResults.get(objective.id) : undefined;
            const status = measured === undefined ? undefined : liveStatus(measured, finished);
            const where = scope(objective);
            const breakdown = result?.passed === false ? breakdowns[objective.id] : undefined;
            const help = t(`objective.help.${objective.kind}`, {
              limit: formatObjectiveValue(objective.kind, objectiveLimit(objective)),
              scope: objective.class === undefined ? "" : t("objective.help.scope", { class: objective.class }),
            });
            return (
              <li key={objective.id} className={objectiveState(result, measured, finished)}>
                <span className="objective-name">
                  {objective.description ?? t(`objective.${objective.kind}`)}
                  {where !== "" && <span className="hint"> ({where})</span>}
                  <InfoTip help={help} label={t("objective.help.label")} />
                </span>
                {result !== undefined && (
                  <span className="objective-result">
                    {formatObjectiveLimit(result)} · {t("scenario.actual", { value: formatObjectiveActual(result) })}
                  </span>
                )}
                {result !== undefined && <strong className="objective-state">{t(result.passed ? "scenario.result.pass" : "scenario.result.fail")}</strong>}
                {measured !== undefined && (
                  <span className="objective-result">
                    {formatObjectiveLimit(measured)} ·{" "}
                    {status === "pending" ? t("scenario.live.pending") : t(finished ? "scenario.actual" : "scenario.live.sofar", { value: formatObjectiveActual(measured) })}
                  </span>
                )}
                {(status === "within" || status === "over") && <strong className="objective-state">{t(status === "within" ? "scenario.live.within" : "scenario.live.over")}</strong>}
                {breakdown !== undefined && breakdown.requests > 0 && <Breakdown breakdown={breakdown} limit={objectiveLimit(objective)} />}
              </li>
            );
          })}
        </ul>

        {finished && report === null && !running && <p className="hint">{t("scenario.live.finished")}</p>}
      </details>

      <details className="scenario-section" open>
        <summary>{t("scenario.followups")}</summary>
        <TimelineStrip scenario={scenario} now={live?.now ?? 0} />
        <p className="hint">{t("scenario.timeline.hint")}</p>
      </details>

      <details className="scenario-section">
        <summary>{t("scenario.traffic")}</summary>
        {traffic.every((row) => row.peakRps === 0) ? (
          <p className="hint">{t("scenario.traffic.none")}</p>
        ) : (
          <ul className="traffic">
            {traffic.map((row) => (
              <li key={row.class}>
                {row.fromRps === row.peakRps
                  ? t("scenario.traffic.flat", { class: row.class, rps: rounded(row.fromRps) })
                  : t("scenario.traffic.range", { class: row.class, from: rounded(row.fromRps), peak: rounded(row.peakRps) })}
              </li>
            ))}
          </ul>
        )}
        <p className="hint">{t("scenario.traffic.hint")}</p>
      </details>
    </section>
  );
}
