import { componentSchema, type Component, type ComponentKind } from "@sysbox/schema";

/** Starting parameters for a Component dropped on the canvas: realistic orders of magnitude. */
const DEFAULT_PARAMS: Record<ComponentKind, Record<string, unknown>> = {
  client: { rps: 50 },
  "load-balancer": {
    instances: 2,
    concurrency: 500,
    serviceTime: { meanMs: 1, sigma: 0.3 },
  },
  service: { instances: 1, concurrency: 4, serviceTime: { meanMs: 20 } },
  cache: { instances: 1, concurrency: 64, serviceTime: { meanMs: 1, sigma: 0.3 }, maxKeys: 1000 },
  database: {
    instances: 1,
    concurrency: 8,
    serviceTime: { meanMs: 10 },
    readReplicas: 0,
    replicaLagMs: 50,
  },
  queue: { instances: 1, concurrency: 64, serviceTime: { meanMs: 2, sigma: 0.3 } },
  "api-gateway": { instances: 2, concurrency: 500, serviceTime: { meanMs: 3, sigma: 0.3 }, rateLimitRps: 1000 },
  "object-storage": { instances: 1, concurrency: 200, serviceTime: { meanMs: 80 } },
  "serverless-function": { instances: 100, concurrency: 1, serviceTime: { meanMs: 50 }, coldStartMs: 300 },
};

export function defaultComponent(kind: ComponentKind, id: string): Component {
  return componentSchema.parse({ id, kind, params: DEFAULT_PARAMS[kind] });
}
