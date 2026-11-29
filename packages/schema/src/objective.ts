import { z } from "zod";

const ratio = z.number().min(0).max(1);

const base = {
  id: z.string().min(1),
  description: z.string().optional(),
  /** Restrict the check to one Request class. */
  class: z.string().min(1).optional(),
};

export const objectiveSchema = z.discriminatedUnion("kind", [
  z.object({ ...base, kind: z.literal("latency-p50"), maxMs: z.number().positive() }),
  z.object({ ...base, kind: z.literal("latency-p95"), maxMs: z.number().positive() }),
  z.object({ ...base, kind: z.literal("latency-p99"), maxMs: z.number().positive() }),
  z.object({ ...base, kind: z.literal("availability"), minRatio: ratio }),
  z.object({ ...base, kind: z.literal("throughput"), minRps: z.number().positive() }),
  z.object({ ...base, kind: z.literal("error-rate"), maxRatio: ratio }),
  /** Total Cost points of the Design. */
  z.object({ ...base, kind: z.literal("cost"), maxPoints: z.number().positive() }),
  z.object({
    ...base,
    kind: z.literal("max-queue-depth"),
    component: z.string().min(1),
    max: z.number().nonnegative(),
  }),
  /** Time to return to normal after the given Fault is lifted. */
  z.object({
    ...base,
    kind: z.literal("recovery-time"),
    faultId: z.string().min(1),
    maxMs: z.number().positive(),
  }),
]);

export type Objective = z.output<typeof objectiveSchema>;
