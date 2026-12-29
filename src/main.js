import { Game, GameState, createEngine } from "./game/game.js";
import { createStage } from "./game/stage.js";
import { mergeControls } from "./input/controls.js";
import { GestureInput } from "./input/gesture-input.js";
import { ManualInput } from "./input/manual-input.js";
import { loadBest, saveBest } from "./storage.js";
import { Hud } from "./ui/hud.js";

/** Longest frame gap that is still simulated; anything longer (tab in the background) is dropped. */
const MAX_FRAME_DELTA_MS = 100;

const app = document.querySelector("[data-app]");
const stageElement = app.querySelector("[data-stage]");
const frameElement = app.querySelector("[data-stage-frame]");

const engine = createEngine();
const game = new Game(engine, { best: loadBest() });
const stage = createStage({
  engine,
  container: stageElement,
  frame: frameElement,
});
const hud = new Hud(app);

const manual = new ManualInput({
  surface: stageElement,
  field: frameElement,
  buttons: app.querySelectorAll("[data-action]"),
});
const gestures = new GestureInput({
  video: app.querySelector("[data-video]"),
  overlay: app.querySelector("[data-tracker]"),
  onStatusChange: (status) => hud.setCameraStatus(status),
});

app
  .querySelector("[data-start]")
  .addEventListener("click", () => manual.requestStart());
app
  .querySelector("[data-start-camera]")
  .addEventListener("click", () => gestures.start());

// On a phone the camera is a choice: touch works right away, while the hand
// recognition costs several megabytes and a permission prompt. Everywhere else
// (above all in the shop window installation) it starts by itself.
if (!window.matchMedia("(pointer: coarse)").matches) gestures.start();

let previousFrame = performance.now();
// Game time stands still while the tab is in the background, so nobody loses a
// round to the idle timeout by answering a message.
let clock = 0;
let savedBest = game.best;

function frame(now) {
  const delta = Math.min(now - previousFrame, MAX_FRAME_DELTA_MS);
  previousFrame = now;
  clock += delta;

  gestures.update(clock);
  manual.update(clock, delta);
  const controls = mergeControls(gestures.controls, manual.controls);

  const stateBefore = game.state;
  game.update(controls, clock, delta);
  if (stateBefore !== game.state && game.state === GameState.ATTRACT) {
    manual.center();
  }

  stage.draw(clock, game.fallingPiece);
  hud.update(game, controls, clock);

  if (game.best !== savedBest) {
    savedBest = game.best;
    saveBest(savedBest);
  }

  requestAnimationFrame(frame);
}

requestAnimationFrame(frame);
