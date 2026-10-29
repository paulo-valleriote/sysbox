import {
  componentSchema,
  designSchema,
  MAX_TOTAL_RPS,
  requestClassSchema,
  type Component,
  type DesignInput,
  type Edge,
  type Fault,
  type RequestClass,
  type RequestClassInput,
} from "@sysbox/schema";
import { SimulationError } from "./errors";
import { EventQueue } from "./event-queue";
import { createKeySampler } from "./key-sampler";
import { createBehavior, type Behavior } from "./behavior";
import { Autoscaler, AUTOSCALE_CHECK_MS } from "./autoscaler";
import { CircuitBreaker } from "./breaker";
import { Faults } from "./faults";
import { combine, Pool } from "./pool";
import { Router } from "./router";
import { createRng, type Rng } from "./rng";
import { Weighting, WEIGHT_THRESHOLD_RPS } from "./weighting";
import { Recorder, WINDOW_MS, type ClassStats } from "./recorder";
import { LatencyProfiler, type LatencyBreakdown, type LatencyProfile } from "./latency-profiler";

export interface SimulationOptions {
  seed: number;
  /** Defaults to a single class named "default". */
  requestClasses?: RequestClassInput[];
  /** Keep every latency so `result()` can report exact percentiles (default true). Off for long live runs. */
  keepLatencies?: boolean;
  /** Records a trace for every Nth request (for animation); 0 or omitted means off. */
  traceEvery?: number;
  /** Real requests each simulated request stands for; omitted means chosen from the request rate (ADR 0003). */
  weight?: number;
  /** Highest total request rate the run will see; the weight is chosen to cope with it. */
  peakRps?: number;
  /** Where the time of the slow requests went; `result().breakdowns` has one entry per profile. Observes only: the run is unchanged. */
  profiles?: LatencyProfile[];
}

export type TraceEvent =
  /** A sampled request was sent over an edge. */
  | { kind: "hop"; at: number; request: number; edge: string }
  /** A sampled request was turned away by a full queue. */
  | { kind: "reject"; at: number; request: number; component: string }
  /** A sampled request finished. */
  | { kind: "end"; at: number; request: number; ok: boolean };

export interface SimulateOptions extends SimulationOptions {
  durationMs: number;
}

export interface Simulation {
  /** Real requests each simulated one stands for; counts are reported at real scale. */
  readonly weight: number;
  /** Current simulated time in ms. */
  readonly now: number;
  /** Processes every event up to `timeMs` and moves the clock there. */
  advanceTo(timeMs: number): void;
  /** Metrics accumulated from time 0 up to `now`. */
  result(): SimulationResult;
  /** Pressure: overrides one Client's request rate (rps), from `now` on. */
  setRate(clientId: string, rps: number): void;
  /** Pressure: scales the request rate of every Client (1 = as designed). */
  setRateMultiplier(multiplier: number): void;
  /** Pressure: changes capacity parameters of a component (instances, serviceTime, ...) from `now` on. */
  setParams(componentId: string, patch: Record<string, unknown>): void;
  /** Injects a Fault from `now` on; it lasts until `clearFault`. */
  injectFault(fault: Fault): void;
  /** Lifts a Fault injected earlier. */
  clearFault(id: string): void;
  /** Changes the trace sampling (every Nth request from now on; 0 turns it off). */
  setTraceEvery(n: number): void;
  /** Trace events recorded since the last call (see `traceEvery`). */
  drainTrace(): TraceEvent[];
  /** Cheap view of the current state for live display: instantaneous values plus a recent window. */
  snapshot(): Snapshot;
}

export { WINDOW_MS, WEIGHT_THRESHOLD_RPS, type ClassStats, type LatencyBreakdown, type LatencyProfile };

export interface ComponentStats {
  /** Requests that reached the component (including rejected ones). */
  arrivals: number;
  /** Turned away: every server busy, a rate limit, or a Queue with no room. */
  rejected: number;
  /** Requests that finished service. */
  served: number;
  /** Fraction of server-time spent busy. */
  utilization: number;
  /** Time-average number of requests waiting or in service (L). */
  meanInSystem: number;
  /** Mean time from arrival to end of service for served requests (W), in ms. */
  meanSojournMs: number;
  maxQueueDepth: number;
  /** Cache only: lookups answered from the cache, and lookups that went downstream. */
  hits?: number;
  misses?: number;
  /** Database only: reads served by a read replica that had not yet applied a recent write. */
  staleReads?: number;
  /** Serverless Function only: requests that waited for a cold container. */
  coldStarts?: number;
}

export interface SimulationResult {
  durationMs: number;
  requests: { generated: number; completed: number; failed: number; inFlight: number };
  /** End-to-end latency of completed requests, in ms. */
  latencyMs: { mean: number; p50: number; p95: number; p99: number };
  /** Time-average number of requests in flight. */
  meanInFlight: number;
  byClass: Record<string, ClassStats>;
  /** Latency percentiles of completed requests per Request class (needs `keepLatencies`). */
  latencyMsByClass: Record<string, { p50: number; p95: number; p99: number }>;
  components: Record<string, ComponentStats>;
  /** One per entry of `profiles`, in order; absent when none were asked for. */
  breakdowns?: LatencyBreakdown[];
}

export interface ComponentSnapshot {
  busy: number;
  servers: number;
  /** Instances running now: with autoscaling, the current size rather than the configured one. */
  instances: number;
  queueDepth: number;
  queueCapacity: number;
  arrivals: number;
  rejected: number;
  served: number;
  /** Cumulative since the start of the run. */
  utilization: number;
  hits?: number;
  misses?: number;
  staleReads?: number;
  coldStarts?: number;
}

export interface Snapshot {
  now: number;
  requests: SimulationResult["requests"];
  /** Requests that finished during the last `spanMs` (at most WINDOW_MS). */
  window: {
    spanMs: number;
    rps: number;
    errorRate: number;
    latencyMs: { p50: number; p95: number; p99: number };
  };
  components: Record<string, ComponentSnapshot>;
}

/** Answers a call; `abandoned` tells that the caller already gave up on it (timed out or moved on to a retry). */
type Done = ((ok: boolean) => void) & { abandoned?: () => boolean };
/** A request in flight; `traceId` is set only for sampled requests. */
type Req = {
  classId: string;
  key: number | undefined;
  write: boolean;
  traceId: number | undefined;
  /** Wait and service ms per Component, kept only when a latency profile wants this request. */
  spent: Float64Array | undefined;
  /** Set while a sync Queue holds the request: who is still waiting for the answer, and since when. */
  waiter?: { done: Done; heldAt: number };
};
type Job = { arrivedAt: number; req: Req; done: Done };

/** Runs a Design for a fixed duration; see `createSimulation`. */
export function simulate(designInput: DesignInput, options: SimulateOptions): SimulationResult {
  if (!Number.isFinite(options.durationMs) || options.durationMs <= 0) {
    throw new Error(`durationMs must be a positive finite number (got ${options.durationMs})`);
  }
  const simulation = createSimulation(designInput, options);
  simulation.advanceTo(options.durationMs);
  return simulation.result();
}

/**
 * Builds a Design under Poisson traffic from its Clients, as a discrete-event simulation
 * that can be advanced in steps.
 *
 * Each request is served by a component (instances x concurrency servers, sampled service
 * time; with every server busy it is turned away, since only a Queue holds requests) and then follows one outgoing edge, chosen round-robin
 * among the edges that accept its class. A component without outgoing edges completes
 * the request. Edges can time out an attempt and retry; abandoned work keeps running.
 */
export function createSimulation(designInput: DesignInput, options: SimulationOptions): Simulation {
  const design = designSchema.parse(designInput);
  const classes: RequestClass[] = (options.requestClasses ?? [{ id: "default", share: 1 }]).map(
    (c) => requestClassSchema.parse(c),
  );
  const rng = createRng(options.seed);
  const events = new EventQueue();
  const keepLatencies = options.keepLatencies ?? true;
  let traceEvery = options.traceEvery ?? 0;
  let trace: TraceEvent[] = [];
  let requestCount = 0;
  let now = 0;

  const baseTotalRps = design.components.reduce((sum, c) => sum + (c.kind === "client" ? c.params.rps : 0), 0);
  const weighting = Weighting.for(options.weight, Math.max(baseTotalRps, options.peakRps ?? 0));
  const scaledLimit = (n: number | undefined) => (n === undefined ? undefined : weighting.toSimulatedCount(n));

  const router = new Router(design.edges);
  const breakers = new Map(
    design.edges.flatMap((e) => (e.breaker === undefined ? [] : [[e.id, new CircuitBreaker(e.breaker)] as const])),
  );
  const componentById = new Map(design.components.map((c) => [c.id, c]));

  // --- request accounting ---
  const recorder = new Recorder(classes.map((c) => c.id), keepLatencies);

  // --- components ---
  const profiler = options.profiles === undefined || options.profiles.length === 0
    ? undefined
    : new LatencyProfiler(design.components.filter((c) => c.kind !== "client").map((c) => c.id), options.profiles);
  const profiledIndex = new Map(design.components.filter((c) => c.kind !== "client").map((c, i) => [c.id, i]));

  /** A server pool and the service time it samples. */
  type Lane = {
    pool: Pool;
    serviceTime: { meanMs: number; distribution: string; sigma: number };
    /** Product of the active slow-down faults. */
    slowdown: number;
  };
  /** What serves a Component: its behavior decides routing and what follows service; the lanes do the work. */
  type Station = { behavior: Behavior<Req>; lanes: Lane[]; maxConnections: number | undefined };

  /** `createdAt`: when its capacity starts counting (a read replica added mid-run). */
  function makeLane(component: Exclude<Component, { kind: "client" }>, createdAt = 0): Lane {
    const p = component.params;
    return {
      pool: new Pool({ servers: weighting.toSimulatedCount(p.instances * p.concurrency) }, createdAt),
      serviceTime: p.serviceTime,
      slowdown: 1,
    };
  }

  const stations = new Map<string, Station>();
  for (const component of design.components) {
    if (component.kind === "client") continue;
    const behavior = createBehavior<Req>(weighting.toSimulatedComponent(component));
    const lanes = Array.from({ length: behavior.laneCount }, () => makeLane(component));
    stations.set(component.id, { behavior, lanes, maxConnections: scaledLimit(component.params.maxConnections) });
  }

  function aggregate({ behavior, lanes }: Station): ComponentStats {
    const total = combine(lanes.map((lane) => lane.pool), now);
    return {
      ...total,
      maxQueueDepth: behavior.held.maxDepth,
      ...behavior.counts(),
    };
  }

  /** Components that queues deliver to; they tell the queue when a server frees up. */
  const feeders = new Map<string, string[]>();
  for (const queue of design.components) {
    if (queue.kind !== "queue") continue;
    for (const to of router.targetsOf(queue.id)) feeders.set(to, [...(feeders.get(to) ?? []), queue.id]);
  }
  const deliverToFeeders = (id: string) => {
    for (const queueId of feeders.get(id) ?? []) deliverBacklog(queueId);
  };

  const hasFreeServer = (id: string) => stations.get(id)!.lanes.some((lane) => lane.pool.hasFreeServer());

  /**
   * Hands queued messages to consumers that have a free server. A busy consumer does not block
   * the others; with no consumer at all, messages are held. A sync Queue's caller is answered
   * by the consumer, and a message whose caller already gave up is dropped.
   */
  function deliverBacklog(queueId: string) {
    const { behavior } = stations.get(queueId)!;
    const messages = behavior.held;
    const hasConsumers = router.hasEdges(queueId);
    while (hasConsumers && messages.size > 0) {
      const held = messages.peek()!;
      const { waiter, ...req } = held;
      if (waiter?.done.abandoned?.()) {
        messages.shift();
        continue;
      }
      const candidates = router.candidates(queueId, req.classId);
      if (candidates.length === 0) {
        messages.shift(); // consumers exist but none takes this class: dropped
        waiter?.done(false);
        continue;
      }
      if (behavior.delivery === "fan-out") {
        messages.shift();
        candidates.forEach((edge, i) => send(edge, i === 0 ? req : { ...req, traceId: undefined }, () => {}));
        continue;
      }
      const edge = router.next(queueId, req.classId, behavior.delivery === "push" ? undefined : (e) => hasFreeServer(e.to));
      if (edge === undefined) break;
      messages.shift();
      if (waiter !== undefined && profiler !== undefined && req.spent !== undefined) {
        profiler.spend(req.spent, profiledIndex.get(queueId)!, now - waiter.heldAt, 0);
      }
      send(edge, req, waiter?.done ?? (() => {}));
    }
  }

  function sampleServiceTime(lane: Lane): number {
    const { meanMs, distribution, sigma } = lane.serviceTime;
    const sampled = distribution === "exponential" ? rng.exponential(meanMs) : rng.lognormal(meanMs, sigma);
    return sampled * lane.slowdown;
  }

  /** Runs a job the lane's pool has already put on a server. */
  function startService(id: string, station: Station, laneIndex: number, job: Job) {
    const lane = station.lanes[laneIndex]!;
    const delay = station.behavior.serviceDelayMs?.(lane.pool.busy, now) ?? 0;
    const serviceMs = sampleServiceTime(lane);
    if (profiler !== undefined && job.req.spent !== undefined) {
      profiler.spend(job.req.spent, profiledIndex.get(id)!, now - job.arrivedAt, delay + serviceMs);
    }
    events.schedule(now + delay + serviceMs, () => {
      lane.pool.release(now, job.arrivedAt);
      const { errorChance } = faults.onComponent(id);
      if (errorChance > 0 && rng.next() < errorChance) job.done(false);
      else afterService(id, station, laneIndex, job);
      deliverToFeeders(id);
    });
  }

  function arrive(id: string, req: Req, done: Done) {
    const station = stations.get(id)!;
    const laneIndex = station.behavior.route(req);
    const lane = station.lanes[laneIndex]!;
    const job: Job = { arrivedAt: now, req, done };
    const inSystem = station.lanes.reduce((sum, l) => sum + l.pool.busy, 0);
    const full = station.maxConnections !== undefined && inSystem >= station.maxConnections;
    if (full || !station.behavior.admits(now)) {
      lane.pool.turnAway(now);
      reject(id, req, done);
      return;
    }
    if (lane.pool.offer(now) === "started") startService(id, station, laneIndex, job);
    else reject(id, req, done);
  }

  function reject(id: string, req: Req, done: Done) {
    if (req.traceId !== undefined) {
      trace.push({ kind: "reject", at: now, request: req.traceId, component: id });
    }
    done(false);
  }

  /** After service: the Component's behavior decides whether the request moves on, is answered, or is held. */
  function afterService(id: string, station: Station, laneIndex: number, job: Job) {
    const decision = station.behavior.afterService(job.req, laneIndex, now);
    switch (decision.kind) {
      case "store":
        job.done(true); // acknowledged: the producer is done, delivery happens later
        station.behavior.held.push(job.req);
        return deliverBacklog(id);
      case "hold":
        station.behavior.held.push({ ...job.req, waiter: { done: job.done, heldAt: now } }); // the caller keeps waiting
        return deliverBacklog(id);
      case "answer":
        return job.done(true);
      case "forward": {
        const { onAnswered } = decision;
        if (onAnswered === undefined) return forward(id, job.req, job.done);
        forward(id, job.req, (ok) => {
          if (ok) onAnswered(now);
          job.done(ok);
        });
      }
    }
  }

  /** After service: no outgoing edge completes the request, otherwise send it on. */
  function forward(id: string, req: Req, done: Done) {
    if (!router.hasEdges(id)) return done(true);
    const edge = router.next(id, req.classId);
    if (edge === undefined) return done(false);
    send(edge, req, done);
  }

  /** One call over an edge: attempts with timeout, retried on failure. */
  function send(edge: Edge, req: Req, done: Done, attempt = 0) {
    const breaker = breakers.get(edge.id);
    if (breaker !== undefined && !breaker.allow(now)) {
      // open: fail at once, which the breaker does not count as a new outcome
      if (attempt >= edge.retries) return done(false);
      return send(edge, req, done, attempt + 1);
    }
    let settled = false;
    const finish: Done = Object.assign(
      (ok: boolean) => {
        if (settled) return;
        settled = true;
        breaker?.record(ok, now);
        if (ok || attempt >= edge.retries) return done(ok);
        send(edge, req, done, attempt + 1);
      },
      { abandoned: () => settled },
    );
    if (edge.timeoutMs !== undefined) events.schedule(now + edge.timeoutMs, () => finish(false));
    if (req.traceId !== undefined) {
      trace.push({ kind: "hop", at: now, request: req.traceId, edge: edge.id });
    }
    const { survival, addedMs } = faults.onEdge(edge.id);
    if (survival < 1 && rng.next() >= survival) return; // lost: the caller only finds out by timing out
    if (addedMs > 0) events.schedule(now + addedMs, () => arrive(edge.to, req, finish));
    else arrive(edge.to, req, finish);
  }

  // --- traffic ---
  function pickClass(rng: Rng): RequestClass {
    let u = rng.next() * classes.reduce((sum, c) => sum + c.share, 0);
    for (const c of classes) {
      u -= c.share;
      if (u < 0) return c;
    }
    return classes[classes.length - 1]!;
  }

  const keySamplers = new Map(
    classes.filter((c) => c.cacheable).map((c) => [c.id, createKeySampler(c.keyPopularity, rng)]),
  );

  function startRequest(clientId: string) {
    const requestClass = pickClass(rng);
    const req: Req = {
      classId: requestClass.id,
      key: keySamplers.get(requestClass.id)?.(),
      write: requestClass.write,
      traceId: traceEvery > 0 && requestCount % traceEvery === 0 ? requestCount : undefined,
      spent: profiler?.track(requestClass.id),
    };
    requestCount++;
    const startedAt = now;
    const finish = recorder.start(requestClass.id, now);
    const finishRequest: Done = (ok) => {
      if (req.traceId !== undefined) trace.push({ kind: "end", at: now, request: req.traceId, ok });
      if (ok && req.spent !== undefined) profiler!.complete(requestClass.id, req.spent, now - startedAt);
      finish(ok, now);
    };
    const edge = router.next(clientId, requestClass.id);
    if (edge === undefined) return finishRequest(false);
    send(edge, req, finishRequest);
  }

  type ClientState = { baseRps: number; override: number | undefined; epoch: number };
  const clients = new Map<string, ClientState>();
  let rateMultiplier = 1;

  const effectiveRps = (c: ClientState) => (c.override ?? c.baseRps) * rateMultiplier;

  /** (Re)starts a Client's Poisson arrivals; older pending arrivals are discarded via the epoch. */
  function scheduleArrivals(clientId: string, client: ClientState) {
    const epoch = ++client.epoch;
    const rps = effectiveRps(client);
    if (rps <= 0) return;
    const meanGapMs = 1000 / weighting.toSimulatedRate(rps);
    const next = () => {
      events.schedule(now + rng.exponential(meanGapMs), () => {
        if (client.epoch !== epoch) return;
        startRequest(clientId);
        next();
      });
    };
    next();
  }
  for (const component of design.components) {
    if (component.kind !== "client") continue;
    const client: ClientState = { baseRps: component.params.rps, override: undefined, epoch: 0 };
    clients.set(component.id, client);
    scheduleArrivals(component.id, client);
  }

  function setRate(clientId: string, rps: number) {
    const client = clients.get(clientId);
    if (client === undefined) throw new Error(`"${clientId}" is not a client`);
    if (!Number.isFinite(rps) || rps < 0) throw new Error(`rps must be a finite number >= 0 (got ${rps})`);
    const others = [...clients].reduce((sum, [id, c]) => sum + (id === clientId ? 0 : effectiveRps(c)), 0);
    if (others + rps * rateMultiplier > MAX_TOTAL_RPS) throw new SimulationError("rate-ceiling", `rate is over the ceiling of ${MAX_TOTAL_RPS} rps in total`, { max: MAX_TOTAL_RPS });
    client.override = rps;
    scheduleArrivals(clientId, client);
  }

  function setRateMultiplier(multiplier: number) {
    if (!Number.isFinite(multiplier) || multiplier < 0) {
      throw new Error(`multiplier must be a finite number >= 0 (got ${multiplier})`);
    }
    const total = [...clients.values()].reduce((sum, c) => sum + (c.override ?? c.baseRps), 0);
    if (total * multiplier > MAX_TOTAL_RPS) throw new SimulationError("rate-ceiling", `rate is over the ceiling of ${MAX_TOTAL_RPS} rps in total`, { max: MAX_TOTAL_RPS });
    rateMultiplier = multiplier;
    for (const [id, client] of clients) scheduleArrivals(id, client);
  }

  // --- faults ---
  const faults = new Faults(
    new Set(stations.keys()),
    new Set(design.edges.map((e) => e.id)),
  );

  /** Pushes a component's parameters, as changed by faults, onto its lanes. */
  function applyCapacity(componentId: string) {
    const component = componentById.get(componentId);
    if (component === undefined || component.kind === "client") return;
    const station = stations.get(componentId)!;
    const { instances, concurrency, serviceTime } = component.params;
    const { killed, freeShare, slowdown } = faults.onComponent(componentId);
    const alive = Math.max(0, instances - killed);
    let servers = Math.floor(alive * concurrency * freeShare);
    if (alive > 0 && servers < 1) servers = 1;
    station.maxConnections = scaledLimit(component.params.maxConnections);
    station.lanes.forEach((lane, laneIndex) => {
      lane.serviceTime = serviceTime;
      lane.slowdown = slowdown;
      lane.pool.resize({ servers: weighting.toSimulatedCount(servers) }, now);
    });
    deliverToFeeders(componentId);
  }

  // --- autoscaling ---
  const scalers = new Map<string, Autoscaler>();
  /** What the learner set as `instances`; with autoscaling the running size drifts from it. */
  const configuredInstances = new Map<string, number>();
  for (const c of design.components) {
    if (c.kind === "client") continue;
    configuredInstances.set(c.id, c.params.instances);
    if (c.params.autoscale !== undefined) scalers.set(c.id, new Autoscaler());
  }
  let autoscaleTicking = false;

  function startAutoscaleTick() {
    if (autoscaleTicking || scalers.size === 0) return;
    autoscaleTicking = true;
    const tick = () => {
      events.schedule(now + AUTOSCALE_CHECK_MS, () => {
        autoscaleCheck();
        tick();
      });
    };
    tick();
  }

  function autoscaleCheck() {
    for (const [id, scaler] of scalers) {
      const component = componentById.get(id)!;
      if (component.kind === "client" || component.params.autoscale === undefined) continue;
      const usage = { busyArea: 0, serverArea: 0 };
      for (const lane of stations.get(id)!.lanes) {
        const totals = lane.pool.totals(now);
        usage.busyArea += totals.busyArea;
        usage.serverArea += totals.serverArea;
      }
      const { instances, autoscale } = component.params;
      const target = scaler.decide(now, instances, autoscale, usage);
      if (target === instances) continue;
      componentById.set(id, { ...component, params: { ...component.params, instances: target } } as Component);
      applyCapacity(id);
    }
  }
  startAutoscaleTick();

  function injectFault(fault: Fault) {
    if (faults.inject(fault)) applyCapacity(fault.target);
  }

  function clearFault(id: string) {
    const { target } = faults.clear(id);
    if (stations.has(target)) applyCapacity(target);
  }

  function setParams(componentId: string, patch: Record<string, unknown>) {
    const component = componentById.get(componentId);
    if (component === undefined) throw new Error(`unknown component "${componentId}"`);
    if (component.kind === "client") throw new Error(`"${componentId}" is a client; use setRate`);
    const merged = componentSchema.parse({
      ...component,
      params: { ...component.params, ...patch },
    });
    if (merged.kind === "client") return;
    // The Playground sends whole params, so `instances` only counts as an edit when it differs from what was configured.
    const edited = typeof patch.instances === "number" && patch.instances !== configuredInstances.get(componentId);
    if (edited) configuredInstances.set(componentId, merged.params.instances);
    const { autoscale } = merged.params;
    const instances = edited
      ? merged.params.instances
      : autoscale === undefined
        ? configuredInstances.get(componentId)!
        : Math.min(autoscale.maxInstances, Math.max(autoscale.minInstances, component.params.instances));
    const next = { ...merged, params: { ...merged.params, instances } } as typeof merged;
    if (autoscale === undefined) scalers.delete(componentId);
    else if (!scalers.has(componentId)) scalers.set(componentId, new Autoscaler());
    componentById.set(componentId, next);
    const station = stations.get(componentId)!;
    station.behavior.reconfigure(weighting.toSimulatedComponent(next));
    while (station.lanes.length < station.behavior.laneCount) {
      station.lanes.push(makeLane(next, now)); // its capacity counts from now, not from time 0
    }
    applyCapacity(componentId);
    deliverToFeeders(componentId);
    startAutoscaleTick();
  }

  // --- run ---
  function advanceTo(timeMs: number) {
    if (!Number.isFinite(timeMs) || timeMs < now) {
      throw new Error(`cannot advance to ${timeMs}: simulation is already at ${now}`);
    }
    while (events.peekTime() <= timeMs) {
      now = events.peekTime();
      events.runNext();
    }
    now = timeMs;
  }

  function result(): SimulationResult {
    const durationMs = now;
    const components: Record<string, ComponentStats> = {};
    for (const [id, station] of stations) components[id] = weighting.toRealStats(aggregate(station));

    const recorded = recorder.result(now);
    return {
      durationMs,
      ...recorded,
      requests: weighting.toRealRequests(recorded.requests),
      meanInFlight: weighting.toReal(recorded.meanInFlight),
      byClass: Object.fromEntries(Object.entries(recorded.byClass).map(([id, c]) => [id, weighting.toRealRequests(c)])),
      components,
      ...(profiler !== undefined && { breakdowns: profiler.result() }),
    };
  }

  function instancesOf(id: string): number {
    const component = componentById.get(id)!;
    return component.kind === "client" ? 1 : component.params.instances;
  }

  function snapshot(): Snapshot {
    const components: Record<string, ComponentSnapshot> = {};
    for (const [id, station] of stations) {
      const { behavior, lanes } = station;
      const total = weighting.toRealStats(aggregate(station));
      components[id] = {
        busy: weighting.toReal(lanes.reduce((sum, lane) => sum + lane.pool.busy, 0)),
        servers: weighting.toReal(lanes.reduce((sum, lane) => sum + lane.pool.capacity.servers, 0)),
        instances: instancesOf(id),
        queueDepth: weighting.toReal(behavior.held.size),
        queueCapacity: weighting.toReal(behavior.held.capacity),
        arrivals: total.arrivals,
        rejected: total.rejected,
        served: total.served,
        utilization: total.utilization,
        ...(total.hits !== undefined && { hits: total.hits, misses: total.misses }),
        ...(total.staleReads !== undefined && { staleReads: total.staleReads }),
        ...(total.coldStarts !== undefined && { coldStarts: total.coldStarts }),
      };
    }
    const window = recorder.window(now);
    return {
      now,
      requests: weighting.toRealRequests(recorder.requests()),
      window: { ...window, rps: weighting.toReal(window.rps) },
      components,
    };
  }

  return {
    weight: weighting.weight,
    get now() {
      return now;
    },
    advanceTo,
    result,
    setRate,
    setRateMultiplier,
    setParams,
    injectFault,
    clearFault,
    snapshot,
    setTraceEvery(n) {
      if (!Number.isInteger(n) || n < 0) throw new Error(`traceEvery must be an integer >= 0 (got ${n})`);
      traceEvery = n;
    },
    drainTrace() {
      const drained = trace;
      trace = [];
      return drained;
    },
  };
}
