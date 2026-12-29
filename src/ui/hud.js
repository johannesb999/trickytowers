import { UI } from "../config.js";
import { CameraStatus } from "../input/gesture-input.js";
import { GameState } from "../game/game.js";

const CAMERA_MESSAGES = {
  [CameraStatus.LOADING]: "Kamera und Handerkennung werden geladen …",
  [CameraStatus.RUNNING]: "Zeig deine Hand, um zu starten.",
  [CameraStatus.DENIED]:
    "Kein Kamerazugriff. Du kannst ohne Kamera spielen oder sie in den Browser-Einstellungen erlauben.",
  [CameraStatus.UNSUPPORTED]:
    "Hier ist keine Kamera verfügbar. Du kannst ohne sie spielen.",
  [CameraStatus.FAILED]:
    "Die Handerkennung ließ sich nicht starten. Du kannst ohne Kamera spielen.",
};

/**
 * All DOM the game writes to. Kept out of the game itself so the rules never
 * touch the document, and drawn from plain state instead of events.
 */
export class Hud {
  #root;
  #elements;
  #shown = {};
  #tauntSince = null;

  /** @param {HTMLElement} root */
  constructor(root) {
    this.#root = root;
    this.#elements = Object.fromEntries(
      [...root.querySelectorAll("[data-hud]")].map((element) => [
        element.dataset.hud,
        element,
      ])
    );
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
      this.#elements.score.textContent = String(value);
    });
    this.#set("best", game.best, (value) => {
      this.#elements["best-value"].textContent = String(value);
      this.#elements.best.hidden = value === 0;
    });
    this.#set("result", game.lastResult, (result) => {
      this.#elements.result.hidden = !result || result.score === 0;
      if (!result) return;
      this.#elements["result-value"].textContent = String(result.score);
      this.#elements["result-record"].hidden = !result.isRecord;
      this.#elements["start-label"].textContent = "Noch einmal";
    });

    this.#updateEasterEgg(controls.taunt, now);
  }

  /** @param {string} status */
  setCameraStatus(status) {
    this.#root.dataset.camera = status;
    const message = CAMERA_MESSAGES[status] ?? "";
    this.#elements.status.textContent = message;
    this.#elements.status.hidden = message === "";
  }

  #updateEasterEgg(taunt, now) {
    if (!taunt) this.#tauntSince = null;
    else this.#tauntSince ??= now;

    const visible =
      this.#tauntSince !== null && now - this.#tauntSince >= UI.easterEggHoldMs;

    this.#set("easterEgg", visible, (value) => {
      const image = this.#elements["easter-egg"];
      if (value && !image.src) image.src = image.dataset.src;
      image.hidden = !value;
    });
  }

  /** Writes to the DOM only when the value actually changed. */
  #set(key, value, apply) {
    if (this.#shown[key] === value) return;
    this.#shown[key] = value;
    apply(value);
  }
}
