import type { Scenario } from "@sysbox/schema";
import { localizeScenario } from "../scenario-text";
import { usePrefs } from "../prefs";

interface Props {
  scenarios: readonly Scenario[];
  /** A Design from an earlier visit is waiting in the Playground. */
  canContinue: boolean;
  onQuickStart(): void;
  onContinue(): void;
  onOpen(scenario: Scenario): void;
  onCreate(): void;
}

/** The first screen: what Sysbox is, a frictionless way in, the bundled Scenarios and the way to make one. */
export function Home({ scenarios, canContinue, onQuickStart, onContinue, onOpen, onCreate }: Props) {
  const { t, locale } = usePrefs();
  return (
    <main className="home">
      <header>
        <h1>{t("home.title")}</h1>
        <p className="tagline">{t("home.tagline")}</p>
        <p>{t("home.about")}</p>
        <p>{t("home.how")}</p>
        <div className="row">
          <button type="button" className="primary" onClick={onQuickStart}>{t("home.quick")}</button>
          {canContinue && <button type="button" onClick={onContinue}>{t("home.continue")}</button>}
        </div>
        <p className="hint">{t("home.quick.hint")}</p>
      </header>

      <section aria-labelledby="home-scenarios">
        <h2 id="home-scenarios">{t("home.scenarios")}</h2>
        <p className="hint">{t("home.scenarios.hint")}</p>
        <ul className="cards">
          {scenarios.map((scenario) => {
            const shown = localizeScenario(scenario, locale);
            return (
              <li key={scenario.id} className="card">
                <h3>{shown.title}</h3>
                <p>{shown.description}</p>
                <p className="hint">{t("home.card.objectives", { count: scenario.objectives.length })}</p>
                <button type="button" onClick={() => onOpen(scenario)}>{t("home.card.open")}</button>
              </li>
            );
          })}
          <li className="card custom">
            <h3>{t("home.custom.title")}</h3>
            <p>{t("home.custom.body")}</p>
            <button type="button" onClick={onCreate}>{t("home.custom.open")}</button>
          </li>
        </ul>
      </section>
    </main>
  );
}
