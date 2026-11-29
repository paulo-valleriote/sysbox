/** What went wrong, for the failures a learner can cause; the UI words it, so it can be translated. */
export type SimulationErrorCode = "rate-ceiling" | "fault-unknown-target" | "fault-needs-edge" | "fault-needs-component";

/** An error with a `code` and `params`; `message` stays an English description for logs and tests. */
export class SimulationError extends Error {
  constructor(
    readonly code: SimulationErrorCode,
    message: string,
    readonly params: Record<string, string | number> = {},
  ) {
    super(message);
    this.name = "SimulationError";
  }
}
