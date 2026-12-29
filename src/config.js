/**
 * Every tunable value of the game lives here.
 *
 * The physics world runs at a fixed logical resolution (`WORLD`). The renderer
 * scales that world to fit the viewport, so all values below are in logical
 * world pixels and stay constant no matter how large the window is.
 */

export const WORLD = Object.freeze({ width: 392, height: 672 });

export const PHYSICS = Object.freeze({
  gravityY: 0.35,
  // High iteration counts keep a tall stack of compound bodies from jittering.
  positionIterations: 50,
  velocityIterations: 50,
  constraintIterations: 2,
  // The engine is stepped with a fixed delta so the game runs at the same speed
  // on a 60 Hz and on a 144 Hz display.
  stepMs: 1000 / 60,
  maxStepsPerFrame: 5,
});

/** Layout grid of the original design. Also the unit the score is counted in. */
export const GRID_UNIT = 15;

/** Edge length of one cell of a falling piece. */
export const CELL = 24;

export const GROUND = Object.freeze({
  height: 30,
  /** The floor sits below the viewport and only exists to catch lost pieces. */
  offsetBelowWorld: 200,
});

const PLATFORM_HEIGHT = 10;

export const PLATFORM = Object.freeze({
  width: WORLD.width / 2,
  height: PLATFORM_HEIGHT,
  y: WORLD.height - 2 * GRID_UNIT - GROUND.height / 2 + PLATFORM_HEIGHT / 4,
  color: "#848484",
});

export const PALETTE = Object.freeze({
  orange: "#FF6400",
  green: "#7DC300",
  magenta: "#C900A8",
  indigo: "#544BAD",
  blue: "#009BF5",
  guide: "rgb(255 255 255 / 0.08)",
  outline: "black",
  background: "black",
});

export const RULES = Object.freeze({
  /** A piece coming to rest above this line tops the tower out. */
  topOutY: 20,
  /** Grace period between a piece landing and the next one spawning. */
  settleDelayMs: 200,
  /**
   * Without any player activity for this long the round ends by itself. In
   * front of the camera that means the player walked away; with keyboard or
   * touch it may just be a pause to think.
   */
  idleTimeoutMs: { hand: 7000, manual: 20000 },
  /** How long the tower is left to collapse before the field is cleared. */
  collapseMs: 2000,
  /** Fraction of the playfield width a pointer has to move to count as activity. */
  pointerEpsilon: 0.004,
  /** Speed of the "drop" control, in world pixels per second. */
  dropSpeed: 10 * 60,
  /** Fastest a piece follows the player sideways, in world pixels per second. */
  steerSpeed: 16 * 60,
  rotationStep: -Math.PI / 2,
});

/** Decorative pieces that fly through the attract screen. */
export const DECOR = Object.freeze({
  perBurst: 10,
  burstIntervalMs: 300,
  lifetimeMs: 2000,
  size: 24,
  maxSpeed: 5,
});

/** Keyboard, on-screen buttons and touch. */
export const MANUAL = Object.freeze({
  /** Fractions of the playfield width the pointer travels per second. */
  pointerSpeed: 0.9,
  /** Movement up to this distance still counts as a tap. */
  tapSlopPx: 10,
  swipeDownPx: 48,
  /** Above 1 the piece moves further than the finger. */
  dragGain: 1.25,
});

export const UI = Object.freeze({
  /** The playing hints stay up this long after a round starts. */
  hintsHideDelayMs: 4000,
  /** How long the easter egg gesture has to be held. */
  easterEggHoldMs: 500,
});

export const VISION = Object.freeze({
  moduleUrl: "@mediapipe/tasks-vision",
  /**
   * Share of the camera picture on each side that already maps to the edge of
   * the playfield, so the hand never has to leave the picture to get there.
   */
  edgeMargin: 0.15,
  wasmBaseUrl:
    "https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.17/wasm",
  modelUrl:
    "https://storage.googleapis.com/mediapipe-models/gesture_recognizer/gesture_recognizer/float16/1/gesture_recognizer.task",
});
