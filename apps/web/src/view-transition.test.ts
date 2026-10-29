// @vitest-environment happy-dom
import { afterEach, describe, expect, it, vi } from "vitest";
import { transitionScreen } from "./view-transition";

describe("transitionScreen", () => {
  afterEach(() => {
    delete (document as { startViewTransition?: unknown }).startViewTransition;
    delete document.documentElement.dataset.vt;
  });

  it("just makes the change when the browser has no View Transitions", () => {
    const update = vi.fn();
    transitionScreen(update, (fn) => fn());
    expect(update).toHaveBeenCalledOnce();
    expect(document.documentElement.dataset.vt).toBeUndefined();
  });

  it("marks the page while the transition runs and unmarks it after", async () => {
    let finish!: () => void;
    const finished = new Promise<void>((resolve) => (finish = resolve));
    (document as { startViewTransition?: unknown }).startViewTransition = vi.fn(() => ({ finished }));
    const update = vi.fn();
    transitionScreen(update, (fn) => fn());
    expect(document.documentElement.dataset.vt).toBe("");
    finish();
    await finished;
    await Promise.resolve();
    expect(document.documentElement.dataset.vt).toBeUndefined();
  });
});
