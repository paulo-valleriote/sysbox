import type { Scenario } from "@sysbox/schema";
import { useMemo, useState } from "react";
import {
  buildPrompt,
  buildRepairPrompt,
  checkScenarioText,
  feasibilityProblems,
  problemsOf,
  type Feasibility,
  type ScenarioCheck,
} from "../model/create-scenario";
import { checkFeasibilityAsync } from "../model/feasibility-client";
import { usePrefs } from "../prefs";

type Outcome = { check: ScenarioCheck; feasibility: Feasibility | null };

function headerKey({ feasibility }: Outcome) {
  if (feasibility?.status === "no-reference") return "create.noReference";
  if (feasibility?.status === "infeasible") return "create.infeasible";
  return "create.invalid";
}

/** Scenarios are written by any LLM from a generated prompt; this screen builds the prompt and checks the answer. */
export function CreateScenario({ onOpenScenario }: { onOpenScenario(scenario: Scenario): void }) {
  const { t } = usePrefs();
  const [idea, setIdea] = useState("");
  const [text, setText] = useState("");
  const [outcome, setOutcome] = useState<Outcome | null>(null);
  const [checking, setChecking] = useState(false);
  const [copied, setCopied] = useState<"prompt" | "repair" | null>(null);
  const prompt = useMemo(() => buildPrompt(idea), [idea]);

  async function copy(which: "prompt" | "repair", content: string) {
    try {
      await navigator.clipboard.writeText(content);
      setCopied(which);
      setTimeout(() => setCopied(null), 1500);
    } catch {
      // clipboard blocked: the text stays selectable on screen
    }
  }

  async function validate() {
    const check = checkScenarioText(text);
    setOutcome({ check, feasibility: null });
    if (check.status !== "valid") return;
    setChecking(true);
    const feasibility = await checkFeasibilityAsync(check.scenario);
    setChecking(false);
    setOutcome((current) => (current?.check === check ? { check, feasibility } : current));
  }

  const problems = outcome === null ? [] : [...problemsOf(outcome.check), ...(outcome.feasibility ? feasibilityProblems(outcome.feasibility) : [])];
  const repairable = outcome !== null && outcome.check.status !== "empty" && problems.length > 0;
  const scenario: Scenario | null = outcome?.check.status === "valid" ? outcome.check.scenario : null;

  function download() {
    if (scenario === null) return;
    const url = URL.createObjectURL(new Blob([JSON.stringify(scenario, null, 2)], { type: "application/json" }));
    const link = document.createElement("a");
    link.href = url;
    link.download = `${scenario.id}.json`;
    link.click();
    URL.revokeObjectURL(url);
  }

  return (
    <main className="create">
      <h1>{t("create.title")}</h1>
      <p className="hint">{t("create.intro")}</p>

      <h2>{t("create.step1")}</h2>
      <label htmlFor="idea">{t("create.idea")}</label>
      <textarea id="idea" rows={3} value={idea} placeholder={t("create.ideaPlaceholder")} onChange={(e) => setIdea(e.target.value)} />

      <h2>{t("create.step2")}</h2>
      <button type="button" onClick={() => void copy("prompt", prompt)}>
        {copied === "prompt" ? t("create.copied") : t("create.copy")}
      </button>
      <textarea readOnly rows={10} value={prompt} aria-label={t("create.step2")} />

      <h2>{t("create.step3")}</h2>
      <label htmlFor="answer">{t("create.paste")}</label>
      <textarea id="answer" rows={10} value={text} onChange={(e) => setText(e.target.value)} spellCheck={false} />
      <div className="row">
        <button type="button" className="primary" disabled={checking || text.trim() === ""} onClick={() => void validate()}>{t("create.validate")}</button>
        {repairable && (
          <button type="button" onClick={() => void copy("repair", buildRepairPrompt(idea, text, problems))}>
            {copied === "repair" ? t("create.copied") : t("create.repair")}
          </button>
        )}
      </div>

      <div role="status" aria-live="polite">
        {outcome?.check.status === "empty" && <p className="bad">{t("create.empty")}</p>}
        {outcome !== null && outcome.check.status !== "empty" && problems.length > 0 && (
          <>
            <p className="bad">{t(headerKey(outcome))}</p>
            <ul className="lint">
              {problems.map((p, i) => (
                <li key={i} className="error">{p}</li>
              ))}
            </ul>
          </>
        )}
        {checking && <p className="hint">{t("create.feasibility.running")}</p>}
        {scenario !== null && (
          <>
            <h3>{t("create.title.valid", { title: scenario.title })}</h3>
            {outcome?.feasibility?.status === "feasible" && <p className="ok">{t("create.feasible")}</p>}
            <div className="row">
              <button type="button" onClick={() => onOpenScenario(scenario)}>{t("create.load")}</button>
              <button type="button" onClick={download}>{t("create.download")}</button>
            </div>
          </>
        )}
      </div>
    </main>
  );
}
