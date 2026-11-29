import { describe, expect, it } from "vitest";
import { LEARN, learnEntry, paletteLabel } from "./learn";
import { PLAYGROUND_KINDS } from "./starter";

describe("palette labels", () => {
  it("fit on one line of the sidebar for every Component", () => {
    for (const kind of PLAYGROUND_KINDS) expect(paletteLabel(kind).length).toBeLessThanOrEqual(14);
  });

  it("shorten only what is too long, and the full name stays on the card", () => {
    expect(paletteLabel("serverless-function")).toBe("Serverless");
    expect(LEARN["serverless-function"].label).toBe("Serverless Function");
    expect(paletteLabel("object-storage")).toBe("Object Storage");
  });
});

describe("learnEntry", () => {
  it("has the same shape in Portuguese as in English, with the Component's name unchanged", () => {
    for (const kind of Object.keys(LEARN) as (keyof typeof LEARN)[]) {
      const en = learnEntry("en", kind);
      const pt = learnEntry("pt-BR", kind);
      expect(pt.label, kind).toBe(en.label);
      expect(pt.knobs.length, kind).toBe(en.knobs.length);
      expect(pt.watch.length, kind).toBe(en.watch.length);
      expect(pt.models, kind).not.toBe(en.models);
    }
  });
});
