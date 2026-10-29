import type { MessageKey } from "../i18n";
import { usePrefs } from "../prefs";
import type { SimulationControls } from "../sim/use-simulation";
import { COACH_PRESSURE } from "../starter";

const EVENT_KEYS = {
  "first-failure": "runbar.event.first-failure",
  "queue-pressure": "runbar.event.queue-pressure",
} as const satisfies Record<string, MessageKey>;

interface Props {
  sim: SimulationControls;
  /** Component a keyboard connection started from. */
  connectFrom: string | null;
  /** Offer the Pressure suggestion: the Playground, until the learner moves Pressure or dismisses it. */
  coach: boolean;
  onDismissCoach(): void;
}

/** What the canvas has to say right now, stacked at its top: a connection in progress, a pause with its reason, or the first suggestion. */
export function StageNotices({ sim, connectFrom, coach, onDismissCoach }: Props) {
  const { t } = usePrefs();
  const events = !sim.playing ? sim.frame?.events : undefined;
  const showCoach = coach && events === undefined && connectFrom === null && sim.pressure === 1;
  // The region itself stays in the page, so what appears inside it is announced.
  return (
    <div className="notices" role="status">
      {connectFrom !== null && (
        <div className="banner">
          {t("banner.connecting", { from: connectFrom })}
        </div>
      )}
      {events !== undefined && (
        <div className="banner notice">
          <span>{t("banner.paused", { events: events.map((e) => t(EVENT_KEYS[e])).join(", ") })}</span>
          <button type="button" onClick={sim.play}>{t("banner.paused.resume")}</button>
        </div>
      )}
      {showCoach && (
        <div className="banner notice">
          <span>{t("coach.pressure")}</span>
          <button
            type="button"
            onClick={() => {
              sim.setPressure(COACH_PRESSURE);
              sim.play();
            }}
          >
            {t("coach.pressure.try", { pressure: COACH_PRESSURE })}
          </button>
          <button type="button" className="quiet" aria-label={t("coach.dismiss")} onClick={onDismissCoach}>×</button>
        </div>
      )}
    </div>
  );
}
