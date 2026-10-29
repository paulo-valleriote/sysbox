import type { ObjectiveResult } from "@sysbox/engine";
import { liveStatus } from "./evaluation";

/** Where an Objective stands: judged by an Evaluation, measured so far on the live run, or not measured yet. */
export type ObjectiveState = "pass" | "fail" | "live-within" | "live-over" | "pending";

export function objectiveState(result: ObjectiveResult | undefined, measured: ObjectiveResult | undefined, finished: boolean): ObjectiveState {
  if (result !== undefined) return result.passed ? "pass" : "fail";
  if (measured === undefined) return "pending";
  const status = liveStatus(measured, finished);
  return status === "within" ? "live-within" : status === "over" ? "live-over" : "pending";
}
