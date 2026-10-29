import {
  componentSchema,
  designSchema,
  edgeSchema,
  type ComponentKind,
  type Design,
  type DesignInput,
  type Edge,
} from "@sysbox/schema";
import { defaultComponent } from "./defaults";

export type Position = { x: number; y: number };
export type Selection = { kind: "component" | "edge"; id: string } | null;

type Entry = { design: Design; positions: Record<string, Position>; selection: Selection };

export interface EditorState extends Entry {
  /** Source of a connection being made from the keyboard. */
  connectFrom: string | null;
  past: Entry[];
  future: Entry[];
  /** Key of the last coalescible edit, so a run of the same edit is one undo step. */
  lastEdit: string | null;
}

export type EditorAction =
  | { type: "add"; kind: ComponentKind; position?: Position }
  | { type: "connect"; from: string; to: string }
  | { type: "begin-connect" }
  | { type: "finish-connect" }
  | { type: "cancel-connect" }
  | { type: "select"; selection: Selection }
  | { type: "set-params"; id: string; patch: Record<string, unknown> }
  | { type: "set-edge"; id: string; patch: Partial<Pick<Edge, "timeoutMs" | "retries" | "classes">> }
  | { type: "move"; id: string; position: Position }
  /** The drag that was producing `move`s is over: the next move is a new undo step. */
  | { type: "end-move" }
  | { type: "delete-selection" }
  /** Lays every Component out again, as on load; a single undo step. */
  | { type: "arrange" }
  /** Replaces everything with a Design from outside (saved or imported); history starts over. */
  | { type: "load"; design: Design; positions: Record<string, Position> }
  /** Back to `initial` laid out as on open: selection, connection and history are cleared too. */
  | { type: "reset"; initial: DesignInput }
  | { type: "undo" }
  | { type: "redo" };

const HISTORY_LIMIT = 100;
const COLUMN_GAP = 260;
const ROW_GAP = 150;
const MARGIN = 60;

/** Columns by distance from the Clients, so a loaded Design reads left to right. */
export function layout(design: Design): Record<string, Position> {
  const depth = new Map<string, number>();
  const queue = design.components.filter((c) => c.kind === "client").map((c) => c.id);
  queue.forEach((id) => depth.set(id, 0));
  for (let i = 0; i < queue.length; i++) {
    const from = queue[i]!;
    for (const edge of design.edges) {
      if (edge.from === from && !depth.has(edge.to)) {
        depth.set(edge.to, depth.get(from)! + 1);
        queue.push(edge.to);
      }
    }
  }
  const lastColumn = Math.max(0, ...depth.values());
  const rows = new Map<number, number>();
  const positions: Record<string, Position> = {};
  for (const { id } of design.components) {
    const column = depth.get(id) ?? lastColumn + 1;
    const row = rows.get(column) ?? 0;
    rows.set(column, row + 1);
    positions[id] = { x: MARGIN + column * COLUMN_GAP, y: MARGIN + row * ROW_GAP };
  }
  return positions;
}

export function createEditor(initial?: DesignInput): EditorState {
  const design = designSchema.parse(initial ?? {});
  return {
    design,
    positions: layout(design),
    selection: null,
    connectFrom: null,
    past: [],
    future: [],
    lastEdit: null,
  };
}

const entryOf = ({ design, positions, selection }: EditorState): Entry => ({ design, positions, selection });

/** Applies a change and records the previous state for undo. */
function commit(state: EditorState, change: Partial<Entry>, coalesceKey?: string): EditorState {
  const merge = coalesceKey !== undefined && state.lastEdit === coalesceKey && state.past.length > 0;
  return {
    ...state,
    ...change,
    past: merge ? state.past : [...state.past, entryOf(state)].slice(-HISTORY_LIMIT),
    future: [],
    lastEdit: coalesceKey ?? null,
  };
}

function uniqueId(base: string, taken: Set<string>): string {
  if (!taken.has(base)) return base;
  for (let n = 2; ; n++) if (!taken.has(`${base}-${n}`)) return `${base}-${n}`;
}

function freeSpot(positions: Record<string, Position>): Position {
  const used = new Set(Object.values(positions).map((p) => `${p.x},${p.y}`));
  for (let n = 0; ; n++) {
    const spot = { x: MARGIN + (n % 4) * COLUMN_GAP, y: MARGIN + Math.floor(n / 4) * ROW_GAP };
    if (!used.has(`${spot.x},${spot.y}`)) return spot;
  }
}

function deepMerge(base: Record<string, unknown>, patch: Record<string, unknown>) {
  const result: Record<string, unknown> = { ...base };
  for (const [key, value] of Object.entries(patch)) {
    const current = result[key];
    const bothObjects =
      typeof value === "object" && value !== null && typeof current === "object" && current !== null;
    result[key] = bothObjects
      ? deepMerge(current as Record<string, unknown>, value as Record<string, unknown>)
      : value;
  }
  return result;
}

export function editorReducer(state: EditorState, action: EditorAction): EditorState {
  const { design } = state;
  switch (action.type) {
    case "add": {
      const taken = new Set(design.components.map((c) => c.id));
      const id = uniqueId(action.kind, taken);
      return commit(state, {
        design: { ...design, components: [...design.components, defaultComponent(action.kind, id)] },
        positions: { ...state.positions, [id]: action.position ?? freeSpot(state.positions) },
        selection: { kind: "component", id },
      });
    }
    case "connect": {
      const { from, to } = action;
      const source = design.components.find((c) => c.id === from);
      const target = design.components.find((c) => c.id === to);
      const duplicate = design.edges.some((e) => e.from === from && e.to === to);
      if (!source || !target || from === to || target.kind === "client" || duplicate) return state;
      const id = uniqueId(
        `${from}-${to}`,
        new Set(design.edges.map((e) => e.id)),
      );
      const edge = edgeSchema.parse({ id, from, to });
      return commit(state, {
        design: { ...design, edges: [...design.edges, edge] },
        selection: { kind: "edge", id },
      });
    }
    case "begin-connect":
      return state.selection?.kind === "component" ? { ...state, connectFrom: state.selection.id } : state;
    case "finish-connect": {
      const { connectFrom, selection } = state;
      if (connectFrom === null || selection?.kind !== "component") return state;
      const connected = editorReducer(state, { type: "connect", from: connectFrom, to: selection.id });
      return { ...connected, connectFrom: null };
    }
    case "cancel-connect":
      return { ...state, connectFrom: null };
    case "select":
      return { ...state, selection: action.selection, lastEdit: null };
    case "set-params": {
      const component = design.components.find((c) => c.id === action.id);
      if (!component) return state;
      const parsed = componentSchema.safeParse({
        ...component,
        params: deepMerge(component.params as Record<string, unknown>, action.patch),
      });
      if (!parsed.success) return state;
      return commit(
        state,
        { design: { ...design, components: design.components.map((c) => (c.id === action.id ? parsed.data : c)) } },
        `params:${action.id}:${Object.keys(action.patch).sort().join(",")}`,
      );
    }
    case "set-edge": {
      const edge = design.edges.find((e) => e.id === action.id);
      if (!edge) return state;
      const parsed = edgeSchema.safeParse({ ...edge, ...action.patch });
      if (!parsed.success) return state;
      return commit(
        state,
        { design: { ...design, edges: design.edges.map((e) => (e.id === action.id ? parsed.data : e)) } },
        `edge:${action.id}:${Object.keys(action.patch).sort().join(",")}`,
      );
    }
    case "move":
      return commit(state, { positions: { ...state.positions, [action.id]: action.position } }, `move:${action.id}`);
    case "end-move":
      return { ...state, lastEdit: null };
    case "arrange":
      return commit(state, { positions: layout(design) });
    case "delete-selection": {
      const { selection } = state;
      if (selection === null) return state;
      if (selection.kind === "edge") {
        return commit(state, {
          design: { ...design, edges: design.edges.filter((e) => e.id !== selection.id) },
          selection: null,
        });
      }
      const positions = { ...state.positions };
      delete positions[selection.id];
      return {
        ...commit(state, {
          design: {
            components: design.components.filter((c) => c.id !== selection.id),
            edges: design.edges.filter((e) => e.from !== selection.id && e.to !== selection.id),
          },
          positions,
          selection: null,
        }),
        connectFrom: state.connectFrom === selection.id ? null : state.connectFrom,
      };
    }
    case "load":
      return {
        design: action.design,
        positions: { ...layout(action.design), ...action.positions },
        selection: null,
        connectFrom: null,
        past: [],
        future: [],
        lastEdit: null,
      };
    case "reset":
      return createEditor(action.initial);
    case "undo": {
      const previous = state.past.at(-1);
      if (!previous) return state;
      return {
        ...state,
        ...previous,
        connectFrom: null,
        past: state.past.slice(0, -1),
        future: [entryOf(state), ...state.future],
        lastEdit: null,
      };
    }
    case "redo": {
      const [next, ...rest] = state.future;
      if (!next) return state;
      return {
        ...state,
        ...next,
        connectFrom: null,
        past: [...state.past, entryOf(state)],
        future: rest,
        lastEdit: null,
      };
    }
  }
}
