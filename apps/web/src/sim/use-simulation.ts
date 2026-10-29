import type { Design, RequestClassInput, Scenario } from "@sysbox/schema";
import { useCallback, useEffect, useRef, useState } from "react";
import type { Snapshot } from "@sysbox/engine";
import { DelayedSnapshots, hopDepths } from "./delayed-view";
import { ParticleTracker, travelMsAt, type Flash, type TrackedParticle } from "./particles";
import type { Frame } from "./runner";
import type { FromWorker, ToWorker } from "./protocol";
import { defaultSpeed } from "./speeds";

export interface HistoryPoint {
  t: number;
  p99: number;
  rps: number;
  errorRate: number;
  components: Record<string, { utilization: number; queueDepth: number }>;
}

const HISTORY_LIMIT = 120;
const TRACKER_TICK_MS = 50;

export interface SimulationControls {
  frame: Frame | null;
  /** The latest snapshot, with each component's stats delayed to match its particles' arrival. */
  shown: Snapshot | null;
  history: HistoryPoint[];
  particles: TrackedParticle[];
  flashes: Flash[];
  playing: boolean;
  speed: number;
  pressure: number;
  pauseOnEvents: boolean;
  play(): void;
  pause(): void;
  reset(): void;
  /** Paused at time 0 with speed (5× on a Scenario, 0.5× on the Playground), pressure and pause-on-events back at their defaults. */
  restoreDefaults(): void;
  /** Advances one small slice of simulated time while paused. */
  step(): void;
  setPauseOnEvents(value: boolean): void;
  setSpeed(value: number): void;
  setPressure(value: number): void;
}

/** Runs the engine in a Web Worker and exposes its frames, history and animation particles; with a Scenario it plays the Timeline. */
export function useSimulation(design: Design, requestClasses: RequestClassInput[], scenario: Scenario | null = null): SimulationControls {
  const workerRef = useRef<Worker | null>(null);
  const tracker = useRef(new ParticleTracker());
  const delayed = useRef(new DelayedSnapshots());
  const depths = useRef(hopDepths(design));
  const startSpeed = defaultSpeed(scenario !== null);
  const speedRef = useRef(startSpeed);
  const [shown, setShown] = useState<Snapshot | null>(null);
  const [frame, setFrame] = useState<Frame | null>(null);
  const [history, setHistory] = useState<HistoryPoint[]>([]);
  const [picture, setPicture] = useState<{ particles: TrackedParticle[]; flashes: Flash[] }>({ particles: [], flashes: [] });
  const [playing, setPlaying] = useState(false);
  const [speed, setSpeedState] = useState(startSpeed);
  const [pressure, setPressureState] = useState(1);
  const [pauseOnEvents, setPauseOnEventsState] = useState(false);

  useEffect(() => {
    tracker.current.setSpeed(speed);
    speedRef.current = speed;
  }, [speed]);
  useEffect(() => {
    depths.current = hopDepths(design);
  }, [design]);

  const send = useCallback((message: ToWorker) => workerRef.current?.postMessage(message), []);

  // The worker is created once; later Design and traffic changes are sent as messages below.
  const initial = useRef({ design, requestClasses, scenario });
  useEffect(() => {
    const worker = new Worker(new URL("./worker.ts", import.meta.url), { type: "module" });
    workerRef.current = worker;
    worker.onmessage = ({ data }: MessageEvent<FromWorker>) => {
      const { frame, restarted } = data;
      const { snapshot } = frame;
      const point: HistoryPoint = {
        t: snapshot.now,
        p99: snapshot.window.latencyMs.p99,
        rps: snapshot.window.rps,
        errorRate: snapshot.window.errorRate,
        components: Object.fromEntries(
          Object.entries(snapshot.components).map(([id, c]) => [
            id,
            { utilization: c.servers > 0 ? c.busy / c.servers : 0, queueDepth: c.queueDepth },
          ]),
        ),
      };
      if (frame.events !== undefined || frame.finished) setPlaying(false); // the worker paused itself
      setFrame(frame);
      setHistory((previous) => [...(restarted ? [] : previous), point].slice(-HISTORY_LIMIT));

      if (restarted) {
        tracker.current.clear();
        delayed.current.clear();
      }
      delayed.current.push(performance.now(), snapshot);
      tracker.current.ingest(frame.trace);
    };
    worker.postMessage({ type: "init", ...initial.current } satisfies ToWorker);
    worker.postMessage({ type: "speed", value: startSpeed } satisfies ToWorker);
    return () => {
      worker.terminate();
      workerRef.current = null;
    };
  }, []);

  // Particles move on wall-clock time, so they are advanced on a timer rather than per frame.
  useEffect(() => {
    let shown = -1;
    const timer = setInterval(() => {
      const now = performance.now();
      tracker.current.tick(now);
      const next = delayed.current.view(now, travelMsAt(speedRef.current), (id) => depths.current.get(id) ?? 0);
      setShown((previous) => (previous !== null && next !== null && sameStats(previous, next) ? previous : next));
      if (tracker.current.version !== shown) {
        shown = tracker.current.version;
        setPicture(tracker.current.view());
      }
    }, TRACKER_TICK_MS);
    return () => clearInterval(timer);
  }, []);

  const firstDesign = useRef(true);
  useEffect(() => {
    if (firstDesign.current) {
      firstDesign.current = false;
      return;
    }
    send({ type: "design", design });
  }, [design, send]);

  const firstClasses = useRef(true);
  useEffect(() => {
    if (firstClasses.current) {
      firstClasses.current = false;
      return;
    }
    send({ type: "request-classes", requestClasses });
  }, [requestClasses, send]);

  // After the Design and the traffic mix, so that a switch is one coherent restart on the Scenario.
  const firstScenario = useRef(true);
  useEffect(() => {
    if (firstScenario.current) {
      firstScenario.current = false;
      return;
    }
    send({ type: "scenario", scenario });
    const next = defaultSpeed(scenario !== null);
    setSpeedState(next);
    send({ type: "speed", value: next });
  }, [scenario, send]);

  return {
    frame,
    shown,
    history,
    particles: picture.particles,
    flashes: picture.flashes,
    playing,
    speed,
    pressure,
    pauseOnEvents,
    play: () => {
      setPlaying(true);
      send({ type: "play" });
    },
    pause: () => {
      setPlaying(false);
      send({ type: "pause" });
    },
    reset: () => send({ type: "reset" }),
    restoreDefaults: () => {
      setPlaying(false);
      setSpeedState(defaultSpeed(scenario !== null));
      setPressureState(1);
      setPauseOnEventsState(false);
      send({ type: "pause" });
      send({ type: "reset" });
      send({ type: "speed", value: defaultSpeed(scenario !== null) });
      send({ type: "pressure", value: 1 });
      send({ type: "pause-on-events", value: false });
    },
    step: () => send({ type: "step" }),
    setPauseOnEvents: (value) => {
      setPauseOnEventsState(value);
      send({ type: "pause-on-events", value });
    },
    setSpeed: (value) => {
      setSpeedState(value);
      send({ type: "speed", value });
    },
    setPressure: (value) => {
      setPressureState(value);
      send({ type: "pressure", value });
    },
  };
}

function sameStats(a: Snapshot, b: Snapshot): boolean {
  if (a.now !== b.now) return false;
  const ids = Object.keys(b.components);
  return ids.length === Object.keys(a.components).length && ids.every((id) => a.components[id] === b.components[id] || (a.components[id]?.busy === b.components[id]?.busy && a.components[id]?.queueDepth === b.components[id]?.queueDepth));
}
