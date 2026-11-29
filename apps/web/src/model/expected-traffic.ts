import { timelineRates } from "@sysbox/engine";
import type { Scenario } from "@sysbox/schema";

/** Request rate of one Request class: where the Timeline starts and the highest it gets. */
export interface ClassTraffic {
  class: string;
  fromRps: number;
  peakRps: number;
}

/**
 * Contract: rps per Request class, in `requestClasses` order.
 * - Total rps comes from the engine's `timelineRates` (sum of the Clients' `params.rps` in `scenario.design`, then each `set-rate` event); a class gets `total * share`.
 * - `fromRps` is the total at time 0 (events at atMs 0 count as the start); `peakRps` is the highest total from then on.
 * - Reads only `scenario.design` and `scenario.timeline`, never the learner's edited Design.
 */
export function expectedTraffic(scenario: Scenario): ClassTraffic[] {
  const { design, timeline, requestClasses } = scenario;
  const { initialRps, steps } = timelineRates(design, timeline);
  const started = steps.filter((step) => step.atMs <= 0);
  const fromRps = started.length > 0 ? started[started.length - 1]!.rps : initialRps;
  const peakRps = Math.max(fromRps, ...steps.filter((step) => step.atMs > 0).map((step) => step.rps));
  return requestClasses.map((c) => ({ class: c.id, fromRps: fromRps * c.share, peakRps: peakRps * c.share }));
}
