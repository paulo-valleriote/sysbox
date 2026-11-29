import type { RequestClassInput } from "@sysbox/schema";

export interface TrafficPreset {
  id: string;
  classes: RequestClassInput[];
}

/** Request mixes the Playground offers; the mix is part of the Pressure the learner controls. */
export const TRAFFIC_PRESETS: TrafficPreset[] = [
  {
    id: "mostly-reads",
    classes: [
      { id: "read", share: 0.9, cacheable: true, keyPopularity: { kind: "zipf", keys: 10_000, skew: 1.1 } },
      { id: "write", share: 0.1, write: true },
    ],
  },
  {
    id: "uniform-reads",
    classes: [{ id: "read", share: 1, cacheable: true, keyPopularity: { kind: "uniform", keys: 10_000 } }],
  },
  {
    id: "write-heavy",
    classes: [
      { id: "read", share: 0.5, cacheable: true, keyPopularity: { kind: "zipf", keys: 10_000, skew: 1.1 } },
      { id: "write", share: 0.5, write: true },
    ],
  },
];
