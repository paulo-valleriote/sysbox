import type { Design } from "@sysbox/schema";
import { translate, type Locale } from "../i18n";

export interface LintWarning {
  code:
    | "no-client"
    | "client-unconnected"
    | "unreachable"
    | "cycle"
    | "database-forwards"
    | "cache-without-origin"
    | "queue-without-consumer"
    | "worker-without-queue"
    | "single-target-balancer";
  level: "warning" | "error";
  message: string;
  componentId?: string;
}

/** Cheap structural checks that catch suspicious connections before the learner runs anything, worded in `locale`. */
export function lintDesign(design: Design, locale: Locale = "en"): LintWarning[] {
  const warnings: LintWarning[] = [];
  const { components, edges } = design;
  if (components.length === 0) return warnings;

  const outgoing = new Map<string, string[]>();
  const incoming = new Map<string, string[]>();
  for (const { from, to } of edges) {
    outgoing.set(from, [...(outgoing.get(from) ?? []), to]);
    incoming.set(to, [...(incoming.get(to) ?? []), from]);
  }
  const kindOf = new Map(components.map((c) => [c.id, c.kind]));
  const out = (id: string) => outgoing.get(id) ?? [];
  const nameOf = (id: string) => components.find((c) => c.id === id)?.name ?? id;

  const clients = components.filter((c) => c.kind === "client");
  if (clients.length === 0) {
    warnings.push({ code: "no-client", level: "warning", message: translate(locale, "lint.noClient") });
  }
  for (const c of clients) {
    if (out(c.id).length === 0) {
      warnings.push({
        code: "client-unconnected",
        level: "warning",
        componentId: c.id,
        message: translate(locale, "lint.clientUnconnected", { name: nameOf(c.id) }),
      });
    }
  }

  if (clients.length > 0) {
    const reached = new Set(clients.map((c) => c.id));
    const stack = [...reached];
    while (stack.length > 0) {
      for (const next of out(stack.pop()!)) {
        if (!reached.has(next)) {
          reached.add(next);
          stack.push(next);
        }
      }
    }
    for (const c of components) {
      if (!reached.has(c.id)) {
        warnings.push({
          code: "unreachable",
          level: "warning",
          componentId: c.id,
          message: translate(locale, "lint.unreachable", { name: nameOf(c.id) }),
        });
      }
    }
  }

  const cycleMember = findCycleMember(components.map((c) => c.id), out);
  if (cycleMember !== undefined) {
    warnings.push({
      code: "cycle",
      level: "error",
      componentId: cycleMember,
      message: translate(locale, "lint.cycle", { name: nameOf(cycleMember) }),
    });
  }

  for (const c of components) {
    const targets = out(c.id);
    const feeders = incoming.get(c.id) ?? [];
    if (c.kind === "database" && targets.length > 0) {
      warnings.push({
        code: "database-forwards",
        level: "warning",
        componentId: c.id,
        message: translate(locale, "lint.databaseForwards", { name: nameOf(c.id) }),
      });
    }
    if ((c.kind === "cache" || c.kind === "cdn") && targets.length === 0 && feeders.length > 0) {
      warnings.push({
        code: "cache-without-origin",
        level: "warning",
        componentId: c.id,
        message: translate(locale, "lint.cacheWithoutOrigin", { kind: c.kind === "cdn" ? "CDN" : "Cache", name: nameOf(c.id) }),
      });
    }
    if (c.kind === "queue" && targets.length === 0 && feeders.length > 0) {
      warnings.push({
        code: "queue-without-consumer",
        level: "warning",
        componentId: c.id,
        message: translate(locale, "lint.queueWithoutConsumer", { name: nameOf(c.id) }),
      });
    }
    if (c.kind === "worker" && feeders.some((f) => kindOf.get(f) !== "queue")) {
      warnings.push({
        code: "worker-without-queue",
        level: "warning",
        componentId: c.id,
        message: translate(locale, "lint.workerWithoutQueue", { name: nameOf(c.id) }),
      });
    }
    if (c.kind === "load-balancer" && targets.length === 1) {
      warnings.push({
        code: "single-target-balancer",
        level: "warning",
        componentId: c.id,
        message: translate(locale, "lint.singleTargetBalancer", { name: nameOf(c.id) }),
      });
    }
  }
  return warnings;
}

/** Some component that lies on a cycle, if the graph has one. */
function findCycleMember(ids: string[], out: (id: string) => string[]): string | undefined {
  const state = new Map<string, "visiting" | "done">();
  let found: string | undefined;
  const visit = (id: string) => {
    if (found !== undefined || state.get(id) === "done") return;
    if (state.get(id) === "visiting") {
      found = id;
      return;
    }
    state.set(id, "visiting");
    for (const next of out(id)) visit(next);
    state.set(id, "done");
  };
  ids.forEach(visit);
  return found;
}
