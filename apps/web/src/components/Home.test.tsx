// @vitest-environment happy-dom
import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { PrefsProvider } from "../prefs";
import { BUNDLED_SCENARIOS } from "../scenarios";
import { Home } from "./Home";

function setup(canContinue = false) {
  const handlers = { onQuickStart: vi.fn(), onContinue: vi.fn(), onOpen: vi.fn(), onCreate: vi.fn() };
  render(
    <PrefsProvider>
      <Home scenarios={BUNDLED_SCENARIOS} canContinue={canContinue} {...handlers} />
    </PrefsProvider>,
  );
  return handlers;
}

describe("Home", () => {
  it("leads with the headline and the way into the Playground", async () => {
    const { onQuickStart } = setup();
    expect(screen.getByRole("heading", { level: 1 })).toHaveTextContent("Build it.Push it.Watch it break.");
    await userEvent.click(screen.getByRole("button", { name: "Start now" }));
    expect(onQuickStart).toHaveBeenCalledOnce();
  });

  it("offers to continue only when a Design was saved", () => {
    setup(false);
    expect(screen.queryByRole("button", { name: "Continue where I left off" })).toBeNull();
  });

  it("describes the animated Design in text and hides the drawing from assistive tech", () => {
    setup();
    expect(screen.getByText(/the Service saturates and becomes the bottleneck/)).toHaveClass("sr-only");
    expect(document.querySelector(".hero-flow")).toHaveAttribute("aria-hidden", "true");
  });

  it("opens a bundled Scenario from its card and shows the map of its Design", async () => {
    const { onOpen } = setup();
    const cards = screen.getAllByRole("listitem").filter((li) => li.classList.contains("card"));
    expect(cards).toHaveLength(BUNDLED_SCENARIOS.length + 1);
    const first = cards[0]!;
    expect(first.querySelectorAll(".map-node")).toHaveLength(BUNDLED_SCENARIOS[0]!.design.components.length);
    await userEvent.click(within(first).getByRole("button", { name: "Start scenario" }));
    expect(onOpen).toHaveBeenCalledWith(BUNDLED_SCENARIOS[0]);
  });

  it("opens the creator from the last card", async () => {
    const { onCreate } = setup();
    await userEvent.click(screen.getByRole("button", { name: "Create a scenario" }));
    expect(onCreate).toHaveBeenCalledOnce();
  });
});
