/** Kinds that no longer exist, and the kind each one became (its params carry over unchanged). */
const REMOVED_KINDS: Record<string, string> = {
  worker: "service",
  "external-api": "service",
  search: "service",
  secrets: "service",
  cdn: "cache",
  waf: "api-gateway",
};

/**
 * A Design saved before the kinds in `REMOVED_KINDS` were dropped, with each such Component turned into its replacement.
 * Anything that is not a Design-shaped object is returned as it came, for the schema to reject.
 */
export function migrateRemovedKinds(design: unknown): unknown {
  if (typeof design !== "object" || design === null) return design;
  const { components } = design as { components?: unknown };
  if (!Array.isArray(components)) return design;
  return {
    ...design,
    components: components.map((component: unknown) => {
      const kind = (component as { kind?: unknown } | null)?.kind;
      return typeof kind === "string" && Object.hasOwn(REMOVED_KINDS, kind) ? { ...(component as object), kind: REMOVED_KINDS[kind] } : component;
    }),
  };
}
