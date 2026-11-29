import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createAutosaver, type DesignStore, type SavedDesign } from "./autosave";
import { createEditor } from "./editor";
import { STARTER_DESIGN } from "../starter";

function memoryStore() {
  const writes: SavedDesign[] = [];
  const store: DesignStore = {
    load: async () => writes.at(-1) ?? null,
    save: async (saved) => void writes.push(saved),
    clear: async () => void (writes.length = 0),
  };
  return { store, writes };
}

const editor = createEditor(STARTER_DESIGN);
const moved = { ...editor.positions, api: { x: 1, y: 2 } };

describe("autosave", () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  it("saves the latest Design once changes stop coming", async () => {
    const { store, writes } = memoryStore();
    const autosave = createAutosaver(store, 500);
    autosave.schedule(editor.design, editor.positions);
    await vi.advanceTimersByTimeAsync(300);
    autosave.schedule(editor.design, moved);
    await vi.advanceTimersByTimeAsync(400);
    expect(writes).toHaveLength(0);
    await vi.advanceTimersByTimeAsync(200);
    expect(writes).toEqual([{ design: editor.design, positions: moved }]);
  });

  it("flush saves pending work at once, and nothing twice", async () => {
    const { store, writes } = memoryStore();
    const autosave = createAutosaver(store, 500);
    autosave.schedule(editor.design, moved);
    await autosave.flush();
    await autosave.flush();
    await vi.advanceTimersByTimeAsync(1000);
    expect(writes).toHaveLength(1);
  });

  it("keeps going when the store fails", async () => {
    const store: DesignStore = { load: async () => null, save: async () => Promise.reject(new Error("quota")), clear: async () => {} };
    const onError = vi.fn();
    const autosave = createAutosaver(store, 10, onError);
    autosave.schedule(editor.design, moved);
    await vi.advanceTimersByTimeAsync(20);
    expect(onError).toHaveBeenCalledOnce();
  });

  it("cancel drops a save that is waiting, so a cleared store stays clear", async () => {
    const { store, writes } = memoryStore();
    const autosave = createAutosaver(store, 500);
    autosave.schedule(editor.design, moved);
    autosave.cancel();
    await vi.advanceTimersByTimeAsync(1000);
    await autosave.flush();
    expect(writes).toHaveLength(0);
  });
});
