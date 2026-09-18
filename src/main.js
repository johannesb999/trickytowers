import { Game, createEngine } from "./game/game.js";
import { createStage } from "./game/stage.js";
import { mergeControls } from "./input/controls.js";
import { GestureInput } from "./input/gesture-input.js";
import { KeyboardInput } from "./input/keyboard-input.js";
import { Hud } from "./ui/hud.js";

/** Longest frame gap that is still simulated; anything longer (tab in the background) is dropped. */
const MAX_FRAME_DELTA_MS = 100;

const app = document.querySelector("[data-app]");

const engine = createEngine();
const game = new Game(engine);
const stage = createStage({
  engine,
  container: app.querySelector("[data-stage]"),
  frame: app.querySelector("[data-stage-frame]"),
});
const hud = new Hud(app);

const keyboard = new KeyboardInput();
const gestures = new GestureInput({
  video: app.querySelector("[data-camera]"),
  overlay: app.querySelector("[data-tracker]"),
  onStatusChange: (status) => hud.setCameraStatus(status),
});

gestures.start();

let previousFrame = performance.now();

function frame(now) {
  const delta = Math.min(now - previousFrame, MAX_FRAME_DELTA_MS);
  previousFrame = now;

  gestures.update(now);
  keyboard.update(now, delta);
  const controls = mergeControls(gestures.controls, keyboard.controls);

  game.update(controls, now, delta);
  stage.draw(now);
  hud.update(game, controls, now);

  requestAnimationFrame(frame);
}

requestAnimationFrame(frame);
