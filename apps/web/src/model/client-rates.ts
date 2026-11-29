import type { Design, Timeline } from "@sysbox/schema";

/**
 * Request rate each Client is producing at `nowMs`: the Design's rate, changed by the Timeline's
 * rate changes up to then. Without a Timeline (Playground) the live Pressure scales it.
 */
export function clientRatesAt(design: Design, timeline: Timeline | undefined, nowMs: number, pressure: number): Record<string, number> {
  const rates = new Map(design.components.flatMap((c) => (c.kind === "client" ? [[c.id, c.params.rps * (timeline === undefined ? pressure : 1)] as const] : [])));
  const changes = (timeline?.events ?? []).filter((e) => e.action.kind === "set-rate" && e.atMs <= nowMs).sort((a, b) => a.atMs - b.atMs);
  for (const { action } of changes) {
    if (action.kind !== "set-rate") continue;
    for (const id of action.client === undefined ? [...rates.keys()] : [action.client]) if (rates.has(id)) rates.set(id, action.rps);
  }
  return Object.fromEntries(rates);
}
