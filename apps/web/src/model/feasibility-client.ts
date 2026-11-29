import type { Scenario } from "@sysbox/schema";
import type { Feasibility } from "./create-scenario";

export interface FeasibilityRequest {
  id: number;
  scenario: Scenario;
}

export interface FeasibilityResponse {
  id: number;
  feasibility: Feasibility;
}

/** The slice of `Worker` this module uses, so tests can stand in for it. */
export interface FeasibilityWorker {
  onmessage: ((event: { data: FeasibilityResponse }) => void) | null;
  onerror: ((event: { message?: string }) => void) | null;
  postMessage(request: FeasibilityRequest): void;
  terminate(): void;
}

const GIVE_UP_AFTER_MS = 120_000;
let nextId = 1;

function startWorker(): FeasibilityWorker {
  return new Worker(new URL("./feasibility.worker.ts", import.meta.url), { type: "module" }) as unknown as FeasibilityWorker;
}

/** Runs the feasibility check off the UI thread; a pasted Scenario can take a long time to simulate. */
export function checkFeasibilityAsync(
  scenario: Scenario,
  makeWorker: () => FeasibilityWorker = startWorker,
  giveUpAfterMs = GIVE_UP_AFTER_MS,
): Promise<Feasibility> {
  return new Promise((resolve) => {
    const worker = makeWorker();
    const id = nextId++;
    const finish = (feasibility: Feasibility) => {
      clearTimeout(timer);
      worker.terminate();
      resolve(feasibility);
    };
    const timer = setTimeout(() => finish({ status: "failed", message: "the check took too long" }), giveUpAfterMs);
    worker.onmessage = ({ data }) => {
      if (data.id === id) finish(data.feasibility);
    };
    worker.onerror = (event) => finish({ status: "failed", message: event.message ?? "the check crashed" });
    worker.postMessage({ id, scenario });
  });
}
