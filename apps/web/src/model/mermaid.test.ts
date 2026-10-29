import { describe, expect, it } from "vitest";
import { designSchema, type ComponentKind, type Design } from "@sysbox/schema";
import { defaultComponent } from "./defaults";
import { toMermaid } from "./mermaid";

function design(input: unknown): Design {
  return designSchema.parse(input);
}

const comp = (id: string, kind: ComponentKind, extra: object = {}) => ({ ...defaultComponent(kind, id), ...extra });

describe("toMermaid", () => {
  const small = design({
    components: [
      comp("web", "client"),
      comp("lb", "load-balancer"),
      comp("api", "service", { name: "Orders API" }),
      comp("jobs", "queue"),
      comp("db", "database"),
    ],
    edges: [
      { id: "e1", from: "web", to: "lb" },
      { id: "e2", from: "lb", to: "api", timeoutMs: 500, retries: 2 },
      { id: "e3", from: "api", to: "jobs", timeoutMs: 200 },
      { id: "e4", from: "api", to: "db", retries: 1 },
    ],
  });

  it("draws a flowchart LR with the canvas shapes and edge labels", () => {
    expect(toMermaid(small).split("\n")).toEqual([
      "flowchart LR",
      '  web{{"web (Client)"}}',
      '  lb{{"lb (Load Balancer)"}}',
      '  api("Orders API (Service)")',
      '  jobs(["jobs (Queue)"])',
      '  db[("db (Database)")]',
      "  web --> lb",
      "  lb -->|timeout 500 ms, 2 retries| api",
      "  api -->|timeout 200 ms| jobs",
      "  api -->|1 retry| db",
    ]);
  });

  it("is deterministic", () => {
    expect(toMermaid(small)).toBe(toMermaid(small));
  });

  it("returns just the header for an empty Design", () => {
    expect(toMermaid(design({}))).toBe("flowchart LR");
  });

  it("makes ids safe, unique and never reserved", () => {
    const text = toMermaid(
      design({
        components: [comp("a-b", "service"), comp("a b", "service"), comp("end", "service"), comp("ção", "service")],
        edges: [{ id: "e", from: "a-b", to: "end" }],
      }),
    );
    const ids = [...text.matchAll(/^ {2}(\w+)\(/gm)].map((m) => m[1]!);
    expect(ids).toHaveLength(4);
    expect(new Set(ids).size).toBe(4);
    expect(ids).not.toContain("end");
    expect(ids.every((id) => /^[A-Za-z0-9_]+$/.test(id))).toBe(true);
    expect(text).toContain(`  ${ids[0]} --> ${ids[2]}`);
  });

  it("escapes characters that break labels", () => {
    const text = toMermaid(design({ components: [comp("x", "service", { name: 'a "q" <b> |c| [d] (e)\nf' })] }));
    expect(text.split("\n")[1]).toBe('  x("a #quot;q#quot; #lt;b#gt; #124;c#124; #91;d#93; #40;e#41; f (Service)")');
  });
});
