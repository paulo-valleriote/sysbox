import { describe, expect, it } from "vitest";
import { createEditor, editorReducer, type EditorAction, type EditorState } from "./editor";
import { STARTER_DESIGN } from "../starter";

function run(state: EditorState, ...actions: EditorAction[]): EditorState {
  return actions.reduce(editorReducer, state);
}

const ids = (state: EditorState) => state.design.components.map((c) => c.id);

describe("editor", () => {
  describe("adding components", () => {
    it("adds a component with realistic defaults, a unique id and selects it", () => {
      const state = run(createEditor(), { type: "add", kind: "service" }, { type: "add", kind: "service" });
      expect(ids(state)).toEqual(["service", "service-2"]);
      expect(state.selection).toEqual({ kind: "component", id: "service-2" });
      const service = state.design.components[0]!;
      expect(service).toMatchObject({ kind: "service", params: { instances: 1, serviceTime: { meanMs: 20 } } });
    });

    it("places a component where it was dropped", () => {
      const state = run(createEditor(), { type: "add", kind: "cache", position: { x: 300, y: 120 } });
      expect(state.positions.cache).toEqual({ x: 300, y: 120 });
    });

    it("places new components apart from each other", () => {
      const state = run(createEditor(), { type: "add", kind: "cache" }, { type: "add", kind: "database" });
      const [a, b] = ids(state).map((id) => state.positions[id]!);
      expect(a).not.toEqual(b);
    });

    it("keeps a single client rate default usable", () => {
      const state = run(createEditor(), { type: "add", kind: "client" });
      expect(state.design.components[0]).toMatchObject({ kind: "client", params: { rps: 50 } });
    });
  });

  describe("connecting", () => {
    const two = () => run(createEditor(), { type: "add", kind: "client" }, { type: "add", kind: "service" });

    it("connects two components and selects the new edge", () => {
      const state = run(two(), { type: "connect", from: "client", to: "service" });
      expect(state.design.edges).toEqual([
        { id: "client-service", from: "client", to: "service", retries: 0 },
      ]);
      expect(state.selection).toEqual({ kind: "edge", id: "client-service" });
    });

    it("ignores self loops, duplicates, unknown ends and edges into a client", () => {
      const connected = run(two(), { type: "connect", from: "client", to: "service" });
      const attempts: EditorAction[] = [
        { type: "connect", from: "service", to: "service" },
        { type: "connect", from: "client", to: "service" },
        { type: "connect", from: "client", to: "ghost" },
        { type: "connect", from: "service", to: "client" },
      ];
      for (const attempt of attempts) {
        expect(run(connected, attempt).design).toBe(connected.design);
      }
    });

    it("connects from the keyboard: begin on the selection, select a target, finish", () => {
      let state = two();
      state = run(
        state,
        { type: "select", selection: { kind: "component", id: "client" } },
        { type: "begin-connect" },
      );
      expect(state.connectFrom).toBe("client");
      state = run(state, { type: "select", selection: { kind: "component", id: "service" } }, { type: "finish-connect" });
      expect(state.design.edges).toHaveLength(1);
      expect(state.connectFrom).toBeNull();
    });

    it("cancels a pending connection and ignores finishing without one", () => {
      const state = run(two(), { type: "select", selection: { kind: "component", id: "client" } }, { type: "begin-connect" });
      expect(run(state, { type: "cancel-connect" }).connectFrom).toBeNull();
      expect(run(two(), { type: "finish-connect" }).design.edges).toEqual([]);
    });
  });

  describe("editing", () => {
    it("updates parameters, deep-merging serviceTime", () => {
      const state = run(
        createEditor(),
        { type: "add", kind: "service" },
        { type: "set-params", id: "service", patch: { instances: 3 } },
        { type: "set-params", id: "service", patch: { serviceTime: { meanMs: 50 } } },
      );
      expect(state.design.components[0]).toMatchObject({
        params: { instances: 3, serviceTime: { meanMs: 50, distribution: "lognormal" } },
      });
    });

    it("updates edge settings", () => {
      const state = run(
        createEditor(),
        { type: "add", kind: "client" },
        { type: "add", kind: "service" },
        { type: "connect", from: "client", to: "service" },
        { type: "set-edge", id: "client-service", patch: { timeoutMs: 500, retries: 2 } },
      );
      expect(state.design.edges[0]).toMatchObject({ timeoutMs: 500, retries: 2 });
    });

    it("deletes the selection together with the edges touching it", () => {
      const state = run(
        createEditor(),
        { type: "add", kind: "client" },
        { type: "add", kind: "service" },
        { type: "add", kind: "database" },
        { type: "connect", from: "client", to: "service" },
        { type: "connect", from: "service", to: "database" },
        { type: "select", selection: { kind: "component", id: "service" } },
        { type: "delete-selection" },
      );
      expect(ids(state)).toEqual(["client", "database"]);
      expect(state.design.edges).toEqual([]);
      expect(state.positions.service).toBeUndefined();
      expect(state.selection).toBeNull();
    });

    it("deletes a selected edge only", () => {
      const state = run(
        createEditor(),
        { type: "add", kind: "client" },
        { type: "add", kind: "service" },
        { type: "connect", from: "client", to: "service" },
        { type: "delete-selection" },
      );
      expect(ids(state)).toEqual(["client", "service"]);
      expect(state.design.edges).toEqual([]);
    });

    it("records a whole drag as one undoable move", () => {
      const added = run(createEditor(), { type: "add", kind: "service", position: { x: 10, y: 10 } });
      const dragged = run(
        added,
        { type: "move", id: "service", position: { x: 50, y: 60 } },
        { type: "move", id: "service", position: { x: 90, y: 99 } },
        { type: "end-move" },
      );
      expect(dragged.positions.service).toEqual({ x: 90, y: 99 });
      const undone = run(dragged, { type: "undo" });
      expect(undone.positions.service).toEqual({ x: 10, y: 10 });
      expect(undone.design.components).toHaveLength(1); // the component itself is still there
      expect(run(undone, { type: "redo" })).toEqual(dragged);
    });

    it("arranges every component back to the layout and undoes it as one step", () => {
      const laid = run(
        createEditor(),
        { type: "add", kind: "client" },
        { type: "add", kind: "service" },
        { type: "connect", from: "client", to: "service" },
      );
      const original = { ...laid.positions };
      const moved = run(laid, { type: "move", id: "service", position: { x: 700, y: 500 } }, { type: "end-move" });
      const arranged = run(moved, { type: "arrange" });
      expect(arranged.positions).toEqual(original);
      expect(run(arranged, { type: "undo" }).positions.service).toEqual({ x: 700, y: 500 });
    });

    it("keeps two separate drags of the same component as two undo steps", () => {
      let state = run(createEditor(), { type: "add", kind: "service", position: { x: 0, y: 0 } });
      state = run(state, { type: "move", id: "service", position: { x: 5, y: 5 } }, { type: "end-move" });
      state = run(state, { type: "move", id: "service", position: { x: 9, y: 9 } }, { type: "end-move" });
      expect(run(state, { type: "undo" }).positions.service).toEqual({ x: 5, y: 5 });
    });
  });

  describe("undo and redo", () => {
    it("undoes and redoes structural changes, selection included", () => {
      const added = run(createEditor(), { type: "add", kind: "service" }, { type: "add", kind: "cache" });
      const undone = run(added, { type: "undo" });
      expect(ids(undone)).toEqual(["service"]);
      expect(run(undone, { type: "redo" })).toEqual(added);
      expect(run(createEditor(), { type: "undo" })).toEqual(createEditor());
    });

    it("drops the redo stack when a new change is made", () => {
      const state = run(
        createEditor(),
        { type: "add", kind: "service" },
        { type: "undo" },
        { type: "add", kind: "cache" },
        { type: "redo" },
      );
      expect(ids(state)).toEqual(["cache"]);
    });

    it("merges a run of edits to the same parameter into one undo step", () => {
      const base = run(createEditor(), { type: "add", kind: "service" });
      let state = base;
      for (const instances of [2, 3, 4, 5]) state = run(state, { type: "set-params", id: "service", patch: { instances } });
      expect(state.design.components[0]).toMatchObject({ params: { instances: 5 } });
      expect(run(state, { type: "undo" }).design).toEqual(base.design);
    });

    it("does not merge edits to different parameters", () => {
      let state = run(createEditor(), { type: "add", kind: "service" });
      const before = (state.design.components[0] as { params: { concurrency: number } }).params.concurrency;
      state = run(state, { type: "set-params", id: "service", patch: { instances: 2 } }, { type: "set-params", id: "service", patch: { concurrency: 4 } });
      const undone = run(state, { type: "undo" });
      expect(undone.design.components[0]).toMatchObject({ params: { instances: 2, concurrency: before } });
    });

    it("undoes in the order things happened: the move first, then the edit before it", () => {
      let state = run(createEditor(), { type: "add", kind: "service", position: { x: 10, y: 10 } });
      state = run(state, { type: "set-params", id: "service", patch: { instances: 3 } });
      state = run(state, { type: "move", id: "service", position: { x: 500, y: 400 } }, { type: "end-move" });
      const first = run(state, { type: "undo" });
      expect(first.positions.service).toEqual({ x: 10, y: 10 });
      expect(first.design.components[0]).toMatchObject({ params: { instances: 3 } });
      const second = run(first, { type: "undo" });
      expect(second.design.components[0]).toMatchObject({ params: { instances: 1 } });
    });

    it("brings a deleted component back where it was", () => {
      let state = run(createEditor(), { type: "add", kind: "service", position: { x: 300, y: 200 } });
      state = run(state, { type: "delete-selection" });
      expect(state.positions.service).toBeUndefined();
      const undone = run(state, { type: "undo" });
      expect(undone.positions.service).toEqual({ x: 300, y: 200 });
    });

    it("drops the position of a component whose creation is undone", () => {
      const state = run(createEditor(), { type: "add", kind: "service" }, { type: "undo" });
      expect(state.positions).toEqual({});
    });

    it("starts a new undo step when something else happened between two edits of one field", () => {
      let state = run(createEditor(), { type: "add", kind: "service" }, { type: "add", kind: "cache" });
      const edit = (instances: number): EditorAction => ({ type: "set-params", id: "service", patch: { instances } });
      state = run(state, edit(2), { type: "select", selection: { kind: "component", id: "cache" } }, edit(3));
      const undone = run(state, { type: "undo" });
      expect(undone.design.components[0]).toMatchObject({ params: { instances: 2 } });
    });

    it("keeps at most 100 undo steps", () => {
      let state = createEditor();
      for (let i = 0; i < 120; i++) state = run(state, { type: "add", kind: "service" });
      let undone = state;
      for (let i = 0; i < 200; i++) undone = run(undone, { type: "undo" });
      expect(undone.design.components).toHaveLength(20);
    });
  });

  it("starts from an existing Design and lays it out", () => {
    const state = createEditor({
      components: [
        { id: "client", kind: "client", params: { rps: 40 } },
        { id: "api", kind: "service", params: { serviceTime: { meanMs: 20 } } },
      ],
      edges: [{ id: "e1", from: "client", to: "api" }],
    });
    expect(state.positions.client!.x).toBeLessThan(state.positions.api!.x);
    expect(state.design.components[1]).toMatchObject({ params: { instances: 1, concurrency: 1 } });
  });
});

describe("load", () => {
  it("replaces the Design and starts a fresh history", () => {
    const start = editorReducer(createEditor(), { type: "add", kind: "service" });
    const other = createEditor({ components: [{ id: "client", kind: "client", params: { rps: 5 } }] });
    const loaded = editorReducer(start, { type: "load", design: other.design, positions: { client: { x: 9, y: 9 } } });
    expect(loaded.design).toEqual(other.design);
    expect(loaded.positions).toEqual({ client: { x: 9, y: 9 } });
    expect(loaded.past).toEqual([]);
    expect(loaded.selection).toBeNull();
  });

  it("lays out Components a saved file left without a position", () => {
    const other = createEditor({ components: [{ id: "client", kind: "client", params: { rps: 5 } }] });
    const loaded = editorReducer(createEditor(), { type: "load", design: other.design, positions: {} });
    expect(loaded.positions).toEqual(other.positions);
  });
});

describe("reset", () => {
  it("goes back to the initial Design laid out as on open, with no history", () => {
    const initial = createEditor(STARTER_DESIGN);
    const changed = run(
      initial,
      { type: "add", kind: "queue" },
      { type: "move", id: "api", position: { x: 999, y: 999 } },
      { type: "set-params", id: "api", patch: { instances: 9 } },
    );
    const reset = editorReducer(changed, { type: "reset", initial: STARTER_DESIGN });
    expect(reset.design).toEqual(initial.design);
    expect(reset.positions).toEqual(initial.positions);
    expect(reset.past).toEqual([]);
    expect(reset.future).toEqual([]);
    expect(reset.lastEdit).toBeNull();
  });

  it("clears the selection and a pending connection", () => {
    const state = run(createEditor(STARTER_DESIGN), { type: "select", selection: { kind: "component", id: "api" } }, { type: "begin-connect" });
    expect(state.connectFrom).toBe("api");
    const reset = editorReducer(state, { type: "reset", initial: STARTER_DESIGN });
    expect(reset.selection).toBeNull();
    expect(reset.connectFrom).toBeNull();
  });

  it("resets to a Scenario's own Design when given it", () => {
    const scenarioDesign = createEditor({ components: [{ id: "client", kind: "client", params: { rps: 5 } }] }).design;
    const state = run(createEditor(STARTER_DESIGN), { type: "add", kind: "cache" });
    const reset = editorReducer(state, { type: "reset", initial: scenarioDesign });
    expect(reset.design).toEqual(scenarioDesign);
  });

  describe("autoscaling and the Queue mode", () => {
    const component = (state: EditorState) => state.design.components.find((c) => c.id === "api")!.params as { autoscale?: { minInstances: number; maxInstances: number } };

    it("turns autoscaling on with the schema's defaults and off again by dropping the group", () => {
      const on = run(createEditor(STARTER_DESIGN), { type: "set-params", id: "api", patch: { autoscale: { maxInstances: 8 } } });
      expect(component(on).autoscale).toMatchObject({ minInstances: 1, maxInstances: 8 });
      const off = run(on, { type: "set-params", id: "api", patch: { autoscale: undefined } });
      expect(component(off).autoscale).toBeUndefined();
    });

    it("sets a Queue's mode, and keeps the Component as it was when the mode is not one of the two", () => {
      const state = run(createEditor(STARTER_DESIGN), { type: "add", kind: "queue" });
      const queue = state.design.components.find((c) => c.kind === "queue")!;
      const mode = (s: EditorState) => (s.design.components.find((c) => c.id === queue.id)!.params as { mode?: string }).mode;
      expect(mode(state)).toBe("async");
      expect(mode(run(state, { type: "set-params", id: queue.id, patch: { mode: "sync" } }))).toBe("sync");
      expect(mode(run(state, { type: "set-params", id: queue.id, patch: { mode: "bogus" } }))).toBe("async");
    });
  });
});

