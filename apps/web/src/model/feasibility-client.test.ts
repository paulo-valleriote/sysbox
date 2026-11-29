import { describe, expect, it } from "vitest";
import { checkScenarioText, EXAMPLE_SCENARIO } from "./create-scenario";
import { checkFeasibilityAsync, type FeasibilityWorker } from "./feasibility-client";

const scenario = () => {
  const check = checkScenarioText(JSON.stringify(EXAMPLE_SCENARIO));
  if (check.status !== "valid") throw new Error("fixture");
  return check.scenario;
};

/** A worker that answers each request the way the real one would, when told to. */
function fakeWorker(behavior: "answer" | "crash" | "silent") {
  const worker = {
    terminated: false,
    onmessage: null as FeasibilityWorker["onmessage"],
    onerror: null as FeasibilityWorker["onerror"],
    postMessage(request: { id: number }) {
      if (behavior === "answer") queueMicrotask(() => worker.onmessage?.({ data: { id: request.id, feasibility: { status: "feasible" } } }));
      if (behavior === "crash") queueMicrotask(() => worker.onerror?.({ message: "boom" }));
    },
    terminate() {
      worker.terminated = true;
    },
  };
  return worker;
}

describe("checkFeasibilityAsync", () => {
  it("returns what the worker found and shuts the worker down", async () => {
    const worker = fakeWorker("answer");
    await expect(checkFeasibilityAsync(scenario(), () => worker)).resolves.toEqual({ status: "feasible" });
    expect(worker.terminated).toBe(true);
  });

  it("reports a crashed worker as a failed check instead of throwing", async () => {
    const worker = fakeWorker("crash");
    const result = await checkFeasibilityAsync(scenario(), () => worker);
    expect(result).toEqual({ status: "failed", message: expect.stringContaining("boom") });
    expect(worker.terminated).toBe(true);
  });

  it("gives up on a worker that never answers", async () => {
    const worker = fakeWorker("silent");
    const result = await checkFeasibilityAsync(scenario(), () => worker, 20);
    expect(result).toEqual({ status: "failed", message: expect.stringMatching(/took too long/) });
    expect(worker.terminated).toBe(true);
  });
});
