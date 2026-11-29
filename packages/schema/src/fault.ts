import { z } from "zod";

// `target` is a component id for kill-instances/slow-down/error-rate/saturate
// and an edge id for network-latency/partition; the Scenario checks it exists.
const base = { id: z.string().min(1), target: z.string().min(1) };

export const faultSchema = z.discriminatedUnion("kind", [
  z.object({ ...base, kind: z.literal("kill-instances"), count: z.int().min(1) }),
  /** Multiplies service time. */
  z.object({ ...base, kind: z.literal("slow-down"), factor: z.number().gt(1) }),
  z.object({ ...base, kind: z.literal("error-rate"), ratio: z.number().gt(0).max(1) }),
  /** Adds latency to an edge and optionally drops a fraction of requests (packet loss). */
  z.object({
    ...base,
    kind: z.literal("network-latency"),
    addedMs: z.number().nonnegative(),
    lossRatio: z.number().min(0).max(1).default(0),
  }),
  z.object({ ...base, kind: z.literal("partition") }),
  /** Consumes a fraction of the Component's capacity. */
  z.object({ ...base, kind: z.literal("saturate"), ratio: z.number().gt(0).lt(1) }),
]);

export type Fault = z.output<typeof faultSchema>;
