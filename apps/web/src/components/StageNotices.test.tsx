// @vitest-environment happy-dom
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { PrefsProvider } from "../prefs";
import type { SimulationControls } from "../sim/use-simulation";
import { COACH_PRESSURE } from "../starter";
import { StageNotices } from "./StageNotices";

function sim(over: Partial<SimulationControls> = {}): SimulationControls {
  return {
    frame: null,
    shown: null,
    history: [],
    particles: [],
    flashes: [],
    playing: false,
    speed: 0.5,
    pressure: 1,
    pauseOnEvents: false,
    play: vi.fn(),
    pause: vi.fn(),
    reset: vi.fn(),
    restoreDefaults: vi.fn(),
    step: vi.fn(),
    setPauseOnEvents: vi.fn(),
    setSpeed: vi.fn(),
    setPressure: vi.fn(),
    ...over,
  };
}

const setup = (controls: SimulationControls, coach = true) => {
  const onDismissCoach = vi.fn();
  render(
    <PrefsProvider>
      <StageNotices sim={controls} connectFrom={null} coach={coach} onDismissCoach={onDismissCoach} />
    </PrefsProvider>,
  );
  return { onDismissCoach };
};

describe("StageNotices", () => {
  it("keeps its live region in the page even when it has nothing to say", () => {
    setup(sim(), false);
    expect(screen.getByRole("status")).toBeEmptyDOMElement();
  });

  it("suggests a Pressure that breaks the Design, and runs it when taken", async () => {
    const controls = sim();
    setup(controls);
    await userEvent.click(screen.getByRole("button", { name: `Try ${COACH_PRESSURE}×` }));
    expect(controls.setPressure).toHaveBeenCalledWith(COACH_PRESSURE);
    expect(controls.play).toHaveBeenCalled();
  });

  it("can be dismissed", async () => {
    const { onDismissCoach } = setup(sim());
    await userEvent.click(screen.getByRole("button", { name: "Dismiss" }));
    expect(onDismissCoach).toHaveBeenCalledOnce();
  });

  it("stops suggesting once Pressure is no longer 1", () => {
    setup(sim({ pressure: 3 }));
    expect(screen.queryByRole("button", { name: /Try/ })).not.toBeInTheDocument();
  });

  it("says why the run paused itself and resumes it", async () => {
    const controls = sim({ frame: { events: ["first-failure"] } as SimulationControls["frame"] });
    setup(controls);
    expect(screen.getByRole("status")).toHaveTextContent("Paused: first failure. Select a Component to see why.");
    expect(screen.queryByRole("button", { name: /Try/ })).not.toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Resume" }));
    expect(controls.play).toHaveBeenCalled();
  });
});
