import { useEffect, useReducer, useRef, type CSSProperties } from "react";
import type { MessageKey } from "../i18n";
import { errorSeverity, formatClock, formatPressure, totalRate } from "../model/run-bar";
import type { SimulationControls } from "../sim/use-simulation";
import { SCENARIO_SPEED_PRESETS, SPEED_PRESETS, SPEEDS } from "../sim/speeds";
import { usePrefs } from "../prefs";
import { Throttle } from "../sim/throttle";
import { TRAFFIC_PRESETS } from "../traffic";
import { InfoTip } from "./InfoTip";
import { ResetControl } from "./ResetControl";

interface Props {
  sim: SimulationControls;
  trafficId: string;
  onTraffic(id: string): void;
  onReset(): void;
  totalRps: number;
  /** On a Scenario its Timeline sets the load and the Request mix, so neither Pressure nor the mix is offered. */
  onScenario?: boolean;
}

/** The totals are readable numbers, not a tickertape: they refresh at this pace. */
const TOTALS_REFRESH_MS = 500;

const EVENT_KEYS = {
  "first-failure": "runbar.event.first-failure",
  "queue-pressure": "runbar.event.queue-pressure",
} as const satisfies Record<string, MessageKey>;

export function RunBar({ sim, trafficId, onTraffic, onReset, totalRps, onScenario = false }: Props) {
  const { t } = usePrefs();
  const snapshot = sim.frame?.snapshot;
  const totals = useRef(new Throttle<typeof snapshot>(TOTALS_REFRESH_MS));
  const shown = snapshot === undefined ? undefined : totals.current.update(snapshot, performance.now());
  // A snapshot the throttle held back is shown once its interval has passed, even if no frame follows (the run paused).
  const [, refresh] = useReducer((n: number) => n + 1, 0);
  useEffect(() => {
    if (snapshot === undefined || shown === snapshot) return;
    const timer = setTimeout(refresh, TOTALS_REFRESH_MS);
    return () => clearTimeout(timer);
  }, [snapshot, shown]);
  const more = useRef<HTMLDetailsElement>(null);
  useEffect(() => {
    const menu = more.current;
    if (menu === null) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== "Escape" || !menu.open) return;
      menu.open = false;
      menu.querySelector("summary")?.focus();
    };
    const onPointer = (event: PointerEvent) => {
      if (menu.open && !menu.contains(event.target as Node)) menu.open = false;
    };
    document.addEventListener("keydown", onKey);
    document.addEventListener("pointerdown", onPointer);
    return () => {
      document.removeEventListener("keydown", onKey);
      document.removeEventListener("pointerdown", onPointer);
    };
  }, []);
  const errors = shown ? errorSeverity(shown.window.errorRate) : undefined;
  return (
    <header className="runbar">
      <div className="group transport" role="group" aria-label={t("runbar.simulation")}>
        <button type="button" className={onScenario ? undefined : "primary"} onClick={sim.playing ? sim.pause : sim.play} aria-keyshortcuts=" ">
          {sim.playing ? t("runbar.pause") : t("runbar.play")}
        </button>
        <button type="button" onClick={sim.step} disabled={sim.playing} title={t("runbar.step.help")}>{t("runbar.step")}</button>
        {!onScenario && <ResetControl label={t("runbar.reset")} title={t("reset.playground.title")} message={t("reset.playground.message")} onConfirm={onReset} />}
        <span className={sim.playing ? "clock running" : "clock"} aria-label={t("runbar.clock")}>{formatClock(snapshot?.now ?? 0)}</span>
        <span className="speed-label" aria-hidden>{t("runbar.speed")}</span>
        <div className="segmented" role="radiogroup" aria-label={t("runbar.speed")}>
          {(onScenario ? SCENARIO_SPEED_PRESETS : SPEED_PRESETS).map((speed) => (
            <button key={speed} type="button" role="radio" aria-checked={sim.speed === speed} onClick={() => sim.setSpeed(speed)}>
              {speed}×
            </button>
          ))}
        </div>
        {sim.frame?.events && <span className="behind">{t("runbar.paused", { events: sim.frame.events.map((e) => t(EVENT_KEYS[e])).join(", ") })}</span>}
        {sim.frame?.behind && <span className="behind" title={t("runbar.behind.help")}>{t("runbar.behind")}</span>}
      </div>

      <div className="group load">
        {!onScenario && (
          <div className="slider">
            <span>
              <label htmlFor="runbar-pressure">{t("runbar.pressure")}</label> <strong>{formatPressure(sim.pressure)}</strong> <span className="derived">= {totalRate(totalRps, sim.pressure)} req/s</span>
              <InfoTip help={t("runbar.pressure.help")} />
            </span>
            <input
              id="runbar-pressure"
              type="range"
              min={0}
              max={10}
              step={0.1}
              value={sim.pressure}
              aria-valuetext={`${formatPressure(sim.pressure)} = ${totalRate(totalRps, sim.pressure)} req/s`}
              style={{ "--v": sim.pressure * 10 } as CSSProperties}
              onChange={(event) => sim.setPressure(Number(event.target.value))}
            />
          </div>
        )}

        {!onScenario && (
          <label className="select">
            <span>{t("runbar.mix")}</span>
            <select value={trafficId} onChange={(event) => onTraffic(event.target.value)}>
              {TRAFFIC_PRESETS.map((preset) => (
                <option key={preset.id} value={preset.id}>{t(`traffic.${preset.id}` as MessageKey)}</option>
              ))}
            </select>
          </label>
        )}

        <details className="more" ref={more}>
          <summary aria-label={t("runbar.more.aria")} title={t("runbar.more")}>
            <span aria-hidden>⋯</span> {t("runbar.more.short")}
          </summary>
          <div className="more-panel">
            <label className="check">
              <input type="checkbox" checked={sim.pauseOnEvents} onChange={(event) => sim.setPauseOnEvents(event.target.checked)} />
              <span>{t("runbar.pauseOnEvents")}</span>
            </label>
            <label className="select">
              <span>{t("runbar.anySpeed")}</span>
              <select value={sim.speed} onChange={(event) => sim.setSpeed(Number(event.target.value))}>
                {SPEEDS.map((speed) => (
                  <option key={speed} value={speed}>{speed}×</option>
                ))}
              </select>
            </label>
          </div>
        </details>
      </div>

      <dl className="totals" aria-label={t("runbar.totals")}>
        <div className="has-tip"><dt>{t("runbar.p99.label")} <span className="window">({t("runbar.p99.window")})</span><InfoTip help={t("runbar.p99.help")} /></dt><dd>{shown ? <>{Math.round(shown.window.latencyMs.p99)}<span className="unit">ms</span></> : "-"}</dd></div>
        <div><dt>{t("runbar.done")}</dt><dd>{shown ? <>{Math.round(shown.window.rps)}<span className="unit">req/s</span></> : "-"}</dd></div>
        <div><dt>{t("runbar.errors")}</dt><dd className={errors && errors !== "ok" ? errors : undefined}>{shown ? `${(shown.window.errorRate * 100).toFixed(1)}%` : "-"}</dd></div>
      </dl>
    </header>
  );
}
