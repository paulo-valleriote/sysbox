import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { scenarioJsonSchema } from "./index";

describe("scenarioJsonSchema", () => {
  it("describes the authoring format: defaulted fields are optional", () => {
    const schema = scenarioJsonSchema() as any;
    expect(schema.$schema).toContain("json-schema.org");
    expect(schema.required).toEqual(
      expect.arrayContaining(["id", "title", "requestClasses", "timeline", "objectives"]),
    );
    expect(schema.required).not.toContain("design");
  });

  it("matches the committed scenario.schema.json (run `npm run generate:schema` after schema changes)", () => {
    const committed = JSON.parse(
      readFileSync(new URL("../scenario.schema.json", import.meta.url), "utf8"),
    );
    expect(committed).toEqual(scenarioJsonSchema());
  });
});
