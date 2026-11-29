import type { ComponentKind } from "@sysbox/schema";
import type { EditorAction, EditorState } from "./editor";

export type Shortcut = EditorAction | { type: "toggle-play" };

export interface KeyInput {
  key: string;
  ctrl: boolean;
  shift: boolean;
}

/** Keyboard commands for the canvas; `null` means the key is not ours. */
export function shortcutFor(
  { key, ctrl, shift }: KeyInput,
  state: EditorState,
  availableKinds: readonly ComponentKind[],
): Shortcut | null {
  if (ctrl) {
    const lower = key.toLowerCase();
    if (lower === "z") return { type: shift ? "redo" : "undo" };
    if (lower === "y") return { type: "redo" };
    return null;
  }
  if (/^[1-9]$/.test(key)) {
    const kind = availableKinds[Number(key) - 1];
    return kind === undefined ? null : { type: "add", kind };
  }
  switch (key) {
    case " ":
      return { type: "toggle-play" };
    case "Delete":
    case "Backspace":
      return { type: "delete-selection" };
    case "c":
      return { type: state.connectFrom === null ? "begin-connect" : "finish-connect" };
    case "Escape":
      return state.connectFrom !== null
        ? { type: "cancel-connect" }
        : { type: "select", selection: null };
    case "n":
    case "p": {
      const ids = state.design.components.map((c) => c.id);
      if (ids.length === 0) return null;
      const current = state.selection?.kind === "component" ? ids.indexOf(state.selection.id) : -1;
      const step = key === "n" ? 1 : -1;
      const next = current === -1 ? (step === 1 ? 0 : ids.length - 1) : (current + step + ids.length) % ids.length;
      return { type: "select", selection: { kind: "component", id: ids[next]! } };
    }
    default:
      return null;
  }
}
