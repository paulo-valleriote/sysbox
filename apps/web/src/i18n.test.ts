import { describe, expect, it } from "vitest";
import { LOCALES, MESSAGES, pickLocale, translate } from "./i18n";

describe("translate", () => {
  it("returns the text of the locale", () => {
    expect(translate("en", "nav.create")).toBe("Create scenario");
    expect(translate("pt-BR", "nav.create")).toBe("Criar cenário");
  });

  it("fills placeholders and leaves unknown ones visible", () => {
    expect(translate("en", "banner.connecting", { from: "api" })).toContain('"api"');
    expect(translate("en", "banner.connecting")).toContain("{from}");
  });

  it("has no locale with an empty message or a different set of placeholders", () => {
    const placeholders = (text: string) => (text.match(/\{\w+\}/g) ?? []).sort();
    for (const locale of LOCALES) {
      for (const [key, text] of Object.entries(MESSAGES[locale])) {
        expect(text, `${locale}:${key}`).not.toBe("");
        expect(placeholders(text), `${locale}:${key}`).toEqual(placeholders(MESSAGES.en[key as keyof typeof MESSAGES.en]));
      }
    }
  });
});

describe("pickLocale", () => {
  it("prefers a stored choice", () => {
    expect(pickLocale("pt-BR", ["en-US"])).toBe("pt-BR");
  });

  it("ignores a stored value it does not know and follows the browser", () => {
    expect(pickLocale("klingon", ["pt-PT", "en"])).toBe("pt-BR");
    expect(pickLocale(null, ["en-GB"])).toBe("en");
  });

  it("falls back to English", () => {
    expect(pickLocale(null, ["de-DE"])).toBe("en");
    expect(pickLocale(undefined)).toBe("en");
  });
});
