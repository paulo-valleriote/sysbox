const REDUCED = "(prefers-reduced-motion: reduce)";

const wait = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

/**
 * Nodes are measured and fitted a few frames after the canvas mounts; the new screen is captured once they are visible.
 * Timers, not animation frames: the page may not paint while it waits, and the wait is capped either way.
 */
async function canvasReady(timeoutMs: number): Promise<void> {
  const until = performance.now() + timeoutMs;
  while (performance.now() < until) {
    await wait(16);
    const nodes = [...document.querySelectorAll<HTMLElement>(".react-flow__node")];
    if (nodes.length > 0 && nodes.every((node) => node.style.visibility !== "hidden")) break;
  }
  await wait(48);
}

/**
 * Runs a screen change as a View Transition, so the Components that exist on both screens morph into place.
 * Browsers without the API, and visitors who prefer reduced motion, just get the change.
 */
export function transitionScreen(update: () => void, flush: (update: () => void) => void): void {
  const root = document.documentElement;
  if (typeof document.startViewTransition !== "function" || window.matchMedia?.(REDUCED).matches) {
    update();
    return;
  }
  root.dataset.vt = "";
  const transition = document.startViewTransition(async () => {
    flush(update);
    await canvasReady(600);
  });
  void transition.finished.finally(() => delete root.dataset.vt);
}
