/** Speeds the slider steps through, slowest first. */
export const SPEEDS = [0.05, 0.1, 0.25, 0.5, 1, 2, 5, 10, 25, 50];

export const DEFAULT_SPEED = 0.5;

/** A Scenario's Timeline lasts minutes and its failures arrive late, so it opens fast enough to reach them. */
export const DEFAULT_SCENARIO_SPEED = 5;

export const defaultSpeed = (onScenario: boolean) => (onScenario ? DEFAULT_SCENARIO_SPEED : DEFAULT_SPEED);

/** The speeds the header offers as buttons; the rest of SPEEDS stay in the "more" menu. */
export const SPEED_PRESETS = [0.25, 0.5, 1, 2];

/** On a Scenario the Timeline lasts minutes, so the header offers faster speeds. */
export const SCENARIO_SPEED_PRESETS = [0.5, 1, 5, 10];
