import { evaluate, type ObjectiveResult } from "@sysbox/engine";
import { componentKindSchema, MAX_TOTAL_RPS, parseScenario, type ParseIssue, type Scenario } from "@sysbox/schema";

/** A small valid Scenario shown to the LLM as the shape to follow; a test keeps it parseable. */
export const EXAMPLE_SCENARIO = {
  id: "tiny-api",
  title: "Tiny API",
  description: "A small API gets a traffic spike at 30 seconds. Keep it fast and available.",
  requestClasses: [
    { id: "read", share: 0.9, cacheable: true, keyPopularity: { kind: "zipf", keys: 1000, skew: 1.1 } },
    { id: "write", share: 0.1, write: true },
  ],
  availableComponents: ["service", "cache", "database"],
  design: {
    components: [
      { id: "client", kind: "client", params: { rps: 100 } },
      { id: "api", kind: "service", params: { instances: 1, concurrency: 4, serviceTime: { meanMs: 20 } } },
      { id: "db", kind: "database", params: { concurrency: 8, serviceTime: { meanMs: 10 } } },
    ],
    edges: [
      { id: "e1", from: "client", to: "api" },
      { id: "e2", from: "api", to: "db" },
    ],
  },
  timeline: {
    durationMs: 60_000,
    events: [{ atMs: 30_000, action: { kind: "set-rate", rps: 600 } }],
  },
  objectives: [
    { id: "fast", kind: "latency-p99", maxMs: 100, class: "read" },
    { id: "up", kind: "availability", minRatio: 0.99 },
    { id: "cheap", kind: "cost", maxPoints: 40 },
  ],
  referenceDesign: {
    components: [
      { id: "client", kind: "client", params: { rps: 100 } },
      { id: "cache", kind: "cache", params: { concurrency: 64, maxKeys: 1000, serviceTime: { meanMs: 1 } } },
      { id: "api", kind: "service", params: { instances: 2, concurrency: 4, serviceTime: { meanMs: 20 } } },
      { id: "db", kind: "database", params: { concurrency: 8, serviceTime: { meanMs: 10 } } },
    ],
    edges: [
      { id: "e1", from: "client", to: "cache" },
      { id: "e2", from: "cache", to: "api" },
      { id: "e3", from: "api", to: "db" },
    ],
  },
};

/** Instructions an LLM needs to write a Scenario for Sysbox; paste the result into any assistant. */
export function buildPrompt(idea: string): string {
  const topic = idea.trim() === "" ? "(describe the system design challenge here)" : idea.trim();
  return `You write system design Scenarios for Sysbox, an offline simulator where a learner builds a Design from Components and runs it against a scripted Timeline of traffic and failures.

Write ONE Scenario about: ${topic}

Reply with a single JSON object and nothing else (no prose, no code fence).

FORMAT
- id, title, description (the story: what traffic comes, what goes wrong, what matters).
- requestClasses: at least one; each { id, share, sizeKb?, cacheable?, write?, keyPopularity? }. Shares MUST sum to 1. keyPopularity is { "kind": "uniform", "keys": N } or { "kind": "zipf", "keys": N, "skew": S }. A cacheable class needs keyPopularity. A write class is never cached and goes to a database primary.
- availableComponents: the kinds the learner may place, from: ${componentKindSchema.options.join(", ")}.
- design: the STARTING Design, deliberately too weak so the learner has something to fix. { components: [{ id, kind, params }], edges: [{ id, from, to, timeoutMs?, retries?, classes? }] }.
  - A client has params { rps } (all clients together at most ${MAX_TOTAL_RPS}). Other components take { instances, concurrency, serviceTime: { meanMs, distribution?, sigma? } } plus extras: cache { maxKeys, ttlMs }, database { readReplicas, replicaLagMs }, queue { maxMessages, mode: async|sync, delivery: pull|push|fan-out }, serverless-function { coldStartMs, idleMs }. Any capacity component may set maxConnections, autoscale { minInstances, maxInstances }; load-balancer, service, api-gateway and object-storage may also set rateLimitRps. Only a queue holds requests: any other component with every slot busy rejects at once, and a max-queue-depth objective must name a queue (in the design or the referenceDesign).
  - A request follows ONE outgoing edge per hop (round-robin among edges accepting its class). Use edge "classes" to route classes differently. Edges never point into a client. Ids are unique.
- timeline: { durationMs, events: [{ atMs, action }] } where action is { "kind": "set-rate", "rps": N, "client"?: id } or { "kind": "inject-fault", "durationMs"?: N, "fault": { id, target, kind, ... } }. Fault kinds: kill-instances {count}, slow-down {factor>1}, error-rate {ratio}, saturate {ratio} (target a component); network-latency {addedMs, lossRatio?}, partition (target an edge). Fault targets MUST exist in the starting "design".
- objectives: at least one; each has id, kind, optional class and description. Kinds: latency-p50|latency-p95|latency-p99 {maxMs}, availability {minRatio}, error-rate {maxRatio}, throughput {minRps}, cost {maxPoints}, max-queue-depth {component, max}, recovery-time {faultId, maxMs}.
- referenceDesign: a hidden Design that meets EVERY objective (same shape as design). It proves the Scenario is achievable. Keep the whole Timeline modest (a few minutes of simulated time).

EXAMPLE of the shape
${JSON.stringify(EXAMPLE_SCENARIO, null, 2)}`;
}

/** A prompt asking the LLM to fix a Scenario that did not validate. */
export function buildRepairPrompt(idea: string, text: string, problems: string[]): string {
  return `${buildPrompt(idea)}

---
You already wrote this Scenario, but it has problems:
${problems.map((p) => `- ${p}`).join("\n")}

YOUR PREVIOUS ANSWER
${text.trim()}

Fix every problem and reply with the complete corrected JSON object only.`;
}

export type ScenarioCheck =
  | { status: "empty" }
  | { status: "invalid-json"; message: string }
  | { status: "invalid"; issues: ParseIssue[] }
  | { status: "valid"; scenario: Scenario };

/** Removes a Markdown code fence an assistant may have wrapped around the JSON (the outermost one). */
function unfence(text: string): string {
  const fenced = /```(?:json)?\s*([\s\S]*)```/i.exec(text);
  return (fenced ? fenced[1]! : text).trim();
}

/** Reads pasted text as a Scenario: valid JSON first, then the schema. */
export function checkScenarioText(text: string): ScenarioCheck {
  const body = unfence(text);
  if (body === "") return { status: "empty" };
  let json: unknown;
  try {
    json = JSON.parse(body);
  } catch (error) {
    return { status: "invalid-json", message: error instanceof Error ? error.message : "not valid JSON" };
  }
  const result = parseScenario(json);
  return result.ok ? { status: "valid", scenario: result.scenario } : { status: "invalid", issues: result.issues };
}

/** The problems of a failed check, one line each, in the words a repair prompt needs. */
export function problemsOf(check: ScenarioCheck): string[] {
  if (check.status === "invalid-json") return [`The text is not valid JSON: ${check.message}`];
  if (check.status === "invalid") return check.issues.map((i) => (i.path === "" ? i.message : `${i.path}: ${i.message}`));
  return [];
}

export type Feasibility =
  | { status: "no-reference" }
  | { status: "feasible" }
  /** Achievable, but the starting Design already meets every Objective: nothing to learn. */
  | { status: "too-easy" }
  | { status: "infeasible"; failing: ObjectiveResult[] }
  /** The Timeline could not even be run (e.g. Clients together asking for more than the ceiling). */
  | { status: "failed"; message: string };

/** Runs the Scenario's hidden reference design: it must pass every Objective, or the Scenario is unachievable. */
export function checkFeasibility(scenario: Scenario): Feasibility {
  if (scenario.referenceDesign === undefined) return { status: "no-reference" };
  let evaluation;
  try {
    evaluation = evaluate(scenario, { design: scenario.referenceDesign });
  } catch (error) {
    return { status: "failed", message: error instanceof Error ? error.message : String(error) };
  }
  const failing = evaluation.objectives.filter((o) => !o.passed);
  if (failing.length > 0) return { status: "infeasible", failing };
  try {
    return evaluate(scenario).passed ? { status: "too-easy" } : { status: "feasible" };
  } catch (error) {
    return { status: "failed", message: error instanceof Error ? error.message : String(error) };
  }
}

/** Feasibility failures as problems an LLM can act on. */
export function feasibilityProblems(feasibility: Feasibility): string[] {
  if (feasibility.status === "no-reference") return ["Add a referenceDesign that meets every objective."];
  if (feasibility.status === "feasible") return [];
  if (feasibility.status === "too-easy") return ["The starting design already meets every objective. Make it weaker or the objectives stricter, so there is something to fix."];
  if (feasibility.status === "failed") return [`The referenceDesign could not be run against the timeline: ${feasibility.message}`];
  return feasibility.failing.map(
    (o) => `The referenceDesign fails objective "${o.id}" (${o.kind}): measured ${o.actual === null ? "nothing" : Number(o.actual.toFixed(3))}, limit ${o.limit}. Strengthen the referenceDesign or relax the objective.`,
  );
}
