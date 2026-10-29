import { describe, expect, it } from "vitest";
import { validateNumber } from "./validation";

describe("validateNumber", () => {
  it("accepts a number within the limits", () => {
    expect(validateNumber("12", {})).toEqual({ ok: true, value: 12 });
    expect(validateNumber("0.5", { min: 0.1 })).toEqual({ ok: true, value: 0.5 });
    expect(validateNumber(" 7 ", { integer: true })).toEqual({ ok: true, value: 7 });
  });

  it("explains what is wrong instead of silently dropping the value", () => {
    expect(validateNumber("abc", {})).toEqual({ ok: false, message: "Enter a number." });
    expect(validateNumber("", {})).toEqual({ ok: false, message: "Enter a number." });
    expect(validateNumber("2.5", { integer: true })).toEqual({ ok: false, message: "Use a whole number." });
    expect(validateNumber("0", { min: 1 })).toEqual({ ok: false, message: "Must be at least 1." });
    expect(validateNumber("1.5", { max: 1 })).toEqual({ ok: false, message: "Must be at most 1." });
    expect(validateNumber("-3", { min: 0, integer: true })).toEqual({ ok: false, message: "Must be at least 0." });
    expect(validateNumber("Infinity", {})).toEqual({ ok: false, message: "Enter a number." });
  });

  it("reads an empty field as 'no value' only when the field is optional", () => {
    expect(validateNumber("", { optional: true })).toEqual({ ok: true, value: undefined });
    expect(validateNumber("  ", { optional: true })).toEqual({ ok: true, value: undefined });
  });

  it("explains the problem in the locale it is asked for", () => {
    expect(validateNumber("abc", {}, "pt-BR")).toEqual({ ok: false, message: "Digite um número." });
    expect(validateNumber("0", { min: 1 }, "pt-BR")).toEqual({ ok: false, message: "Deve ser pelo menos 1." });
  });
});
