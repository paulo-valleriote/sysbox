import type { Design, RequestClassInput, Scenario } from "@sysbox/schema";
import type { Frame } from "./runner";

export type ToWorker =
  | { type: "init"; design: Design; requestClasses: RequestClassInput[]; scenario: Scenario | null }
  | { type: "design"; design: Design }
  | { type: "request-classes"; requestClasses: RequestClassInput[] }
  /** Play this Scenario's Timeline (null: the free Playground). Starts the run over. */
  | { type: "scenario"; scenario: Scenario | null }
  | { type: "play" }
  | { type: "pause" }
  | { type: "reset" }
  | { type: "step" }
  | { type: "pause-on-events"; value: boolean }
  | { type: "speed"; value: number }
  | { type: "pressure"; value: number };

export type FromWorker = {
  type: "frame";
  frame: Frame;
  /** The simulation started over (structural edit, new traffic mix or reset). */
  restarted: boolean;
};
