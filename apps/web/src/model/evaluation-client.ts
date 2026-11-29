import type { Design, Scenario } from "@sysbox/schema";
import type { EvaluationReport } from "./evaluation";

export interface EvaluationRequest {
  id: number;
  scenario: Scenario;
  design: Design;
}

export interface EvaluationResponse {
  id: number;
  report: EvaluationReport;
}

/** The slice of `Worker` this module uses, so tests can stand in for it. */
export interface EvaluationWorker {
  onmessage: ((event: { data: EvaluationResponse }) => void) | null;
  onerror: ((event: { message?: string }) => void) | null;
  postMessage(request: EvaluationRequest): void;
  terminate(): void;
}

const GIVE_UP_AFTER_MS = 120_000;
let nextId = 1;

function startWorker(): EvaluationWorker {
  return new Worker(new URL("./evaluation.worker.ts", import.meta.url), { type: "module" }) as unknown as EvaluationWorker;
}

/** Evaluates a Design off the UI thread; a long Timeline can take seconds to simulate. */
export function evaluateAsync(
  scenario: Scenario,
  design: Design,
  makeWorker: () => EvaluationWorker = startWorker,
  giveUpAfterMs = GIVE_UP_AFTER_MS,
): Promise<EvaluationReport> {
  return new Promise((resolve) => {
    const worker = makeWorker();
    const id = nextId++;
    const finish = (report: EvaluationReport) => {
      clearTimeout(timer);
      worker.terminate();
      resolve(report);
    };
    const timer = setTimeout(() => finish({ status: "failed", message: "the evaluation took too long", failure: { code: "timeout", params: {} } }), giveUpAfterMs);
    worker.onmessage = ({ data }) => {
      if (data.id === id) finish(data.report);
    };
    worker.onerror = (event) => finish({ status: "failed", message: event.message ?? "the evaluation crashed", failure: { code: "crashed", params: {} } });
    worker.postMessage({ id, scenario, design });
  });
}
