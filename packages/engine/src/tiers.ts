import type { Component } from "@sysbox/schema";
import { referenceConcurrency } from "./cost";

export const TIERS = ["small", "medium", "large"] as const;
export type Tier = (typeof TIERS)[number];

const SCALE: Record<Tier, number> = { small: 0.5, medium: 1, large: 2 };

/**
 * Concurrency per instance of a Tier: medium is what the kind is built for, small half, large double.
 * Undefined where Tiers do not apply: a Client, or a kind whose reference is too small to halve.
 */
export function tierConcurrency(kind: Component["kind"], tier: Tier): number | undefined {
  const reference = referenceConcurrency(kind);
  return reference === undefined || reference < 2 ? undefined : reference * SCALE[tier];
}

/** The Tier a Component is in, "custom" when its concurrency matches none, undefined where Tiers do not apply. */
export function tierOf(component: Component): Tier | "custom" | undefined {
  if (component.kind === "client") return undefined;
  const found = TIERS.find((tier) => tierConcurrency(component.kind, tier) === component.params.concurrency);
  return found ?? (tierConcurrency(component.kind, "medium") === undefined ? undefined : "custom");
}
