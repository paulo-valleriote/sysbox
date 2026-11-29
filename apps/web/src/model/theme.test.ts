import { describe, expect, it } from "vitest";
import { applyTheme, parseTheme, themeAttribute } from "./theme";

describe("theme", () => {
  it("reads a stored preference and defaults to the system", () => {
    expect(parseTheme("dark")).toBe("dark");
    expect(parseTheme("light")).toBe("light");
    expect(parseTheme("purple")).toBe("system");
    expect(parseTheme(null)).toBe("system");
  });

  it("only forces a theme when the learner chose one", () => {
    expect(themeAttribute("system")).toBeNull();
    expect(themeAttribute("dark")).toBe("dark");
  });

  it("sets and clears data-theme on the root", () => {
    const attributes = new Map<string, string>();
    const root = {
      setAttribute: (name: string, value: string) => void attributes.set(name, value),
      removeAttribute: (name: string) => void attributes.delete(name),
    };
    applyTheme("dark", root);
    expect(attributes.get("data-theme")).toBe("dark");
    applyTheme("system", root);
    expect(attributes.has("data-theme")).toBe(false);
  });
});
