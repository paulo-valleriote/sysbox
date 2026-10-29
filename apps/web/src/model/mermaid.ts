import type { Design } from "@sysbox/schema";
import { LEARN } from "../learn";
import { shapeOf, type NodeShape } from "./node-shape";

/** Words Mermaid treats as syntax when used as a node id. */
const RESERVED = new Set(["end", "graph", "flowchart", "subgraph", "style", "class", "classdef", "click", "default", "linkstyle", "direction"]);

const OPEN: Record<NodeShape, string> = { gate: "{{", cylinder: "[(", pill: "([", rounded: "(" };
const CLOSE: Record<NodeShape, string> = { gate: "}}", cylinder: ")]", pill: "])", rounded: ")" };

const ESCAPES: Record<string, string> = {
  '"': "#quot;", "<": "#lt;", ">": "#gt;", "|": "#124;", "[": "#91;", "]": "#93;", "(": "#40;", ")": "#41;", "{": "#123;", "}": "#125;",
};

function escapeLabel(text: string): string {
  return text.replace(/\s*[\r\n]+\s*/g, " ").replace(/["<>|[\](){}]/g, (c) => ESCAPES[c]!);
}

/** One safe, unique id per Component id, in the Design's order. */
function mermaidIds(ids: string[]): Map<string, string> {
  const taken = new Set<string>();
  const result = new Map<string, string>();
  for (const id of ids) {
    let base = id.replace(/[^A-Za-z0-9_]/g, "_") || "n";
    if (RESERVED.has(base.toLowerCase())) base += "_";
    let candidate = base;
    for (let n = 2; taken.has(candidate); n++) candidate = `${base}_${n}`;
    taken.add(candidate);
    result.set(id, candidate);
  }
  return result;
}

function edgeLabel(timeoutMs: number | undefined, retries: number): string {
  const parts: string[] = [];
  if (timeoutMs !== undefined) parts.push(`timeout ${timeoutMs} ms`);
  if (retries > 0) parts.push(`${retries} ${retries === 1 ? "retry" : "retries"}`);
  return parts.join(", ");
}

/** The Design as a Mermaid `flowchart LR`; export only. Shapes follow the canvas; labels are technical and not localized. */
export function toMermaid(design: Design): string {
  const ids = mermaidIds(design.components.map((c) => c.id));
  const lines = ["flowchart LR"];
  for (const c of design.components) {
    const shape = shapeOf(c.kind);
    const label = `${escapeLabel(c.name ?? c.id)} (${LEARN[c.kind].label})`;
    lines.push(`  ${ids.get(c.id)}${OPEN[shape]}"${label}"${CLOSE[shape]}`);
  }
  for (const e of design.edges) {
    const label = edgeLabel(e.timeoutMs, e.retries);
    const arrow = label === "" ? "-->" : `-->|${label}|`;
    lines.push(`  ${ids.get(e.from)} ${arrow} ${ids.get(e.to)}`);
  }
  return lines.join("\n");
}
