import type { Design } from "@sysbox/schema";
import type { Position } from "./editor";

export interface SavedDesign {
  design: Design;
  positions: Record<string, Position>;
}

/** Where the working Design is kept between visits. */
export interface DesignStore {
  load(): Promise<SavedDesign | null>;
  save(saved: SavedDesign): Promise<void>;
  clear(): Promise<void>;
}

/** Saves after changes stop for `delayMs`; a failing store is reported, never fatal. */
export function createAutosaver(store: DesignStore, delayMs: number, onError: (error: unknown) => void = () => {}) {
  let timer: ReturnType<typeof setTimeout> | undefined;
  let pending: SavedDesign | undefined;

  async function flush(): Promise<void> {
    clearTimeout(timer);
    timer = undefined;
    const saved = pending;
    pending = undefined;
    if (saved === undefined) return;
    try {
      await store.save(saved);
    } catch (error) {
      onError(error);
    }
  }

  return {
    schedule(design: Design, positions: Record<string, Position>) {
      pending = { design, positions };
      clearTimeout(timer);
      timer = setTimeout(() => void flush(), delayMs);
    },
    flush,
    /** Drops a save that is waiting, so an older Design is not written after a clear. */
    cancel() {
      clearTimeout(timer);
      timer = undefined;
      pending = undefined;
    },
  };
}
