import { z } from "zod";
import { componentSchema, MAX_TOTAL_RPS } from "./component";

export const breakerSchema = z.object({
  /** Opens when this share of the recent attempts failed. */
  failureRatio: z.number().gt(0).max(1).default(0.5),
  /** Recent attempts it looks at; also the minimum before it can open. */
  minRequests: z.int().min(1).default(20),
  /** While open, calls fail at once; after this long one probe call is let through. */
  openMs: z.number().positive().default(10_000),
});

export const edgeSchema = z.object({
  id: z.string().min(1),
  from: z.string().min(1),
  to: z.string().min(1),
  /** Caller gives up on an attempt after this long; the downstream work keeps running. */
  timeoutMs: z.number().positive().optional(),
  /** Extra attempts after the first one fails. */
  retries: z.int().min(0).default(0),
  /** Circuit breaker on calls over this edge. */
  breaker: breakerSchema.optional(),
  /** Only requests of these classes use this edge; omitted means all classes. */
  classes: z.array(z.string().min(1)).optional(),
});

export const designSchema = z
  .object({
    components: z.array(componentSchema).default([]),
    edges: z.array(edgeSchema).default([]),
  })
  .superRefine((design, ctx) => {
    const clientIds = new Set(design.components.filter((c) => c.kind === "client").map((c) => c.id));
    const componentIds = new Set<string>();
    design.components.forEach((component, i) => {
      if (componentIds.has(component.id)) {
        ctx.addIssue({
          code: "custom",
          path: ["components", i, "id"],
          message: `duplicate id "${component.id}"`,
        });
      }
      componentIds.add(component.id);
    });
    const totalRps = design.components.reduce((sum, c) => sum + (c.kind === "client" ? c.params.rps : 0), 0);
    if (totalRps > MAX_TOTAL_RPS) {
      ctx.addIssue({
        code: "custom",
        path: ["components"],
        message: `clients ask for ${totalRps} rps in total; the ceiling is ${MAX_TOTAL_RPS}`,
      });
    }
    const edgeIds = new Set<string>();
    design.edges.forEach((edge, i) => {
      if (edgeIds.has(edge.id)) {
        ctx.addIssue({
          code: "custom",
          path: ["edges", i, "id"],
          message: `duplicate id "${edge.id}"`,
        });
      }
      edgeIds.add(edge.id);
    });
    design.edges.forEach((edge, i) => {
      for (const end of ["from", "to"] as const) {
        if (!componentIds.has(edge[end])) {
          ctx.addIssue({
            code: "custom",
            path: ["edges", i, end],
            message: `unknown component "${edge[end]}"`,
          });
        }
      }
      if (clientIds.has(edge.to)) {
        ctx.addIssue({
          code: "custom",
          path: ["edges", i, "to"],
          message: `edge cannot point into client "${edge.to}"`,
        });
      }
    });
  });

export type Edge = z.output<typeof edgeSchema>;
export type Design = z.output<typeof designSchema>;
export type DesignInput = z.input<typeof designSchema>;
