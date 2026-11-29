import { PlaygroundRunner } from "./runner";
import type { FromWorker, ToWorker } from "./protocol";

const scope = self as unknown as {
  postMessage(message: FromWorker): void;
  onmessage: ((event: MessageEvent<ToWorker>) => void) | null;
};

/** Frames go to the UI about 10 times per wall-clock second. */
const FRAME_INTERVAL_MS = 100;

let runner: PlaygroundRunner | null = null;
let restarted = false;
let dirty = false;
let last = performance.now();
let lastPost = 0;

function post() {
  if (runner === null) return;
  const now = performance.now();
  lastPost = now;
  const frame = runner.tick(now - last);
  last = now;
  scope.postMessage({ type: "frame", frame, restarted });
  restarted = false;
  dirty = false;
}

scope.onmessage = ({ data }) => {
  if (data.type === "init") {
    runner = new PlaygroundRunner(data.design, { requestClasses: data.requestClasses });
    runner.setScenario(data.scenario);
    restarted = true;
    last = performance.now();
    return post();
  }
  if (runner === null) return;
  switch (data.type) {
    case "design":
      if (runner.updateDesign(data.design) === "restart") restarted = true;
      break;
    case "request-classes":
      runner.setRequestClasses(data.requestClasses);
      restarted = true;
      break;
    case "scenario":
      runner.setScenario(data.scenario);
      restarted = true;
      break;
    case "play":
      last = performance.now();
      if (runner.play() === "restarted") restarted = true;
      break;
    case "pause":
      post(); // account for the time played so far, and keep its trace
      runner.pause();
      break;
    case "step":
      scope.postMessage({ type: "frame", frame: runner.step(), restarted });
      restarted = false;
      dirty = false;
      return;
    case "pause-on-events":
      runner.pauseOnEvents = data.value;
      break;
    case "reset":
      runner.reset();
      restarted = true;
      break;
    case "speed":
      runner.setSpeed(data.value);
      break;
    case "pressure":
      runner.setPressure(data.value);
      break;
  }
  // Slider drags send many messages; frames still leave at most every FRAME_INTERVAL_MS.
  dirty = true;
  if (performance.now() - lastPost >= FRAME_INTERVAL_MS) post();
};

setInterval(() => {
  if (runner?.playing || dirty) post();
}, FRAME_INTERVAL_MS);
