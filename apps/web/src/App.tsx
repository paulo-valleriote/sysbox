import type { Scenario } from "@sysbox/schema";
import { ReactFlowProvider } from "@xyflow/react";
import { lazy, Suspense, useEffect, useMemo, useReducer, useRef, useState } from "react";
import { flushSync } from "react-dom";
import { AppNav, PrefsMenu, type View } from "./components/AppMenu";
import { CanvasPane } from "./components/CanvasPane";
import { Home } from "./components/Home";
import { Inspector } from "./components/Inspector";
import { FileMenu } from "./components/FileMenu";
import { ObjectiveStrip } from "./components/ObjectiveStrip";
import { Palette } from "./components/Palette";
import { StageNotices } from "./components/StageNotices";
import { RunBar } from "./components/RunBar";
import { ScenarioPanel } from "./components/ScenarioPanel";
import { createAutosaver } from "./model/autosave";
import { componentTiming } from "./model/evaluation";
import { createEditor, editorReducer } from "./model/editor";
import { indexedDbStore } from "./model/idb-store";
import { totalClientRps } from "./model/design-stats";
import { lintDesign } from "./model/lint";
import { shortcutFor } from "./model/shortcuts";
import { usePrefs } from "./prefs";
import { BUNDLED_SCENARIOS, scenarioKinds } from "./scenarios";
import { SimContext, type SimView } from "./sim-context";
import { useEvaluation } from "./sim/use-evaluation";
import { useSimulation } from "./sim/use-simulation";
import { PLAYGROUND_KINDS, STARTER_DESIGN } from "./starter";
import { localizeScenario } from "./scenario-text";
import { TRAFFIC_PRESETS } from "./traffic";
import { transitionScreen } from "./view-transition";

function isTypingTarget(target: EventTarget | null): boolean {
  return target instanceof HTMLElement && (target.isContentEditable || ["INPUT", "SELECT", "TEXTAREA"].includes(target.tagName));
}

const COACH_KEY = "sysbox.coach.pressure";

/** Remembered per browser, but the Playground works the same when storage is blocked. */
function readCoachDismissed(): boolean {
  try {
    return localStorage.getItem(COACH_KEY) === "1";
  } catch {
    return false;
  }
}

const CreateScenario = lazy(() => import("./components/CreateScenario").then((m) => ({ default: m.CreateScenario })));

export function App() {
  // The Playground and a Scenario each keep their own Design; only the Playground's is autosaved.
  const [playground, dispatchPlayground] = useReducer(editorReducer, STARTER_DESIGN, createEditor);
  const [scenarioEditor, dispatchScenario] = useReducer(editorReducer, undefined, () => createEditor());
  const [scenario, setScenario] = useState<Scenario | null>(null);
  const { t, locale } = usePrefs();
  const [view, setView] = useState<View>("home");
  const [coachDismissed, setCoachDismissed] = useState(readCoachDismissed);
  const [trafficId, setTrafficId] = useState(TRAFFIC_PRESETS[0]!.id);
  const inScenario = view === "scenario" && scenario !== null;
  const editor = inScenario ? scenarioEditor : playground;
  const dispatch = inScenario ? dispatchScenario : dispatchPlayground;
  const kinds = inScenario ? scenarioKinds(scenario) : PLAYGROUND_KINDS;
  const presetClasses = useMemo(() => TRAFFIC_PRESETS.find((p) => p.id === trafficId)!.classes, [trafficId]);
  const requestClasses = inScenario ? scenario.requestClasses : presetClasses;
  const sim = useSimulation(editor.design, requestClasses, inScenario ? scenario : null);
  const evaluation = useEvaluation(inScenario ? scenario : null, scenarioEditor.design);
  const warnings = useMemo(() => lintDesign(editor.design, locale), [editor.design, locale]);

  function dismissCoach() {
    setCoachDismissed(true);
    try {
      localStorage.setItem(COACH_KEY, "1");
    } catch {
      /* the suggestion just returns on the next visit */
    }
  }

  function openScenario(next: Scenario) {
    setScenario(next);
    dispatchScenario({ type: "load", design: next.design, positions: {} });
    setView("scenario");
  }

  // Restore the Playground's Design from the last visit, then keep saving it.
  const [restored, setRestored] = useState(false);
  const [hasSaved, setHasSaved] = useState(false);
  const autosaver = useMemo(() => createAutosaver(indexedDbStore, 500, (error) => console.warn("autosave failed", error)), []);
  useEffect(() => {
    let cancelled = false;
    indexedDbStore
      .load()
      .then((saved) => {
        if (cancelled || !saved) return;
        dispatchPlayground({ type: "load", ...saved });
        setHasSaved(true);
      })
      .catch((error) => console.warn("could not restore the saved Design", error))
      .finally(() => !cancelled && setRestored(true));
    return () => {
      cancelled = true;
    };
  }, []);
  // A reset saves nothing itself: the Design it replaces must not be written back after the clear.
  const skipNextSave = useRef(false);
  useEffect(() => {
    if (!restored) return;
    if (skipNextSave.current) {
      skipNextSave.current = false;
      return;
    }
    autosaver.schedule(playground.design, playground.positions);
  }, [restored, playground.design, playground.positions, autosaver]);
  useEffect(() => {
    const onHide = () => void autosaver.flush();
    window.addEventListener("pagehide", onHide);
    return () => window.removeEventListener("pagehide", onHide);
  }, [autosaver]);

  /** The Playground goes back to the starter Design and forgets the saved one; a Scenario goes back to its own Design. */
  function resetToInitial() {
    if (inScenario) {
      dispatchScenario({ type: "reset", initial: scenario.design });
      evaluation.reset();
      sim.restoreDefaults();
      return;
    }
    autosaver.cancel();
    skipNextSave.current = true;
    setHasSaved(false);
    void indexedDbStore.clear().catch((error) => console.warn("could not clear the saved Design", error));
    dispatchPlayground({ type: "reset", initial: STARTER_DESIGN });
    setTrafficId(TRAFFIC_PRESETS[0]!.id);
    sim.restoreDefaults();
  }

  const totalRps = totalClientRps(editor.design);

  // Latest values for the keyboard handler, which is attached once.
  const latest = useRef({ editor, sim, dispatch, kinds, active: view === "playground" || inScenario });
  latest.current = { editor, sim, dispatch, kinds, active: view === "playground" || inScenario };
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.altKey || event.metaKey || isTypingTarget(event.target)) return;
      if (event.key === " " && event.target instanceof HTMLButtonElement) return;
      const { editor, sim, dispatch, kinds, active } = latest.current;
      if (!active) return;
      const shortcut = shortcutFor(
        { key: event.key, ctrl: event.ctrlKey, shift: event.shiftKey },
        editor,
        kinds,
      );
      if (shortcut === null) return;
      event.preventDefault();
      if (shortcut.type === "toggle-play") sim.playing ? sim.pause() : sim.play();
      else dispatch(shortcut);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  // A run belongs to the screen it was started on.
  useEffect(() => latest.current.sim.pause(), [view, scenario]);

  const bottleneck = inScenario && evaluation.report?.status === "done" ? (evaluation.report.diagnosis.bottleneck?.component ?? null) : null;
  const bottleneckTiming = bottleneck !== null && evaluation.report?.status === "done" ? componentTiming(evaluation.report.latencyBreakdowns, bottleneck) : null;
  const simView = useMemo<SimView>(
    () => ({
      snapshot: sim.shown ?? sim.frame?.snapshot ?? null,
      clientRps: sim.frame?.clientRps ?? {},
      particles: sim.particles,
      flashes: sim.flashes,
      warnings,
      connectFrom: editor.connectFrom,
      bottleneck,
      bottleneckTiming,
    }),
    [sim.frame, sim.shown, sim.particles, sim.flashes, warnings, editor.connectFrom, bottleneck, bottleneckTiming],
  );

  const localizedScenario = inScenario ? localizeScenario(scenario, locale) : null;
  const liveRun = sim.frame?.timeline === undefined ? undefined : { now: sim.frame.snapshot.now, durationMs: sim.frame.timeline.durationMs, objectives: sim.frame.timeline.objectives };
  // The report judges the whole Timeline, so the live run stops where the learner asked for it.
  const evaluateAndPause = {
    ...evaluation,
    run: () => {
      sim.pause();
      evaluation.run();
    },
  };

  /** From the Home stage the Design morphs into the canvas. */
  const enterPlayground = () => transitionScreen(() => setView("playground"), flushSync);

  const nav = <AppNav view={view} onView={setView} scenarioTitle={scenario === null ? null : localizeScenario(scenario, locale).title} />;

  if (view === "home") {
    return (
      <div className="create-screen">
        <aside className="side">
          {nav}
          <div className="side-footer">
            <PrefsMenu />
          </div>
        </aside>
        <Home
          scenarios={BUNDLED_SCENARIOS}
          canContinue={hasSaved}
          onQuickStart={enterPlayground}
          onContinue={enterPlayground}
          onOpen={openScenario}
          onCreate={() => setView("create")}
        />
      </div>
    );
  }

  if (view === "create") {
    return (
      <div className="create-screen">
        <aside className="side">
          {nav}
          <div className="side-footer">
            <PrefsMenu />
          </div>
        </aside>
        <Suspense fallback={null}>
          <CreateScenario onOpenScenario={openScenario} />
        </Suspense>
      </div>
    );
  }

  return (
    <SimContext.Provider value={simView}>
      <div className="app">
        <RunBar
          sim={sim}
          trafficId={trafficId}
          onTraffic={setTrafficId}
          totalRps={totalRps}
          onScenario={inScenario}
          onReset={resetToInitial}
        />
        <div className="side">
          {nav}
          <Palette kinds={kinds} onAdd={(kind) => dispatch({ type: "add", kind })} />
          <div className="side-footer">
            {!inScenario && <FileMenu editor={editor} onLoad={({ design, positions }) => dispatch({ type: "load", design, positions })} />}
            <PrefsMenu />
          </div>
        </div>
        <main>
          {inScenario && <ObjectiveStrip scenario={localizedScenario!} live={liveRun} evaluated={evaluation.report?.status === "done" ? evaluation.report.objectives : undefined} evaluation={evaluateAndPause} />}
          <div className="stage">
            <ReactFlowProvider>
              <CanvasPane editor={editor} dispatch={dispatch} />
            </ReactFlowProvider>
            <StageNotices sim={sim} connectFrom={editor.connectFrom} coach={!inScenario && !coachDismissed} onDismissCoach={dismissCoach} />
          </div>
        </main>
        {inScenario ? (
          <div className="right">
            <ScenarioPanel
              scenario={localizedScenario!}
              live={liveRun}
              evaluation={evaluateAndPause}
              onReset={resetToInitial}
              onSelect={(id) => dispatchScenario({ type: "select", selection: { kind: "component", id } })}
            />
            <Inspector editor={editor} dispatch={dispatch} history={sim.history} warnings={warnings} baseline={scenario.design} />
          </div>
        ) : (
          <Inspector editor={editor} dispatch={dispatch} history={sim.history} warnings={warnings} />
        )}
      </div>
    </SimContext.Provider>
  );
}
