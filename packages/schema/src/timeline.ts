import { z } from "zod";
import { MAX_TOTAL_RPS } from "./component";
import { faultSchema } from "./fault";

const setRate = z.object({
  kind: z.literal("set-rate"),
  rps: z.number().nonnegative().max(MAX_TOTAL_RPS),
  /** Client to change; omitted means every Client. */
  client: z.string().min(1).optional(),
});

const injectFault = z.object({
  kind: z.literal("inject-fault"),
  fault: faultSchema,
  /** The Fault is lifted after this long; omitted means it lasts until the end. */
  durationMs: z.number().positive().optional(),
});

export const timelineEventSchema = z.object({
  atMs: z.number().nonnegative(),
  action: z.discriminatedUnion("kind", [setRate, injectFault]),
});

export const timelineSchema = z.object({
  durationMs: z.number().positive(),
  events: z.array(timelineEventSchema).default([]),
});

export type Timeline = z.output<typeof timelineSchema>;
