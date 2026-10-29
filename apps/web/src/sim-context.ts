import type { Snapshot } from "@sysbox/engine";
import { createContext, useContext } from "react";
import type { LintWarning } from "./model/lint";
import type { Flash, TrackedParticle } from "./sim/particles";

export interface SimView {
  snapshot: Snapshot | null;
  /** Request rate each Client is producing right now. */
  clientRps: Record<string, number>;
  particles: TrackedParticle[];
  flashes: Flash[];
  warnings: LintWarning[];
  /** Component a keyboard connection started from. */
  connectFrom: string | null;
  /** Component the last Evaluation names as the bottleneck. */
  bottleneck: string | null;
  /** Where the slow requests spent their time in the bottleneck, when the Evaluation measured it. */
  bottleneckTiming: { waitMs: number; serviceMs: number } | null;
}

export const SimContext = createContext<SimView>({
  snapshot: null,
  clientRps: {},
  particles: [],
  flashes: [],
  warnings: [],
  connectFrom: null,
  bottleneck: null,
  bottleneckTiming: null,
});

export const useSimView = () => useContext(SimContext);
