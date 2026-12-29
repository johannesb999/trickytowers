import { MANUAL } from "../config.js";
import { idleControls } from "./controls.js";

const KEY_BINDINGS = {
  left: ["ArrowLeft", "KeyA"],
  right: ["ArrowRight", "KeyD"],
  rotate: ["ArrowUp", "KeyW", "Space"],
  drop: ["ArrowDown", "KeyS"],
};

const ACTION_BY_CODE = new Map(
  Object.entries(KEY_BINDINGS).flatMap(([action, codes]) =>
    codes.map((code) => [code, action])
  )
);

/**
 * Everything a player can do without the camera: keyboard, on-screen buttons
 * and touch or mouse gestures on the playfield. They share one pointer
 * position, so switching between them never makes the piece jump.
 *
 * Gestures on the playfield: drag sideways to move (relative to where the
 * finger went down, so it never covers the piece), tap to rotate, swipe down
 * to drop.
 */
export class ManualInput {
  /** Input currently held down, as "key:ArrowLeft" / "button:left" -> action. */
  #held = new Map();
  /** Actions since the last frame, so a tap shorter than one frame counts. */
  #pulses = new Set();
  #drag = null;
  #dragOffset = 0;
  #controls = idleControls();
  #laneWidth;

  /**
   * @param {object} options
   * @param {HTMLElement} options.surface element that receives the gestures
   * @param {() => number} options.laneWidth steerable width in CSS pixels
   * @param {Iterable<HTMLButtonElement>} options.buttons with `data-action`
   */
  constructor({ surface, laneWidth, buttons }) {
    this.#laneWidth = laneWidth;

    window.addEventListener("keydown", this.#onKeyDown);
    window.addEventListener("keyup", (event) =>
      this.#held.delete(`key:${event.code}`)
    );
    // Losing focus with something held down would leave it stuck.
    window.addEventListener("blur", this.#releaseAll);
    document.addEventListener("visibilitychange", this.#releaseAll);

    surface.addEventListener("pointerdown", this.#onDragStart);
    surface.addEventListener("pointermove", this.#onDragMove);
    surface.addEventListener("pointerup", this.#onDragEnd);
    surface.addEventListener("pointercancel", () => (this.#drag = null));

    for (const button of buttons) this.#bindButton(button);
  }

  /** @returns {import("./controls.js").Controls} */
  get controls() {
    return this.#controls;
  }

  /** Starts a round without triggering any other action. */
  requestStart() {
    this.#pulses.add("start");
  }

  /** Puts the next piece back in the middle, for the start of a round. */
  center() {
    this.#controls.pointerX = 0.5;
  }

  /**
   * @param {number} now   game time of the current frame, in ms
   * @param {number} delta time since the previous frame, in ms
   */
  update(now, delta) {
    const actions = new Set([...this.#held.values(), ...this.#pulses]);
    if (this.#drag?.dropping) actions.add("drop");

    const direction =
      (actions.has("right") ? 1 : 0) - (actions.has("left") ? 1 : 0);
    const step =
      (direction * MANUAL.pointerSpeed * delta) / 1000 + this.#dragOffset;
    const active = actions.size > 0 || Boolean(this.#drag?.moved);

    this.#controls = {
      ...idleControls(),
      present: active,
      pointerX: Math.min(Math.max(this.#controls.pointerX + step, 0), 1),
      rotate: actions.has("rotate"),
      drop: actions.has("drop"),
      activeAt: active ? now : this.#controls.activeAt,
    };

    this.#pulses.clear();
    this.#dragOffset = 0;
  }

  #onKeyDown = (event) => {
    // Leave browser shortcuts such as Ctrl+A or Alt+Left alone.
    if (event.ctrlKey || event.metaKey || event.altKey) return;
    // Space on a focused button has to press that button.
    if (event.code === "Space" && event.target.closest?.("button")) return;

    const action = ACTION_BY_CODE.get(event.code);
    if (!action) return;
    event.preventDefault();
    if (event.repeat) return;
    this.#held.set(`key:${event.code}`, action);
    this.#pulses.add(action);
  };

  #bindButton(button) {
    const { action } = button.dataset;
    const id = `button:${action}`;
    const release = () => this.#held.delete(id);

    button.addEventListener("pointerdown", (event) => {
      if (event.button !== 0) return;
      // Keeps the button pressed when the thumb slides off it.
      button.setPointerCapture(event.pointerId);
      this.#held.set(id, action);
      this.#pulses.add(action);
    });
    button.addEventListener("lostpointercapture", release);
    button.addEventListener("contextmenu", (event) => event.preventDefault());
    // Clicks without a pointer come from the keyboard or a screen reader.
    button.addEventListener("click", (event) => {
      if (event.detail === 0) this.#pulses.add(action);
    });
  }

  #onDragStart = (event) => {
    if (this.#drag || event.button !== 0) return;
    if (event.target.closest("button")) return;
    event.currentTarget.setPointerCapture(event.pointerId);
    this.#drag = {
      id: event.pointerId,
      startX: event.clientX,
      startY: event.clientY,
      lastX: event.clientX,
      moved: false,
      dropping: false,
    };
  };

  #onDragMove = (event) => {
    const drag = this.#drag;
    if (drag?.id !== event.pointerId) return;

    const dx = event.clientX - drag.startX;
    const dy = event.clientY - drag.startY;

    if (!drag.moved && Math.hypot(dx, dy) < MANUAL.tapSlopPx) return;
    drag.moved = true;

    if (dy > MANUAL.swipeDownPx && dy > Math.abs(dx) * 1.5) {
      drag.dropping = true;
    }
    // A swipe down is never perfectly straight; ignore its sideways part.
    if (!drag.dropping) {
      this.#dragOffset +=
        ((event.clientX - drag.lastX) / this.#laneWidth()) *
        MANUAL.dragGain;
    }
    drag.lastX = event.clientX;
  };

  #onDragEnd = (event) => {
    if (this.#drag?.id !== event.pointerId) return;
    if (!this.#drag.moved) this.#pulses.add("rotate");
    this.#drag = null;
  };

  #releaseAll = () => {
    this.#held.clear();
    this.#pulses.clear();
    this.#drag = null;
  };
}
