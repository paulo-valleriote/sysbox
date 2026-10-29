import type { DesignInput } from "@sysbox/schema";

/** The Design on the canvas when the Playground opens. */
export const STARTER_DESIGN: DesignInput = {
  components: [
    { id: "client", kind: "client", params: { rps: 80 } },
    { id: "api", kind: "service", params: { instances: 3, concurrency: 4, serviceTime: { meanMs: 20 } } },
    {
      id: "cache",
      kind: "cache",
      params: { instances: 1, concurrency: 64, serviceTime: { meanMs: 1, sigma: 0.3 }, maxKeys: 500 },
    },
    { id: "db", kind: "database", params: { instances: 1, concurrency: 8, serviceTime: { meanMs: 10 } } },
  ],
  edges: [
    { id: "client-api", from: "client", to: "api" },
    { id: "api-cache", from: "api", to: "cache" },
    { id: "cache-db", from: "cache", to: "db" },
  ],
};

/** The Pressure the Playground suggests trying: the starter Design starts failing within seconds of it. */
export const COACH_PRESSURE = 8;

/** Every Component kind may be placed in the Playground. */
export const PLAYGROUND_KINDS = [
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
] as const;
