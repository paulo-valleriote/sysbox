import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const css = readFileSync(new URL("../styles.css", import.meta.url), "utf8");

/** The `--token: light-dark(light, dark)` pairs of `:root`, split into one palette per theme. */
function palettes(): Record<"light" | "dark", Record<string, string>> {
  const start = css.indexOf(":root {");
  const block = css.slice(css.indexOf("{", start), css.indexOf("\n}", start));
  const light: Record<string, string> = {};
  const dark: Record<string, string> = {};
  for (const m of block.matchAll(/--([\w-]+):\s*light-dark\((#[0-9a-f]{6}),\s*(#[0-9a-f]{6})\)/gi)) {
    light[m[1]!] = m[2]!;
    dark[m[1]!] = m[3]!;
  }
  for (const m of block.matchAll(/--([\w-]+):\s*(#[0-9a-f]{6})\s*;/gi)) {
    light[m[1]!] ??= m[2]!;
    dark[m[1]!] ??= m[2]!;
  }
  return { light, dark };
}

function luminance(hex: string): number {
  const [r, g, b] = [1, 3, 5].map((i) => {
    const channel = parseInt(hex.slice(i, i + 2), 16) / 255;
    return channel <= 0.03928 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r! + 0.7152 * g! + 0.0722 * b!;
}

function contrast(a: string, b: string): number {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi! + 0.05) / (lo! + 0.05);
}

const themes = palettes();

describe("WCAG contrast of text tokens (AA, 4.5:1)", () => {
  it("knows the formula: black on white is 21:1", () => {
    expect(contrast("#000000", "#ffffff")).toBeCloseTo(21, 5);
  });

  for (const [name, t] of Object.entries(themes)) {
    describe(name, () => {
      for (const surface of ["bg", "panel", "stage"]) {
        for (const text of ["text", "muted", "accent", "cool", "hot"]) {
          it(`${text} on ${surface}`, () => {
            expect(contrast(t[text]!, t[surface]!)).toBeGreaterThanOrEqual(4.5);
          });
        }
      }
      it("accent button text on accent", () => {
        expect(contrast(t["accent-text"]!, t["accent"]!)).toBeGreaterThanOrEqual(4.5);
      });
    });
  }
});
