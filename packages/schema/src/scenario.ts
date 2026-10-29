import { z } from "zod";
import { componentKindSchema } from "./component";
import { designSchema } from "./design";
import { objectiveSchema } from "./objective";
import { requestClassSchema } from "./request-class";
import { timelineSchema } from "./timeline";

const SHARE_TOLERANCE = 1e-6;

export const scenarioSchema = z
  .object({
    id: z.string().min(1),
    title: z.string().min(1),
    description: z.string(),
    requestClasses: z.array(requestClassSchema).min(1),
    /** Component kinds the learner may place. */
    availableComponents: z.array(componentKindSchema).min(1),
    /** Starting Design shown on the canvas. */
    design: designSchema.prefault({}),
    timeline: timelineSchema,
    objectives: z.array(objectiveSchema).min(1),
    /** Hidden Design proving the Objectives are achievable; never shown to the learner. */
    referenceDesign: designSchema.optional(),
  })
  .superRefine((scenario, ctx) => {
    const classIds = new Set<string>();
    scenario.requestClasses.forEach((requestClass, i) => {
      if (classIds.has(requestClass.id)) {
        ctx.addIssue({
          code: "custom",
          path: ["requestClasses", i, "id"],
          message: `duplicate id "${requestClass.id}"`,
        });
      }
      classIds.add(requestClass.id);
    });

    const totalShare = scenario.requestClasses.reduce((sum, c) => sum + c.share, 0);
    if (Math.abs(totalShare - 1) > SHARE_TOLERANCE) {
      ctx.addIssue({
        code: "custom",
        path: ["requestClasses"],
        message: `request class shares must sum to 1 (got ${totalShare})`,
      });
    }

    const designs = [
      ["design", scenario.design],
      ["referenceDesign", scenario.referenceDesign],
    ] as const;
    for (const [key, design] of designs) {
      design?.edges.forEach((edge, i) =>
        edge.classes?.forEach((name, j) => {
          if (!classIds.has(name)) {
            ctx.addIssue({
              code: "custom",
              path: [key, "edges", i, "classes", j],
              message: `unknown request class "${name}"`,
            });
          }
        }),
      );
    }

    const designTargets = new Set([
      ...scenario.design.components.map((c) => c.id),
      ...scenario.design.edges.map((e) => e.id),
    ]);
    scenario.timeline.events.forEach((event, i) => {
      if (event.action.kind !== "inject-fault") return;
      if (!designTargets.has(event.action.fault.target)) {
        ctx.addIssue({
          code: "custom",
          path: ["timeline", "events", i, "action", "fault", "target"],
          message: `unknown component or edge "${event.action.fault.target}"`,
        });
      }
    });

    const queueIds = new Set(
      designs.flatMap(([, design]) => design?.components.filter((c) => c.kind === "queue").map((c) => c.id) ?? []),
    );
    const objectiveIds = new Set<string>();
    scenario.objectives.forEach((objective, i) => {
      if (objectiveIds.has(objective.id)) {
        ctx.addIssue({
          code: "custom",
          path: ["objectives", i, "id"],
          message: `duplicate id "${objective.id}"`,
        });
      }
      objectiveIds.add(objective.id);
      if (objective.kind === "max-queue-depth" && !queueIds.has(objective.component)) {
        ctx.addIssue({
          code: "custom",
          path: ["objectives", i, "component"],
          message: `"${objective.component}" is not a Queue in the design or the reference design`,
        });
      }
      if (objective.class !== undefined && !classIds.has(objective.class)) {
        ctx.addIssue({
          code: "custom",
          path: ["objectives", i, "class"],
          message: `unknown request class "${objective.class}"`,
        });
      }
    });
  });

export type Scenario = z.output<typeof scenarioSchema>;

export type ParseIssue = { path: string; message: string };
export type ParseResult =
  | { ok: true; scenario: Scenario }
  | { ok: false; issues: ParseIssue[] };

export function parseScenario(input: unknown): ParseResult {
  const result = scenarioSchema.safeParse(input);
  if (result.success) return { ok: true, scenario: result.data };
  return {
    ok: false,
    issues: result.error.issues.map((issue) => ({
      path: issue.path.join("."),
      message: issue.message,
    })),
  };
}

/** JSON Schema of the authoring format (what an LLM or human writes, before defaults). */
export function scenarioJsonSchema(): Record<string, unknown> {
  return z.toJSONSchema(scenarioSchema, { io: "input" });
}
