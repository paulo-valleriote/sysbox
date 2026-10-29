import { tierConcurrency, tierOf, TIERS, type Tier } from "@sysbox/engine";
import type { Component, Design, Edge } from "@sysbox/schema";
import { useId, useState, type Dispatch } from "react";
import { learnEntry } from "../learn";
import type { MessageKey } from "../i18n";
import type { EditorAction, EditorState } from "../model/editor";
import { summarizeDesign } from "../model/design-stats";
import type { LintWarning } from "../model/lint";
import { summaryOf } from "../model/component-summary";
import { changedPaths, fieldPatch, paramFields, readPath, revertPatch, type ParamField } from "../model/param-fields";
import { validateNumber } from "../model/validation";
import { usePrefs } from "../prefs";
import type { HistoryPoint } from "../sim/use-simulation";
import { useSimView } from "../sim-context";
import { InfoTip } from "./InfoTip";
import { Sparkline } from "./Sparkline";
import { panelId, tabId, Tabs } from "./Tabs";

const TABS = ["parameters", "learn", "metrics"] as const;
type Tab = (typeof TABS)[number];

interface Props {
  editor: EditorState;
  dispatch: Dispatch<EditorAction>;
  history: HistoryPoint[];
  warnings: LintWarning[];
  /** The Design the Scenario started with: parameters that differ from it are marked and can be put back. */
  baseline?: Design;
}

export function Inspector({ editor, dispatch, history, warnings, baseline }: Props) {
  const { t } = usePrefs();
  const [tab, setTab] = useState<Tab>("parameters");
  const [advancedOpen, setAdvancedOpen] = useState(false);
  const { selection, design } = editor;
  const component = selection?.kind === "component" ? design.components.find((c) => c.id === selection.id) : undefined;
  const edge = selection?.kind === "edge" ? design.edges.find((e) => e.id === selection.id) : undefined;

  return (
    <aside className="inspector" aria-label={t("inspector.label")}>
      {component ? (
        <>
          <h2>{component.name ?? component.id}</h2>
          <Tabs<Tab> className="tabs" prefix="inspector" ids={TABS} selected={tab} onSelect={setTab} label={(id) => t(`inspector.tab.${id}`)} />
          <div role="tabpanel" id={panelId("inspector")} aria-labelledby={tabId("inspector", tab)}>
            {tab === "parameters" && (
              <ComponentParameters
                component={component}
                start={baseline?.components.find((c) => c.id === component.id)}
                dispatch={dispatch}
                advancedOpen={advancedOpen}
                onAdvancedOpen={setAdvancedOpen}
              />
            )}
            {tab === "learn" && <Learn component={component} />}
            {tab === "metrics" && <Metrics component={component} history={history} />}
          </div>
        </>
      ) : edge ? (
        <EdgeParameters edge={edge} start={baseline?.edges.find((e) => e.id === edge.id)} dispatch={dispatch} />
      ) : (
        <Overview design={design} warnings={warnings} />
      )}
    </aside>
  );
}

function Overview({ design, warnings }: { design: Design; warnings: LintWarning[] }) {
  const { t } = usePrefs();
  const summary = summarizeDesign(design);
  return (
    <>
      <h2>{t("inspector.summary")}</h2>
      <dl className="overview">
        <div><dt>{t("inspector.summary.components")}</dt><dd>{summary.components}</dd></div>
        <div><dt>{t("inspector.summary.connections")}</dt><dd>{summary.connections}</dd></div>
        <div><dt>{t("inspector.summary.instances")}</dt><dd>{summary.instances}</dd></div>
        <div><dt>{t("inspector.summary.clientLoad")}</dt><dd>{t("inspector.summary.reqPerSec", { rps: summary.clientRps })}</dd></div>
      </dl>
      <p className="hint">{t("inspector.overview.hint")}</p>
      <h3>{t("inspector.checks")}</h3>
      {warnings.length === 0 ? (
        <p className="ok">{t("inspector.checks.ok")}</p>
      ) : (
        <ul className="lint">
          {warnings.map((w, i) => (
            <li key={i} className={w.level}>
              {w.message}
            </li>
          ))}
        </ul>
      )}
    </>
  );
}

/** Puts a changed parameter back to where the Scenario started. */
type Revert = { value: string; onRevert(): void };

/** The label of a field, a tooltip saying what it does, and, when it changed, a way back. */
function FieldLabel({ htmlFor, label, help, revert }: { htmlFor: string; label: string; help: string; revert?: Revert }) {
  const { t } = usePrefs();
  const back = revert === undefined ? undefined : t("inspector.revert", { value: revert.value });
  return (
    <div className="field-label">
      <label htmlFor={htmlFor}>{label}</label>
      <InfoTip help={help} />
      {revert !== undefined && (
        <button type="button" className="revert" title={back} aria-label={`${label}: ${back}`} onClick={revert.onRevert}>
          ↺
        </button>
      )}
    </div>
  );
}

function NumberField({
  label,
  help,
  revert,
  value,
  onCommit,
  min,
  max,
  suffix,
  integer,
  optional,
}: {
  label: string;
  help: string;
  revert?: Revert;
  value: number | undefined;
  onCommit(value: number | undefined): void;
  min?: number;
  max?: number;
  suffix?: string;
  integer?: boolean;
  optional?: boolean;
}) {
  const id = useId();
  const { locale } = usePrefs();
  const [draft, setDraft] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const shown = draft ?? (value === undefined ? "" : String(value));
  return (
    <div className={revert === undefined ? "field" : "field changed"}>
      <FieldLabel htmlFor={id} label={label} help={help} revert={revert} />
      <div className="input-row">
        <input
          id={id}
          type="text"
          inputMode="decimal"
          value={shown}
          aria-invalid={error !== null}
          aria-describedby={error !== null ? `${id}-error` : undefined}
          onChange={(event) => {
            const text = event.target.value;
            setDraft(text);
            const check = validateNumber(text, { min, max, integer, optional }, locale);
            setError(check.ok ? null : check.message);
            if (check.ok) onCommit(check.value);
          }}
          onBlur={() => {
            setDraft(null); // back to the last valid value
            setError(null);
          }}
        />
        {suffix && <span className="suffix">{suffix}</span>}
      </div>
      {error !== null && (
        <span id={`${id}-error`} className="field-error" role="alert">
          {error}
        </span>
      )}
    </div>
  );
}

function ChoiceField({
  label,
  help,
  revert,
  value,
  options,
  onChange,
}: {
  label: string;
  help: string;
  revert?: Revert;
  value: string;
  options: { value: string; label: string; disabled?: boolean }[];
  onChange(value: string): void;
}) {
  const id = useId();
  return (
    <div className={revert === undefined ? "field" : "field changed"}>
      <FieldLabel htmlFor={id} label={label} help={help} revert={revert} />
      <select id={id} value={value} onChange={(event) => onChange(event.target.value)}>
        {options.map((o) => (
          <option key={o.value} value={o.value} disabled={o.disabled}>
            {o.label}
          </option>
        ))}
      </select>
    </div>
  );
}

function ComponentParameters({
  component,
  start,
  dispatch,
  advancedOpen,
  onAdvancedOpen,
}: {
  component: Component;
  start: Component | undefined;
  dispatch: Dispatch<EditorAction>;
  advancedOpen: boolean;
  onAdvancedOpen(open: boolean): void;
}) {
  const { t } = usePrefs();
  const set = (patch: Record<string, unknown>) => dispatch({ type: "set-params", id: component.id, patch });
  const changed = changedPaths(component, start);
  const revertOf = (path: string): Revert | undefined => {
    if (start === undefined || !changed.has(path)) return undefined;
    const original = readPath(start.params, path);
    return { value: original === undefined ? t("inspector.empty") : String(original), onRevert: () => set(revertPatch(path, start)) };
  };

  const control = (field: ParamField) => {
    const label = t(`param.${field.id}.label`);
    const help = t(`param.${field.id}.help`);
    const revert = revertOf(field.path);
    const current = readPath(component.params, field.path);
    if (field.options !== undefined) {
      return (
        <ChoiceField
          key={field.path}
          label={label}
          help={help}
          revert={revert}
          value={String(current)}
          options={field.options.map((value) => ({ value, label: t(`param.${field.id}.option.${value}` as MessageKey) }))}
          onChange={(value) => set(fieldPatch(field, value))}
        />
      );
    }
    return (
      <NumberField
        key={field.path}
        label={label}
        help={help}
        revert={revert}
        value={current as number | undefined}
        min={field.min}
        max={field.max}
        integer={field.integer}
        optional={field.optional}
        suffix={field.suffix}
        onCommit={(value) => (value !== undefined || field.optional) && set(fieldPatch(field, value))}
      />
    );
  };

  const fields = paramFields(component.kind);
  const advanced = fields.filter((f) => f.level === "advanced");
  const changedAdvanced = advanced.filter((f) => changed.has(f.path)).length;
  const tier = tierOf(component);
  const tierOption = (value: Tier) => ({
    value,
    label: t("inspector.tier.option", { tier: t(`inspector.tier.${value}`), concurrency: tierConcurrency(component.kind, value)! }),
  });

  return (
    <>
      {fields.filter((f) => f.level === "basic").map(control)}
      {tier !== undefined && (
        <ChoiceField
          label={t("inspector.tier.label")}
          help={t("inspector.tier.help")}
          revert={revertOf("concurrency")}
          value={tier}
          options={[...TIERS.map(tierOption), ...(tier === "custom" ? [{ value: "custom", label: t("inspector.tier.custom"), disabled: true }] : [])]}
          onChange={(value) => set({ concurrency: tierConcurrency(component.kind, value as Tier) })}
        />
      )}
      {advanced.length > 0 && (
        <details className="advanced" open={advancedOpen} onToggle={(event) => onAdvancedOpen(event.currentTarget.open)}>
          <summary>{changedAdvanced === 0 ? t("inspector.advanced") : t("inspector.advancedChanged", { count: changedAdvanced })}</summary>
          {advanced.map(control)}
        </details>
      )}
    </>
  );
}

function EdgeParameters({ edge, start, dispatch }: { edge: Edge; start: Edge | undefined; dispatch: Dispatch<EditorAction> }) {
  const { t } = usePrefs();
  const revertOf = (name: "timeoutMs" | "retries"): Revert | undefined =>
    start === undefined || edge[name] === start[name]
      ? undefined
      : {
          value: start[name] === undefined ? t("inspector.empty") : String(start[name]),
          onRevert: () => dispatch({ type: "set-edge", id: edge.id, patch: { [name]: start[name] } }),
        };
  return (
    <>
      <h2>{t("edge.title", { from: edge.from, to: edge.to })}</h2>
      <p className="hint">{t("edge.hint")}</p>
      <NumberField
        label={t("edge.timeout.label")}
        help={t("edge.timeout.help")}
        revert={revertOf("timeoutMs")}
        optional
        min={1}
        suffix="ms"
        value={edge.timeoutMs}
        onCommit={(v) => dispatch({ type: "set-edge", id: edge.id, patch: { timeoutMs: v } })}
      />
      <NumberField
        label={t("edge.retries.label")}
        help={t("edge.retries.help")}
        revert={revertOf("retries")}
        integer
        min={0}
        value={edge.retries}
        onCommit={(v) => v !== undefined && dispatch({ type: "set-edge", id: edge.id, patch: { retries: v } })}
      />
      <p className="hint">{t("edge.retries.hint")}</p>
    </>
  );
}

function Learn({ component }: { component: Component }) {
  const { t, locale } = usePrefs();
  const entry = learnEntry(locale, component.kind);
  return (
    <div className="learn">
      <h3>{entry.label}</h3>
      <p>{entry.models}</p>
      <h4>{t("inspector.learn.knobs")}</h4>
      <ul>{entry.knobs.map((k) => <li key={k}>{k}</li>)}</ul>
      <h4>{t("inspector.learn.watch")}</h4>
      <ul>{entry.watch.map((w) => <li key={w}>{w}</li>)}</ul>
    </div>
  );
}

function Metrics({ component, history }: { component: Component; history: HistoryPoint[] }) {
  const { t } = usePrefs();
  const { snapshot } = useSimView();
  const stats = snapshot?.components[component.id];
  if (component.kind === "client") {
    return <p className="hint">{t("metrics.client")}</p>;
  }
  const capacity = (
    <dl>
      <dt>{t("metrics.capacity")}</dt><dd>{summaryOf(component)}</dd>
      <dt>{t("metrics.instances")}</dt>
      <dd>
        {stats?.instances ?? component.params.instances}
        {component.params.autoscale && ` / ${component.params.autoscale.maxInstances}`}
      </dd>
    </dl>
  );
  if (!stats) {
    return (
      <div className="metrics">
        {capacity}
        <p className="hint">{t("metrics.pressPlay")}</p>
      </div>
    );
  }
  const series = history.map((h) => h.components[component.id]);
  return (
    <div className="metrics">
      {capacity}
      <dl>
        <dt>{t("metrics.busy")}</dt><dd>{+stats.busy.toFixed(1)} / {stats.servers}</dd>
        {stats.queueCapacity > 0 && (
          <>
            <dt>{t("metrics.queueDepth")}</dt><dd>{stats.queueDepth} / {stats.queueCapacity}</dd>
          </>
        )}
        <dt>{t("metrics.arrivals")}</dt><dd>{stats.arrivals}</dd>
        <dt>{t("metrics.served")}</dt><dd>{stats.served}</dd>
        <dt>{t("metrics.rejected")}</dt><dd className={stats.rejected > 0 ? "bad" : undefined}>{stats.rejected}</dd>
        <dt>{t("metrics.utilization")}</dt><dd>{Math.round(stats.utilization * 100)}%</dd>
        {stats.hits !== undefined && stats.misses !== undefined && (
          <>
            <dt>{t("metrics.hitRatio")}</dt>
            <dd>{stats.hits + stats.misses > 0 ? `${Math.round((stats.hits / (stats.hits + stats.misses)) * 100)}%` : "-"}</dd>
          </>
        )}
        {stats.coldStarts !== undefined && (
          <>
            <dt>{t("metrics.coldStarts")}</dt><dd>{stats.coldStarts}</dd>
          </>
        )}
        {stats.staleReads !== undefined && (
          <>
            <dt>{t("metrics.staleReads")}</dt><dd>{stats.staleReads}</dd>
          </>
        )}
      </dl>
      <h4>{t("metrics.utilizationChart")}</h4>
      <Sparkline label={t("metrics.utilizationOverTime")} max={1} values={series.map((s) => s?.utilization ?? 0)} />
      {stats.queueCapacity > 0 && (
        <>
          <h4>{t("metrics.queueChart")}</h4>
          <Sparkline label={t("metrics.queueOverTime")} values={series.map((s) => s?.queueDepth ?? 0)} />
        </>
      )}
    </div>
  );
}
