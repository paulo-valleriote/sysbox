import { z } from "zod";

export const serviceTimeSchema = z.object({
  meanMs: z.number().positive(),
  distribution: z.enum(["lognormal", "exponential"]).default("lognormal"),
  /** Shape of the lognormal (std dev of the underlying normal); ignored for exponential. */
  sigma: z.number().nonnegative().default(0.5),
});

export const autoscaleSchema = z
  .object({
    minInstances: z.int().min(1).default(1),
    maxInstances: z.int().min(1),
    /** Busy fraction of the servers it aims for; it adds instances above it and removes them well below. */
    targetUtilization: z.number().gt(0).lt(1).default(0.6),
    /** After changing size, it waits this long before removing instances (adding is immediate). */
    cooldownMs: z.number().nonnegative().default(30_000),
  })
  .refine((a) => a.minInstances <= a.maxInstances, { message: "minInstances must not exceed maxInstances" });

const capacityParams = z.object({
  instances: z.int().min(1).default(1),
  /** Concurrent requests served per instance. */
  concurrency: z.int().min(1).default(1),
  serviceTime: serviceTimeSchema,
  /** Grows and shrinks `instances` (within bounds) to follow load. */
  autoscale: autoscaleSchema.optional(),
  /** Most requests held at once (in service) across all instances; beyond it requests are turned away. */
  maxConnections: z.int().min(1).optional(),
});

const databaseParams = capacityParams.extend({
  readReplicas: z.int().min(0).default(0),
  replicaLagMs: z.number().nonnegative().default(0),
});

const cacheParams = capacityParams.extend({
  /** Distinct keys held at once; the least recently used is evicted beyond it. */
  maxKeys: z.int().min(1).default(1000),
  /** Entries expire this long after being stored; omitted means they never expire. */
  ttlMs: z.number().positive().optional(),
});

const queueParams = capacityParams.extend({
  /** Messages held for consumers; beyond it producers are turned away. */
  maxMessages: z.int().min(1).default(100_000),
  /**
   * async: the producer is acknowledged at once and consumers take messages later.
   * sync: the caller waits in line (the wait counts in its Latency) and is answered by the consumer;
   * a message whose caller already gave up is dropped.
   */
  mode: z.enum(["sync", "async"]).default("async"),
  /**
   * pull: one consumer takes each message when it has a free server.
   * push: each message goes to the next consumer at once, even a busy one.
   * fan-out: every consumer gets its own copy at once (async only; a sync Queue delivers it as pull).
   */
  delivery: z.enum(["pull", "push", "fan-out"]).default("pull"),
});

const rateLimitedParams = capacityParams.extend({
  /** Requests per second let through (token bucket with a one-second burst); the rest are turned away. */
  rateLimitRps: z.number().positive().optional(),
});

const serverlessParams = capacityParams.extend({
  /** Extra time the first request on a cold container waits. */
  coldStartMs: z.number().nonnegative().default(300),
  /** Containers go cold again after this long without any request. */
  idleMs: z.number().positive().default(60_000),
});

/** Largest request rate (rps) a Design or Timeline may ask for. */
export const MAX_TOTAL_RPS = 1_000_000;

const clientParams = z.object({ rps: z.number().nonnegative().max(MAX_TOTAL_RPS) });

const base = { id: z.string().min(1), name: z.string().optional() };

function capacityComponent<K extends string>(kind: K) {
  return z.object({ ...base, kind: z.literal(kind), params: capacityParams });
}

export const componentSchema = z.discriminatedUnion("kind", [
  z.object({ ...base, kind: z.literal("client"), params: clientParams }),
  capacityComponent("load-balancer"),
  capacityComponent("service"),
  z.object({ ...base, kind: z.literal("cache"), params: cacheParams }),
  z.object({ ...base, kind: z.literal("database"), params: databaseParams }),
  z.object({ ...base, kind: z.literal("queue"), params: queueParams }),
  capacityComponent("worker"),
  z.object({ ...base, kind: z.literal("cdn"), params: cacheParams }),
  z.object({ ...base, kind: z.literal("waf"), params: rateLimitedParams }),
  z.object({ ...base, kind: z.literal("api-gateway"), params: rateLimitedParams }),
  capacityComponent("object-storage"),
  z.object({ ...base, kind: z.literal("external-api"), params: rateLimitedParams }),
  capacityComponent("search"),
  capacityComponent("secrets"),
  z.object({ ...base, kind: z.literal("serverless-function"), params: serverlessParams }),
]);

export const componentKindSchema = z.enum([
  "client",
  "load-balancer",
  "service",
  "cache",
  "database",
  "queue",
  "worker",
  "cdn",
  "waf",
  "api-gateway",
  "object-storage",
  "external-api",
  "search",
  "secrets",
  "serverless-function",
]);

export type Component = z.output<typeof componentSchema>;
export type ComponentInput = z.input<typeof componentSchema>;
export type ComponentKind = z.output<typeof componentKindSchema>;
