import { UI } from "../config.js";
import { CameraStatus } from "../input/gesture-input.js";
import { GameState } from "../game/game.js";

const CAMERA_MESSAGES = {
  [CameraStatus.LOADING]: "Die Kamera wird vorbereitet …",
  [CameraStatus.RUNNING]: "Zeig deine Hand, um zu starten",
  [CameraStatus.DENIED]:
    "Kein Kamerazugriff. Für Handgesten erlaube die Kamera im Browser.",
  [CameraStatus.UNSUPPORTED]: "Hier ist keine Kamera verfügbar.",
  [CameraStatus.FAILED]: "Die Handerkennung ließ sich nicht starten.",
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
    // Between two rounds the last result shows first, then the title again.
    const { lastResult } = game;
    const screen =
      lastResult?.score > 0 && now - game.stateSince < UI.resultMs
        ? "result"
        : "title";

    this.#set("state", game.state, (value) => {
      this.#root.dataset.state = value;
    });
    if (game.state === GameState.ATTRACT) {
      this.#set("screen", screen, (value) => {
        this.#root.dataset.screen = value;
      });
    }
    this.#set("score", game.score, (value) => {
      this.#elements.score.textContent = String(value);
    });
    this.#set("best", game.best, (value) => {
      this.#elements["best-value"].textContent = String(value);
      this.#elements.best.hidden = value === 0;
    });
    this.#set("result", lastResult, (result) => {
      if (!result) return;
      this.#elements["result-value"].textContent = String(result.score);
      this.#elements["result-note"].textContent = result.isRecord
        ? "Neuer Rekord"
        : `Dein Rekord: ${game.best} m`;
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
