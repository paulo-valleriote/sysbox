import type { Component, ComponentKind } from "@sysbox/schema";

/** Names the i18n texts of a field: `param.<id>.label` and `param.<id>.help`. */
export type FieldId =
  | "rps"
  | "instances"
  | "concurrency"
  | "serviceTime"
  | "distribution"
  | "maxConnections"
  | "autoscaleMax"
  | "rateLimitRps"
  | "coldStartMs"
  | "idleMs"
  | "maxKeys"
  | "ttlMs"
  | "readReplicas"
  | "replicaLagMs"
  | "maxMessages"
  | "mode"
  | "delivery";

export interface ParamField {
  id: FieldId;
  /** Where the value lives in the Component's params, e.g. `serviceTime.meanMs`. */
  path: string;
  /** Basic fields are always shown; advanced ones are folded away. */
  level: "basic" | "advanced";
  /** `options` makes it a choice; otherwise it is a number. */
  options?: string[];
  min?: number;
  max?: number;
  integer?: boolean;
  /** Can be left empty (no limit, never expires...). */
  optional?: boolean;
  /** Emptying it removes the whole group it lives in (`autoscale` cannot exist without its maximum). */
  clearsGroup?: boolean;
  suffix?: string;
}

const num = (id: FieldId, path: string, extra: Partial<ParamField> = {}): ParamField => ({ id, path, level: "advanced", ...extra });

const CAPACITY: ParamField[] = [
  num("instances", "instances", { level: "basic", integer: true, min: 1 }),
  num("concurrency", "concurrency", { integer: true, min: 1 }),
  num("serviceTime", "serviceTime.meanMs", { min: 0.1, suffix: "ms" }),
  num("distribution", "serviceTime.distribution", { options: ["lognormal", "exponential"] }),
  num("maxConnections", "maxConnections", { optional: true, integer: true, min: 1 }),
  num("autoscaleMax", "autoscale.maxInstances", { optional: true, integer: true, min: 1, clearsGroup: true }),
];

const RATE_LIMIT = num("rateLimitRps", "rateLimitRps", { optional: true, min: 1, suffix: "req/s" });

const EXTRA: Partial<Record<ComponentKind, ParamField[]>> = {
  waf: [RATE_LIMIT],
  "api-gateway": [RATE_LIMIT],
  "external-api": [RATE_LIMIT],
  "serverless-function": [num("coldStartMs", "coldStartMs", { min: 0, suffix: "ms" }), num("idleMs", "idleMs", { min: 1, suffix: "ms" })],
  cache: [num("maxKeys", "maxKeys", { integer: true, min: 1 }), num("ttlMs", "ttlMs", { optional: true, min: 1, suffix: "ms" })],
  cdn: [num("maxKeys", "maxKeys", { integer: true, min: 1 }), num("ttlMs", "ttlMs", { optional: true, min: 1, suffix: "ms" })],
  database: [num("readReplicas", "readReplicas", { integer: true, min: 0 }), num("replicaLagMs", "replicaLagMs", { min: 0, suffix: "ms" })],
  queue: [
    num("maxMessages", "maxMessages", { integer: true, min: 1 }),
    num("mode", "mode", { options: ["async", "sync"] }),
    num("delivery", "delivery", { options: ["pull", "push", "fan-out"] }),
  ],
};

/** The parameters of a kind of Component, basic ones first. */
export function paramFields(kind: ComponentKind): ParamField[] {
  if (kind === "client") return [{ id: "rps", path: "rps", level: "basic", min: 0, suffix: "req/s" }];
  return [...CAPACITY, ...(EXTRA[kind] ?? [])];
}

export function readPath(params: object, path: string): unknown {
  return path.split(".").reduce<unknown>((value, key) => (value as Record<string, unknown> | undefined)?.[key], params);
}

/** Paths of the parameters (including the Tier's, which is `concurrency`) that differ from the starting Component. */
export function changedPaths(current: Component, start: Component | undefined): Set<string> {
  const changed = new Set<string>();
  if (start === undefined) return changed;
  for (const field of paramFields(current.kind)) {
    if (readPath(current.params, field.path) !== readPath(start.params, field.path)) changed.add(field.path);
  }
  return changed;
}

/** The `set-params` patch that sets one parameter, nested under its parents (undefined clears it). */
export function patchFor(path: string, value: unknown): Record<string, unknown> {
  return path.split(".").reduceRight<unknown>((inner, key) => ({ [key]: inner }), value) as Record<string, unknown>;
}

/** The patch for a field: like `patchFor`, but emptying a field that clears its group drops the group (`{ autoscale: undefined }`). */
export function fieldPatch(field: Pick<ParamField, "path" | "clearsGroup">, value: unknown): Record<string, unknown> {
  if (value === undefined && field.clearsGroup) return patchFor(field.path.split(".").slice(0, -1).join("."), undefined);
  return patchFor(field.path, value);
}

/** The patch that puts one parameter back to its starting value. */
export function revertPatch(path: string, start: Component): Record<string, unknown> {
  const field = paramFields(start.kind).find((f) => f.path === path);
  return fieldPatch(field ?? { path }, readPath(start.params, path));
}
