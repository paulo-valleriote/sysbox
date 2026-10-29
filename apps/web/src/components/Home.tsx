import type { Scenario } from "@sysbox/schema";
import { localizeScenario } from "../scenario-text";
import { formatClock } from "../model/run-bar";
import { usePrefs } from "../prefs";
import { DesignMap, EmptyDesignMap } from "./DesignMap";
import { HeroFlow } from "./HeroFlow";

interface Props {
  scenarios: readonly Scenario[];
  /** A Design from an earlier visit is waiting in the Playground. */
  canContinue: boolean;
  onQuickStart(): void;
  onContinue(): void;
  onOpen(scenario: Scenario): void;
  onCreate(): void;
}

/** The first screen: a Design running, a frictionless way in, how it works, the bundled Scenarios and the way to make one. */
export function Home({ scenarios, canContinue, onQuickStart, onContinue, onOpen, onCreate }: Props) {
  const { t, locale } = usePrefs();
  const steps = ["build", "push", "read"] as const;
  return (
    <main className="home">
      <header className="hero">
        <HeroFlow />
        <p className="sr-only">{t("home.hero.alt")}</p>
        <div className="hero-copy">
          <h1>
            <span>{t("home.hero.build")}</span>
            <span>{t("home.hero.push")}</span>
            <em>{t("home.hero.break")}</em>
          </h1>
          <div className="hero-lead">
            <p>{t("home.about")}</p>
            <div className="row">
              <button type="button" className="primary" onClick={onQuickStart}>{t("home.quick")}</button>
              {canContinue && <button type="button" onClick={onContinue}>{t("home.continue")}</button>}
            </div>
            <p className="hint">{t("home.quick.hint")}</p>
          </div>
        </div>
      </header>

      <ol className="how">
        {steps.map((step) => (
          <li key={step}>
            <h2>{t(`home.how.${step}.title`)}</h2>
            <p>{t(`home.how.${step}.body`)}</p>
          </li>
        ))}
      </ol>

      <section className="home-scenarios" aria-labelledby="home-scenarios">
        <h2 id="home-scenarios">{t("home.scenarios")}</h2>
        <p className="hint">{t("home.scenarios.hint")}</p>
        <ul className="cards">
          {scenarios.map((scenario) => {
            const shown = localizeScenario(scenario, locale);
            return (
              <li key={scenario.id} className="card">
                <DesignMap design={scenario.design} />
                <h3>{shown.title}</h3>
                <p className="desc">{shown.description}</p>
                <p className="hint">
                  {t("home.card.objectives", { count: scenario.objectives.length })} · {t("home.card.timeline", { duration: formatClock(scenario.timeline.durationMs) })}
                </p>
                <button type="button" onClick={() => onOpen(scenario)}>{t("home.card.open")}</button>
              </li>
            );
          })}
          <li className="card custom">
            <EmptyDesignMap />
            <h3>{t("home.custom.title")}</h3>
            <p className="desc">{t("home.custom.body")}</p>
            <button type="button" onClick={onCreate}>{t("home.custom.open")}</button>
          </li>
        </ul>
      </section>
    </main>
  );
}
