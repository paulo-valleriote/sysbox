import { z } from "zod";

export const keyPopularitySchema = z.discriminatedUnion("kind", [
  z.object({ kind: z.literal("uniform"), keys: z.int().min(1) }),
  z.object({ kind: z.literal("zipf"), keys: z.int().min(1), skew: z.number().positive() }),
]);

export const requestClassSchema = z.object({
  id: z.string().min(1),
  /** Fraction of traffic in this class; shares of a Scenario sum to 1. */
  share: z.number().positive().max(1),
  sizeKb: z.number().positive().default(1),
  cacheable: z.boolean().default(false),
  /** Writes go only to a Database primary; reads may be served by its read replicas. */
  write: z.boolean().default(false),
  keyPopularity: keyPopularitySchema.default({ kind: "uniform", keys: 1000 }),
});

export type RequestClass = z.output<typeof requestClassSchema>;
export type RequestClassInput = z.input<typeof requestClassSchema>;
