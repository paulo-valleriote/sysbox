import { describe, expect, it } from "vitest";
import { createEditor, editorReducer } from "./editor";
import { shortcutFor, type Shortcut } from "./shortcuts";

const key = (k: string, mods: { ctrl?: boolean; shift?: boolean } = {}) => ({
  key: k,
  ctrl: mods.ctrl ?? false,
  shift: mods.shift ?? false,
});
const kinds = ["client", "load-balancer", "service"] as const;

describe("shortcutFor", () => {
  it("adds the Nth available component with a number key", () => {
    const state = createEditor();
    expect(shortcutFor(key("1"), state, kinds)).toEqual({ type: "add", kind: "client" });
    expect(shortcutFor(key("3"), state, kinds)).toEqual({ type: "add", kind: "service" });
    expect(shortcutFor(key("4"), state, kinds)).toBeNull();
  });

  it("toggles play with space", () => {
    expect(shortcutFor(key(" "), createEditor(), kinds)).toEqual({ type: "toggle-play" });
  });

  it("maps undo and redo to ctrl+z, ctrl+shift+z and ctrl+y", () => {
    const state = createEditor();
    expect(shortcutFor(key("z", { ctrl: true }), state, kinds)).toEqual({ type: "undo" });
    expect(shortcutFor(key("z", { ctrl: true, shift: true }), state, kinds)).toEqual({ type: "redo" });
    expect(shortcutFor(key("y", { ctrl: true }), state, kinds)).toEqual({ type: "redo" });
  });

  it("deletes the selection with Delete or Backspace", () => {
    expect(shortcutFor(key("Delete"), createEditor(), kinds)).toEqual({ type: "delete-selection" });
    expect(shortcutFor(key("Backspace"), createEditor(), kinds)).toEqual({ type: "delete-selection" });
  });

  it("connects from the keyboard: c begins, c on another component finishes, Escape cancels", () => {
    let state = createEditor();
    state = editorReducer(state, { type: "add", kind: "client" });
    expect(shortcutFor(key("c"), state, kinds)).toEqual({ type: "begin-connect" });
    state = editorReducer(state, { type: "begin-connect" });
    expect(shortcutFor(key("c"), state, kinds)).toEqual({ type: "finish-connect" });
    expect(shortcutFor(key("Escape"), state, kinds)).toEqual({ type: "cancel-connect" });
    expect(shortcutFor(key("Escape"), createEditor(), kinds)).toEqual({ type: "select", selection: null });
  });

  it("selects the next and previous component with n and p, wrapping around", () => {
    let state = createEditor();
    for (const kind of ["client", "service", "cache"] as const) state = editorReducer(state, { type: "add", kind });
    const select = (id: string): Shortcut => ({ type: "select", selection: { kind: "component", id } });
    expect(shortcutFor(key("n"), state, kinds)).toEqual(select("client")); // from cache (selected) wraps to client
    state = editorReducer(state, { type: "select", selection: { kind: "component", id: "client" } });
    expect(shortcutFor(key("n"), state, kinds)).toEqual(select("service"));
    expect(shortcutFor(key("p"), state, kinds)).toEqual(select("cache"));
    expect(shortcutFor(key("n"), createEditor(), kinds)).toBeNull();
  });

  it("ignores unknown keys and modified number keys", () => {
    expect(shortcutFor(key("q"), createEditor(), kinds)).toBeNull();
    expect(shortcutFor(key("1", { ctrl: true }), createEditor(), kinds)).toBeNull();
  });
});
