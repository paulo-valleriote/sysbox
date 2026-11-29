import { designSchema, type Design } from "@sysbox/schema";
import { translate, type Locale } from "../i18n";
import type { Position } from "./editor";

const FORMAT = "sysbox-design";
const VERSION = 1;

export type ImportResult =
  | { ok: true; design: Design; positions: Record<string, Position> }
  | { ok: false; error: string };

/** The Design and where its Components sit on the canvas, as JSON a person can read and share. */
export function exportDesign(design: Design, positions: Record<string, Position>): string {
  return JSON.stringify({ format: FORMAT, version: VERSION, design, positions }, null, 2);
}

export function importDesign(text: string, locale: Locale = "en"): ImportResult {
  let file: unknown;
  try {
    file = JSON.parse(text);
  } catch {
    return { ok: false, error: translate(locale, "file.error.json") };
  }
  const { format, version, design, positions } = (file ?? {}) as Record<string, unknown>;
  if (format !== FORMAT) return { ok: false, error: translate(locale, "file.error.format") };
  if (version !== VERSION) return { ok: false, error: translate(locale, "file.error.version", { version: String(version), current: VERSION }) };
  const parsed = designSchema.safeParse(design);
  if (!parsed.success) {
    const [issue] = parsed.error.issues;
    return { ok: false, error: translate(locale, "file.error.invalid", { detail: [issue!.path.join("."), issue!.message].filter(Boolean).join(" ") }) };
  }
  return { ok: true, design: parsed.data, positions: validPositions(positions) };
}

function validPositions(value: unknown): Record<string, Position> {
  const result: Record<string, Position> = {};
  if (typeof value !== "object" || value === null) return result;
  for (const [id, p] of Object.entries(value)) {
    const { x, y } = (p ?? {}) as Record<string, unknown>;
    if (typeof x === "number" && typeof y === "number" && Number.isFinite(x) && Number.isFinite(y)) result[id] = { x, y };
  }
  return result;
}
