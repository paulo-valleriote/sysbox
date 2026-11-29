import { designSchema, type Design, type DesignInput, type Objective, type Scenario } from "@sysbox/schema";
import { designCost } from "./cost";
import { createSimulation, type LatencyProfile, type Simulation, type SimulationResult, type Snapshot } from "./simulate";

export interface ObjectiveResult {
  id: string;
  kind: Objective["kind"];
  passed: boolean;
  /** What was measured (ms, ratio, rps, points, requests, ms to recover); null when it could not be measured. */
  actual: number | null;
  /** The bound the Objective sets. */
  limit: number;
}

const SAMPLE_EVERY_MS = 1000;
/** Error rate at or below which a run counts as back to normal (unless it was worse before the Fault). */
const NORMAL_ERROR_RATE = 0.01;

type Sample = { at: number; window: Snapshot["window"] };
type FaultTimes = Map<string, { injectedAt: number; liftedAt: number | undefined; before: Sample | undefined }>;
type Step = { at: number; order: number; run: () => void };

/**
 * A Scenario's Timeline playing against a Design, advanced in as many slices as the caller likes:
 * rate changes and Faults are applied as their time comes. Evaluation runs it to the end; the
 * live view reads `objectives()` along the way, so both measure the same thing. A Fault aimed at
 * a Component or edge the Design does not have is skipped: there is nothing there to break.
 */
export class TimelineRun {
  readonly sim: Simulation;
  readonly durationMs: number;
  private readonly samples: Sample[] = [];
  private readonly faultTimes: FaultTimes = new Map();
  private readonly steps: Step[] = [];
  private next = 0;
  private readonly cost: number;

  /** `profiles` only watch (see `SimulationOptions`): the run does not depend on them. */
  constructor(scenario: Scenario, designInput: DesignInput, seed: number, profiles?: LatencyProfile[]) {
    const design = designSchema.parse(designInput);
    this.cost = designCost(design);
    this.durationMs = scenario.timeline.durationMs;
    const clients = design.components.filter((c) => c.kind === "client").map((c) => c.id);
    this.sim = createSimulation(design, {
      seed,
      requestClasses: scenario.requestClasses,
      peakRps: peakRps(design, scenario.timeline),
      profiles,
    });
    const sim = this.sim;
    const targets = new Set([...design.components.map((c) => c.id), ...design.edges.map((e) => e.id)]);
    const { durationMs } = this;
    const { samples, faultTimes, steps } = this;

    for (let at = SAMPLE_EVERY_MS; at <= durationMs; at += SAMPLE_EVERY_MS) {
      steps.push({ at, order: 2, run: () => samples.push({ at, window: sim.snapshot().window }) });
    }
    for (const { atMs, action } of scenario.timeline.events) {
      if (atMs > durationMs) continue;
      if (action.kind === "set-rate") {
        steps.push({
          at: atMs,
          order: 1,
          run: () => {
            for (const id of action.client === undefined ? clients : [action.client]) if (clients.includes(id)) sim.setRate(id, action.rps);
          },
        });
        continue;
      }
      const { fault, durationMs: lasts } = action;
      if (!targets.has(fault.target)) continue;
      const liftedAt = lasts === undefined ? undefined : atMs + lasts;
      steps.push({
        at: atMs,
        order: 1,
        run: () => {
          faultTimes.set(fault.id, { injectedAt: atMs, liftedAt, before: samples.at(-1) });
          sim.injectFault(fault);
        },
      });
      if (liftedAt !== undefined && liftedAt <= durationMs) steps.push({ at: liftedAt, order: 0, run: () => sim.clearFault(fault.id) });
    }
    steps.sort((a, b) => a.at - b.at || a.order - b.order);
    this.scenarioObjectives = scenario.objectives;
  }

  private readonly scenarioObjectives: Objective[];

  /** Simulated time reached so far. */
  get now(): number {
    return this.sim.now;
  }

  get finished(): boolean {
    return this.sim.now >= this.durationMs;
  }

  /** Plays the Timeline up to `timeMs` (never past its end); the steps that fall on the way are applied in order. */
  advanceTo(timeMs: number) {
    const target = Math.min(timeMs, this.durationMs);
    while (this.next < this.steps.length && this.steps[this.next]!.at <= target) {
      const step = this.steps[this.next++]!;
      this.sim.advanceTo(step.at);
      step.run();
    }
    this.sim.advanceTo(target);
  }

  result(): SimulationResult {
    return this.sim.result();
  }

  /** Each Objective measured over the Timeline played so far (at the end, the verdict). */
  objectives(): ObjectiveResult[] {
    const result = this.sim.result();
    return this.scenarioObjectives.map((o) => check(o, result, this.cost, this.samples, this.faultTimes));
  }
}

/** What the Clients ask for in total: at the start and after each `set-rate` event of the Timeline, in time order. */
export function timelineRates(design: Design, timeline: Scenario["timeline"]): { initialRps: number; steps: { atMs: number; rps: number }[] } {
  const rates = new Map(design.components.flatMap((c) => (c.kind === "client" ? [[c.id, c.params.rps] as const] : [])));
  const total = () => [...rates.values()].reduce((a, b) => a + b, 0);
  const initialRps = total();
  const changes = timeline.events.flatMap((e) => (e.action.kind === "set-rate" && e.atMs <= timeline.durationMs ? [{ atMs: e.atMs, ...e.action }] : []));
  const steps = changes
    .sort((a, b) => a.atMs - b.atMs)
    .map((change) => {
      for (const id of change.client === undefined ? [...rates.keys()] : [change.client]) if (rates.has(id)) rates.set(id, change.rps);
      return { atMs: change.atMs, rps: total() };
    });
  return { initialRps, steps };
}

/** Highest total request rate the Timeline asks of the Clients; it decides how requests are weighted. */
function peakRps(design: Design, timeline: Scenario["timeline"]): number {
  const { initialRps, steps } = timelineRates(design, timeline);
  return Math.max(initialRps, ...steps.map((step) => step.rps));
}

function check(
  o: Objective,
  result: SimulationResult,
  cost: number,
  samples: Sample[],
  faults: FaultTimes,
): ObjectiveResult {
  const counts = o.class === undefined ? result.requests : result.byClass[o.class]!;
  const finished = counts.completed + counts.failed;
  const latency = o.class === undefined ? result.latencyMs : result.latencyMsByClass[o.class]!;
  const at = (kind: ObjectiveResult["kind"], actual: number | null, limit: number, passed: boolean): ObjectiveResult => ({
    id: o.id,
    kind,
    actual,
    limit,
    passed,
  });
  switch (o.kind) {
    case "latency-p50":
    case "latency-p95":
    case "latency-p99": {
      const actual = latency[o.kind.slice(-3) as "p50" | "p95" | "p99"];
      return at(o.kind, actual, o.maxMs, actual <= o.maxMs);
    }
    case "availability": {
      const actual = finished === 0 ? 1 : counts.completed / finished;
      return at(o.kind, actual, o.minRatio, actual >= o.minRatio);
    }
    case "error-rate": {
      const actual = finished === 0 ? 0 : counts.failed / finished;
      return at(o.kind, actual, o.maxRatio, actual <= o.maxRatio);
    }
    case "throughput": {
      const actual = (counts.completed / result.durationMs) * 1000;
      return at(o.kind, actual, o.minRps, actual >= o.minRps);
    }
    case "cost":
      return at(o.kind, cost, o.maxPoints, cost <= o.maxPoints);
    case "max-queue-depth": {
      const actual = result.components[o.component]?.maxQueueDepth ?? null;
      return at(o.kind, actual, o.max, actual !== null && actual <= o.max);
    }
    case "recovery-time": {
      const actual = recoveryMs(faults.get(o.faultId), samples);
      return at(o.kind, actual, o.maxMs, actual !== null && actual <= o.maxMs);
    }
  }
}

/**
 * Ms from the Fault being lifted until a sample of the recent window looks normal again
 * (error rate low, p99 not much above what it was before). The window spans a few seconds,
 * so this cannot be shorter than the time it takes the Fault's failures to leave it.
 */
function recoveryMs(
  fault: { liftedAt: number | undefined; before: Sample | undefined } | undefined,
  samples: Sample[],
): number | null {
  if (fault?.liftedAt === undefined) return null;
  const before = fault.before?.window;
  const maxErrorRate = Math.max(NORMAL_ERROR_RATE, (before?.errorRate ?? 0) * 2);
  const maxP99 = before === undefined ? Infinity : Math.max(before.latencyMs.p99 * 2, before.latencyMs.p99 + 50);
  const normal = samples.find(
    (s) => s.at >= fault.liftedAt! && s.window.rps > 0 && s.window.errorRate <= maxErrorRate && s.window.latencyMs.p99 <= maxP99,
  );
  return normal === undefined ? null : normal.at - fault.liftedAt;
}
