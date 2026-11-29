import {
  createSimulation,
  TimelineRun,
  type ObjectiveResult,
  type Simulation,
  type Snapshot,
  type TraceEvent,
} from "@sysbox/engine";
import { MAX_TOTAL_RPS, type Design, type RequestClassInput, type Scenario } from "@sysbox/schema";
import { clientRatesAt } from "../model/client-rates";
import { totalClientRps } from "../model/design-stats";

export interface Frame {
  snapshot: Snapshot;
  /** Sampled request movements since the previous frame. */
  trace: TraceEvent[];
  /** True when simulated time could not keep up with the requested speed. */
  behind: boolean;
  /** Request rate each Client is producing right now: the Timeline's, or the Design's times Pressure. */
  clientRps: Record<string, number>;
  /** Notable events seen for the first time this frame; only set while `pauseOnEvents` is on. */
  events?: NotableEvent[];
  /** Only while playing a Scenario's Timeline. */
  timeline?: { durationMs: number; objectives: ObjectiveResult[] };
  /** The Timeline reached its end this frame, and the run stopped. */
  finished?: true;
}

export type NotableEvent = "first-failure" | "queue-pressure";

/** A queue this full counts as under pressure. */
const QUEUE_PRESSURE = 0.8;

export interface RunnerOptions {
  seed?: number;
  requestClasses?: RequestClassInput[];
  /** Largest slice of simulated time advanced in one go. */
  stepMs?: number;
  /** Wall-clock work allowed per tick before the runner stops and reports `behind`. */
  budgetMs?: number;
  clock?: () => number;
}

/** Requests traced per wall-clock second, however much traffic there is; each lives a second or two. */
const PARTICLES_PER_SECOND = 8;

/** Reading the Objectives sorts every latency so far; on a Scenario it is done at most this often while playing. */
const OBJECTIVES_REFRESH_MS = 1000;

/** Simulated time advanced by one `step()`. */
export const STEP_MS = 100;

/** Paces a Simulation against wall time for the Playground: play/pause, speed, Pressure, live edits. */
/** Largest Pressure the slider offers; the simulation weighs requests for this much load up front. */
export const MAX_PRESSURE = 10;

export class PlaygroundRunner {
  speed = 1;
  pressure = 1;
  playing = false;
  /** Pause (once per kind of event) when something notable first happens. */
  pauseOnEvents = false;

  private seenEvents = new Set<NotableEvent>();
  private design: Design;
  private sim: Simulation;
  /** Set while playing a Scenario: its Timeline drives the traffic and Faults, and Pressure does not apply. */
  private scenario: Scenario | null = null;
  private timeline: TimelineRun | null = null;
  private objectives: ObjectiveResult[] = [];
  private objectivesReadAt = Number.NEGATIVE_INFINITY;
  private lastRps = 0;
  private readonly seed: number;
  private requestClasses: RequestClassInput[] | undefined;
  private readonly stepMs: number;
  private readonly budgetMs: number;
  private readonly clock: () => number;

  constructor(design: Design, options: RunnerOptions = {}) {
    this.design = design;
    this.seed = options.seed ?? 1;
    this.requestClasses = options.requestClasses;
    this.stepMs = options.stepMs ?? 50;
    this.budgetMs = options.budgetMs ?? 30;
    this.clock = options.clock ?? (() => performance.now());
    this.sim = this.build();
  }

  /** Starts or resumes; a Timeline that already ended plays again from the start (returns true then). */
  play(): "resumed" | "restarted" {
    const ended = this.timeline?.finished === true;
    if (ended) this.sim = this.build();
    this.playing = true;
    return ended ? "restarted" : "resumed";
  }

  pause() {
    this.playing = false;
  }

  setSpeed(speed: number) {
    if (!(speed > 0) || !Number.isFinite(speed)) throw new Error(`speed must be positive (got ${speed})`);
    this.speed = speed;
  }

  setPressure(multiplier: number) {
    this.pressure = multiplier;
    if (this.scenario === null) this.sim.setRateMultiplier(this.withinCeiling(multiplier));
  }

  /** Changes the traffic mix (a Pressure); this restarts the simulation. A Scenario brings its own mix. */
  setRequestClasses(requestClasses: RequestClassInput[]) {
    this.requestClasses = requestClasses;
    if (this.scenario === null) this.sim = this.build();
  }

  /** Plays a Scenario's Timeline against the Design from the start; null goes back to the free Playground. */
  setScenario(scenario: Scenario | null) {
    this.scenario = scenario;
    this.sim = this.build();
  }

  reset() {
    this.sim = this.build();
  }

  /**
   * Swaps in an edited Design. Parameter-only edits are applied to the running simulation;
   * anything structural (components, connections, edge settings) restarts it.
   */
  updateDesign(next: Design): "live" | "restart" {
    const sameShape = structureOf(next) === structureOf(this.design);
    const previous = new Map(this.design.components.map((c) => [c.id, c]));
    this.design = next;
    // On a Scenario the verdict must be reproducible, so any edit plays the Timeline again from the start.
    if (!sameShape || this.scenario !== null) {
      this.sim = this.build();
      return "restart";
    }
    for (const component of next.components) {
      const before = previous.get(component.id)!;
      if (JSON.stringify(before.params) === JSON.stringify(component.params)) continue;
      if (component.kind === "client") this.sim.setRate(component.id, component.params.rps);
      else this.sim.setParams(component.id, component.params);
    }
    return "live";
  }

  /** Advances a fixed slice of simulated time, ignoring play/pause and speed. */
  step(): Frame {
    this.tuneTraceSampling();
    this.advanceTo(this.sim.now + STEP_MS);
    return this.frame(false, true);
  }

  /** Advances by `wallDeltaMs` of real time (scaled by speed) if playing, and reports the state. */
  tick(wallDeltaMs: number): Frame {
    let behind = false;
    if (this.playing && wallDeltaMs > 0) {
      const end = this.timeline?.durationMs ?? Number.POSITIVE_INFINITY;
      const target = Math.min(end, this.sim.now + wallDeltaMs * this.speed);
      const started = this.clock();
      this.tuneTraceSampling();
      while (this.sim.now < target) {
        if (this.clock() - started >= this.budgetMs) {
          behind = true; // the rest of this wall time is dropped, not owed
          break;
        }
        this.advanceTo(Math.min(target, this.sim.now + this.stepMs));
      }
    }
    const finished = this.playing && this.timeline?.finished === true;
    if (finished) this.playing = false;
    const frame = this.frame(behind, !this.playing || finished);
    if (finished) frame.finished = true;
    if (this.pauseOnEvents && this.playing) {
      const events = this.newEvents(frame.snapshot);
      if (events.length > 0) {
        this.playing = false;
        frame.events = events;
      }
    }
    return frame;
  }

  /** `readNow`: the Objectives are read even if they were a moment ago (the run is stopped or just ended). */
  private frame(behind: boolean, readNow: boolean): Frame {
    const snapshot = this.sim.snapshot();
    this.lastRps = snapshot.window.rps;
    const clientRps = clientRatesAt(this.design, this.scenario?.timeline, snapshot.now, this.pressure);
    const frame: Frame = { snapshot, trace: this.sim.drainTrace(), behind, clientRps };
    if (this.timeline !== null) {
      const at = this.clock();
      if (readNow || at - this.objectivesReadAt >= OBJECTIVES_REFRESH_MS) {
        this.objectives = this.timeline.objectives();
        this.objectivesReadAt = at;
      }
      frame.timeline = { durationMs: this.timeline.durationMs, objectives: this.objectives };
    }
    return frame;
  }

  private advanceTo(timeMs: number) {
    if (this.timeline !== null) this.timeline.advanceTo(timeMs);
    else this.sim.advanceTo(timeMs);
  }

  private newEvents(snapshot: Snapshot): NotableEvent[] {
    const components = Object.values(snapshot.components);
    const present: NotableEvent[] = [];
    if (snapshot.requests.failed > 0 || components.some((c) => c.rejected > 0)) present.push("first-failure");
    if (components.some((c) => c.queueCapacity > 0 && c.queueDepth >= c.queueCapacity * QUEUE_PRESSURE)) {
      present.push("queue-pressure");
    }
    const fresh = present.filter((event) => !this.seenEvents.has(event));
    for (const event of fresh) this.seenEvents.add(event);
    return fresh;
  }

  private build(): Simulation {
    this.seenEvents.clear();
    this.objectives = [];
    this.objectivesReadAt = Number.NEGATIVE_INFINITY;
    if (this.scenario !== null) {
      // Same seed and construction as an Evaluation, so that the end of the run is its verdict.
      this.timeline = new TimelineRun(this.scenario, this.design, this.seed);
      return this.timeline.sim;
    }
    this.timeline = null;
    const sim = createSimulation(this.design, {
      seed: this.seed,
      requestClasses: this.requestClasses,
      keepLatencies: false, // live runs are unbounded; the UI only reads the rolling window
      peakRps: Math.min(MAX_TOTAL_RPS, totalClientRps(this.design) * MAX_PRESSURE),
    });
    sim.setRateMultiplier(this.withinCeiling(this.pressure));
    return sim;
  }

  /** The Pressure, held back so the Clients together never ask for more than the ceiling. */
  private withinCeiling(multiplier: number): number {
    const total = totalClientRps(this.design);
    return total > 0 ? Math.min(multiplier, MAX_TOTAL_RPS / total) : multiplier;
  }

  get weight(): number {
    return this.sim.weight;
  }

  /** Keeps roughly PARTICLES_PER_SECOND traced requests per wall second regardless of load. */
  private tuneTraceSampling() {
    const rps = this.timeline === null ? totalClientRps(this.design) * this.pressure : Math.max(this.lastRps, totalClientRps(this.design));
    const simulatedPerWallSecond = rps * this.speed;
    this.sim.setTraceEvery(Math.max(1, Math.ceil(simulatedPerWallSecond / PARTICLES_PER_SECOND)));
  }
}

function structureOf(design: Design): string {
  return JSON.stringify({
    components: design.components.map((c) => [c.id, c.kind]),
    edges: design.edges,
  });
}
