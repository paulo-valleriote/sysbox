import { translate, type Locale } from "../i18n";

export interface NumberRules {
  min?: number;
  max?: number;
  integer?: boolean;
  /** An empty field means "no value" instead of an error. */
  optional?: boolean;
}

export type NumberCheck = { ok: true; value: number | undefined } | { ok: false; message: string };

/** Checks what was typed into a numeric field against the rules of the parameter; messages are worded in `locale`. */
export function validateNumber(text: string, { min, max, integer, optional }: NumberRules, locale: Locale = "en"): NumberCheck {
  const trimmed = text.trim();
  const notANumber = { ok: false as const, message: translate(locale, "validation.number") };
  if (trimmed === "") return optional ? { ok: true, value: undefined } : notANumber;
  const value = Number(trimmed);
  if (!Number.isFinite(value)) return notANumber;
  if (integer && !Number.isInteger(value)) return { ok: false, message: translate(locale, "validation.integer") };
  if (min !== undefined && value < min) return { ok: false, message: translate(locale, "validation.min", { min }) };
  if (max !== undefined && value > max) return { ok: false, message: translate(locale, "validation.max", { max }) };
  return { ok: true, value };
}
