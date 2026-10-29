// @vitest-environment happy-dom
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeAll, describe, expect, it, vi } from "vitest";
import { PrefsProvider } from "../prefs";
import type { SimulationControls } from "../sim/use-simulation";
import { fakeModalDialog } from "../test-dialog";
import { RunBar } from "./RunBar";

beforeAll(fakeModalDialog);

function controls(over: Partial<SimulationControls> = {}): SimulationControls {
  return {
    frame: null,
    shown: null,
    history: [],
    particles: [],
    flashes: [],
    playing: false,
    speed: 1,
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

function setup(sim = controls(), props: { onScenario?: boolean } = {}) {
  const onReset = vi.fn();
  const onTraffic = vi.fn();
  render(
    <PrefsProvider>
      <RunBar sim={sim} trafficId="steady" onTraffic={onTraffic} onReset={onReset} totalRps={100} {...props} />
    </PrefsProvider>,
  );
  return { sim, onReset, onTraffic };
}

describe("RunBar", () => {
  it("plays when stopped and pauses when playing", async () => {
    const stopped = setup();
    await userEvent.click(screen.getByRole("button", { name: "Play" }));
    expect(stopped.sim.play).toHaveBeenCalledOnce();
  });

  it("offers Pause while playing, and no Step", async () => {
    const { sim } = setup(controls({ playing: true }));
    await userEvent.click(screen.getByRole("button", { name: "Pause" }));
    expect(sim.pause).toHaveBeenCalledOnce();
    expect(screen.getByRole("button", { name: "Step" })).toBeDisabled();
  });

  it("steps while paused", async () => {
    const { sim } = setup();
    await userEvent.click(screen.getByRole("button", { name: "Step" }));
    expect(sim.step).toHaveBeenCalledOnce();
  });

  it("asks before it resets, then calls onReset", async () => {
    const { onReset } = setup();
    await userEvent.click(screen.getByRole("button", { name: "Reset" }));
    expect(onReset).not.toHaveBeenCalled();
    await userEvent.click(document.querySelector("dialog button.danger")!);
    expect(onReset).toHaveBeenCalledOnce();
  });

  it("does not reset when the question is answered No", async () => {
    const { onReset } = setup();
    await userEvent.click(screen.getByRole("button", { name: "Reset" }));
    await userEvent.click(document.querySelector("dialog button:not(.danger)")!);
    expect(onReset).not.toHaveBeenCalled();
  });

  it("marks the current speed and changes it", async () => {
    const { sim } = setup(controls({ speed: 1 }));
    expect(screen.getByRole("radio", { name: "1×" })).toBeChecked();
    await userEvent.click(screen.getByRole("radio", { name: "2×" }));
    expect(sim.setSpeed).toHaveBeenCalledWith(2);
  });

  it("offers Pressure and the mix on the Playground", () => {
    setup();
    expect(screen.getByRole("slider")).toBeInTheDocument();
    expect(screen.getByRole("combobox", { name: "Request mix" })).toBeInTheDocument();
  });

  it("leaves the restart to the Scenario panel, whose wording is the Scenario's", () => {
    setup(controls(), { onScenario: true });
    expect(screen.queryByRole("button", { name: "Reset" })).not.toBeInTheDocument();
  });

  it("hides Pressure and the mix on a Scenario", () => {
    setup(controls(), { onScenario: true });
    expect(screen.queryByRole("slider")).not.toBeInTheDocument();
    expect(screen.queryByRole("combobox", { name: "Request mix" })).not.toBeInTheDocument();
  });
});
