import { UI } from "../config.js";
import { CameraStatus } from "../input/gesture-input.js";
import { GameState } from "../game/game.js";

/** A mouse-like pointer is the best available hint that a keyboard is attached. */
const HAS_KEYBOARD = window.matchMedia(
  "(hover: hover) and (pointer: fine)"
).matches;

const KEYBOARD_FALLBACK =
  "Spiele mit den Pfeiltasten: ← → bewegen, ↑ drehen, ↓ fallen lassen.";

const CAMERA_MESSAGES = {
  [CameraStatus.LOADING]: "Kamera und Handerkennung werden geladen …",
  [CameraStatus.RUNNING]: "",
  [CameraStatus.DENIED]: `Kein Kamerazugriff. ${
    HAS_KEYBOARD
      ? KEYBOARD_FALLBACK
      : "Erlaube die Kamera in den Browser-Einstellungen und lade die Seite neu."
  }`,
  [CameraStatus.UNSUPPORTED]: `Dieser Browser kann keine Kamera nutzen. ${
    HAS_KEYBOARD ? KEYBOARD_FALLBACK : "Probiere es in einem aktuellen Browser."
  }`,
  [CameraStatus.FAILED]: `Die Handerkennung konnte nicht geladen werden. ${
    HAS_KEYBOARD
      ? KEYBOARD_FALLBACK
      : "Lade die Seite neu, um es noch einmal zu versuchen."
  }`,
};

/**
 * All DOM the game writes to. Kept out of the game itself so the rules never
 * touch the document, and drawn from plain state instead of events.
 */
export class Hud {
  #root;
  #score;
  #best;
  #bestValue;
  #status;
  #easterEgg;

  #shown = {};
  #tauntSince = null;

  /** @param {HTMLElement} root */
  constructor(root) {
    this.#root = root;
    this.#score = root.querySelector('[data-hud="score"]');
    this.#best = root.querySelector('[data-hud="best"]');
    this.#bestValue = root.querySelector('[data-hud="best-value"]');
    this.#status = root.querySelector('[data-hud="status"]');
    this.#easterEgg = root.querySelector('[data-hud="easter-egg"]');
  }

  /**
   * @param {import("../game/game.js").Game} game
   * @param {import("../input/controls.js").Controls} controls
   * @param {number} now
   */
  update(game, controls, now) {
    // The hints stay up for a moment into the round so the first piece can be
    // placed while still looking at them.
    const hintsVisible =
      game.state !== GameState.PLAYING ||
      now - game.stateSince < UI.hintsHideDelayMs;

    this.#set("state", game.state, (value) => {
      this.#root.dataset.state = value;
    });
    this.#set("hints", hintsVisible, (value) => {
      this.#root.dataset.hints = value ? "visible" : "hidden";
    });
    this.#set("score", game.score, (value) => {
      this.#score.textContent = String(value);
    });
    this.#set("best", game.best, (value) => {
      this.#bestValue.textContent = String(value);
      this.#best.hidden = value === 0;
    });

    this.#updateEasterEgg(controls.taunt, now);
  }

  /** @param {string} status */
  setCameraStatus(status) {
    const message = CAMERA_MESSAGES[status] ?? "";
    this.#status.textContent = message;
    this.#status.hidden = message === "";
  }

  #updateEasterEgg(taunt, now) {
    if (!taunt) this.#tauntSince = null;
    else this.#tauntSince ??= now;

    const visible =
      this.#tauntSince !== null && now - this.#tauntSince >= UI.easterEggHoldMs;

    this.#set("easterEgg", visible, (value) => {
      if (value && !this.#easterEgg.src) {
        this.#easterEgg.src = this.#easterEgg.dataset.src;
      }
      this.#easterEgg.hidden = !value;
    });
  }

  /** Writes to the DOM only when the value actually changed. */
  #set(key, value, apply) {
    if (this.#shown[key] === value) return;
    this.#shown[key] = value;
    apply(value);
  }
}
