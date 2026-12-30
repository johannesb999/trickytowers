import { Game, GameState, createEngine } from "./game/game.js";
import { Decor } from "./game/decor.js";
import { Stage } from "./game/stage.js";
import { mergeControls } from "./input/controls.js";
import { GestureInput } from "./input/gesture-input.js";
import { ManualInput } from "./input/manual-input.js";
import { loadBest, saveBest } from "./storage.js";
import { Hud } from "./ui/hud.js";

/** Longest frame gap that is still simulated; anything longer (tab in the background) is dropped. */
const MAX_FRAME_DELTA_MS = 100;

const app = document.querySelector("[data-app]");
const stageElement = app.querySelector("[data-stage]");
const titleElement = app.querySelector("[data-menu-content]");

const engine = createEngine();
const game = new Game(engine, { best: loadBest() });
const decor = new Decor({
  still: window.matchMedia("(prefers-reduced-motion: reduce)").matches,
});
const stage = new Stage(stageElement, app.querySelector("[data-bar]"), (view) => {
  game.setView(view);
  decor.reset();
});
const hud = new Hud(app);

const manual = new ManualInput({
  surface: stageElement,
  laneWidth: () => stage.laneWidth,
  buttons: app.querySelectorAll("[data-action]"),
});
const gestures = new GestureInput({
  video: app.querySelector("[data-video]"),
  overlay: app.querySelector("[data-tracker]"),
  onStatusChange: (status) => {
    hud.setCameraStatus(status);
    // Other instructions need other room.
    decor.reset();
  },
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

/** Room the text needs, so no square ever falls behind it. */
function textRange() {
  const { left, right } = titleElement.getBoundingClientRect();
  const margin = 24;
  return {
    left: stage.toWorldX(left - margin),
    right: stage.toWorldX(right + margin),
  };
}

// Opened with "?werte", the page shows how smoothly it runs on this computer.
let diagnostics = null;
if (new URLSearchParams(location.search).has("werte")) {
  import("./ui/diagnostics.js").then(({ Diagnostics }) => {
    diagnostics = new Diagnostics();
  });
}

let previousFrame = performance.now();
// Game time stands still while the tab is in the background, so nobody loses a
// round to the idle timeout by answering a message.
let clock = 0;
let savedBest = game.best;

function frame(now) {
  const startedAt = performance.now();
  const interval = now - previousFrame;
  const delta = Math.min(interval, MAX_FRAME_DELTA_MS);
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

  const screenBefore = app.dataset.screen;
  hud.update(game, controls, clock);
  // The title is wider than the result, so the squares have to make room.
  if (app.dataset.screen !== screenBefore) decor.reset();
  decor.update({
    delta,
    active: game.state === GameState.ATTRACT,
    view: stage.view,
    keepClear: textRange,
  });
  stage.draw(game, decor);

  if (game.best !== savedBest) {
    savedBest = game.best;
    saveBest(savedBest);
  }

  diagnostics?.add({
    interval,
    work: performance.now() - startedAt,
    camera: gestures.stats,
  });

  requestAnimationFrame(frame);
}

requestAnimationFrame(frame);
