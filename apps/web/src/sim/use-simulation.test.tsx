// @vitest-environment happy-dom
import { act, renderHook } from "@testing-library/react";
import type { RequestClassInput } from "@sysbox/schema";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createEditor } from "../model/editor";
import { BUNDLED_SCENARIOS } from "../scenarios";
import type { ToWorker } from "./protocol";
import { DEFAULT_SPEED } from "./speeds";
import { useSimulation } from "./use-simulation";

const { design } = createEditor(BUNDLED_SCENARIOS[0]!.design);
// Stable, like the App's: a new array on each render would be sent to the worker as a change.
const classes: RequestClassInput[] = [];

class FakeWorker {
  static last: FakeWorker;
  sent: ToWorker[] = [];
  onmessage: unknown = null;
  constructor() {
    FakeWorker.last = this;
  }
  postMessage(message: ToWorker) {
    this.sent.push(message);
  }
  terminate() {}
}

const sent = () => FakeWorker.last.sent;
const types = () => sent().map((message) => message.type);

beforeEach(() => vi.stubGlobal("Worker", FakeWorker));
afterEach(() => vi.unstubAllGlobals());

function setup() {
  const hook = renderHook(() => useSimulation(design, classes));
  FakeWorker.last.sent.length = 0; // drop init and the first speed
  return hook;
}

describe("useSimulation", () => {
  it("starts paused at the default speed, pressure 1", () => {
    const { result } = setup();
    expect(result.current).toMatchObject({ playing: false, speed: DEFAULT_SPEED, pressure: 1, pauseOnEvents: false });
  });

  it("play and pause tell the worker and track the state", () => {
    const { result } = setup();
    act(() => result.current.play());
    expect(result.current.playing).toBe(true);
    act(() => result.current.pause());
    expect(result.current.playing).toBe(false);
    expect(types()).toEqual(["play", "pause"]);
  });

  it("restoreDefaults pauses at time 0 and puts speed, pressure and pause-on-events back", () => {
    const { result } = setup();
    act(() => {
      result.current.play();
      result.current.setSpeed(4);
      result.current.setPressure(3);
      result.current.setPauseOnEvents(true);
    });
    expect(result.current).toMatchObject({ playing: true, speed: 4, pressure: 3, pauseOnEvents: true });
    FakeWorker.last.sent.length = 0;

    act(() => result.current.restoreDefaults());

    expect(result.current).toMatchObject({ playing: false, speed: DEFAULT_SPEED, pressure: 1, pauseOnEvents: false });
    expect(sent()).toEqual([
      { type: "pause" },
      { type: "reset" },
      { type: "speed", value: DEFAULT_SPEED },
      { type: "pressure", value: 1 },
      { type: "pause-on-events", value: false },
    ]);
  });

  it("reset only restarts the run and keeps the settings", () => {
    const { result } = setup();
    act(() => result.current.setSpeed(4));
    FakeWorker.last.sent.length = 0;
    act(() => result.current.reset());
    expect(sent()).toEqual([{ type: "reset" }]);
    expect(result.current.speed).toBe(4);
  });
});
