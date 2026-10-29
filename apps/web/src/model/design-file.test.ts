import { describe, expect, it } from "vitest";
import { exportDesign, importDesign } from "./design-file";
import { createEditor } from "./editor";
import { STARTER_DESIGN } from "../starter";

describe("Design file", () => {
  const editor = createEditor(STARTER_DESIGN);

  it("round-trips a Design with where its Components sit on the canvas", () => {
    const result = importDesign(exportDesign(editor.design, editor.positions));
    expect(result).toEqual({ ok: true, design: editor.design, positions: editor.positions });
  });

  it("is plain JSON a person can read", () => {
    const file = JSON.parse(exportDesign(editor.design, editor.positions));
    expect(file).toMatchObject({ format: "sysbox-design", version: 2 });
    expect(file.design.components).toHaveLength(4);
  });

  it("accepts a file without positions, and lets the layout decide", () => {
    const text = JSON.stringify({ format: "sysbox-design", version: 1, design: STARTER_DESIGN });
    const result = importDesign(text);
    expect(result).toMatchObject({ ok: true, positions: {} });
  });

  it("opens a version 1 file, turning the kinds that were dropped into their replacements", () => {
    const design = {
      components: [
        { id: "q", kind: "queue", params: { serviceTime: { meanMs: 5 } } },
        { id: "w", kind: "worker", params: { serviceTime: { meanMs: 20 }, concurrency: 8 } },
        { id: "edge", kind: "cdn", params: { serviceTime: { meanMs: 2 }, maxKeys: 5000 } },
        { id: "fw", kind: "waf", params: { serviceTime: { meanMs: 1 }, rateLimitRps: 1000 } },
      ],
      edges: [{ id: "e", from: "q", to: "w" }],
    };
    const result = importDesign(JSON.stringify({ format: "sysbox-design", version: 1, design }));
    expect(result.ok ? result.design.components.map((c) => [c.id, c.kind]) : result).toEqual([
      ["q", "queue"],
      ["w", "service"],
      ["edge", "cache"],
      ["fw", "api-gateway"],
    ]);
    expect(result.ok && result.design.components[1]!.params).toMatchObject({ concurrency: 8 });
  });

  it.each([
    ["not JSON", "{oops", /not valid JSON/],
    ["another kind of file", JSON.stringify({ format: "other", version: 1, design: {} }), /not a Sysbox Design/],
    ["a newer version", JSON.stringify({ format: "sysbox-design", version: 3, design: {} }), /version 3/],
    [
      "a Design that breaks the schema",
      JSON.stringify({ format: "sysbox-design", version: 1, design: { edges: [{ id: "e", from: "a", to: "b" }] } }),
      /unknown component "a"/,
    ],
  ])("explains why it rejects %s", (_name, text, message) => {
    const result = importDesign(text);
    expect(result.ok).toBe(false);
    expect(result.ok ? "" : result.error).toMatch(message);
  });
});
