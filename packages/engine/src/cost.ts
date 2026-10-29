import type { Component, Design } from "@sysbox/schema";

/** Cost points of one instance at its reference concurrency, which is the medium Tier (see tiers.ts). */
const UNIT: Record<Exclude<Component["kind"], "client">, { points: number; concurrency: number }> = {
  "load-balancer": { points: 2, concurrency: 500 },
  service: { points: 4, concurrency: 4 },
  cache: { points: 3, concurrency: 64 },
  database: { points: 8, concurrency: 8 },
  queue: { points: 3, concurrency: 64 },
  "api-gateway": { points: 3, concurrency: 500 },
  "object-storage": { points: 2, concurrency: 200 },
  "serverless-function": { points: 1, concurrency: 1 },
};

/** The concurrency per instance a kind is built for (its medium Tier); undefined for a Client. */
export function referenceConcurrency(kind: Component["kind"]): number | undefined {
  return kind === "client" ? undefined : UNIT[kind].concurrency;
}

/**
 * Cost points of a Design: per Component, its kind's unit cost x instances (an autoscaled one
 * at its maximum, a Database counting its read replicas) x concurrency relative to the reference (a Tier scales it by 0.5, 1 or 2).
 */
export function designCost(design: Design): number {
  let total = 0;
  for (const component of design.components) {
    if (component.kind === "client") continue;
    const { points, concurrency } = UNIT[component.kind];
    const p = component.params;
    const instances = p.autoscale?.maxInstances ?? p.instances;
    const copies = component.kind === "database" ? 1 + component.params.readReplicas : 1;
    total += points * instances * copies * (p.concurrency / concurrency);
  }
  return Math.round(total * 100) / 100;
}
