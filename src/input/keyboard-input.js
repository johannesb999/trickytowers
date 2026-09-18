import { idleControls } from "./controls.js";

/** Fractions of the playfield width the pointer travels per second. */
const POINTER_SPEED = 0.9;

const BINDINGS = {
  left: ["ArrowLeft", "KeyA"],
  right: ["ArrowRight", "KeyD"],
  rotate: ["ArrowUp", "KeyW", "Space"],
  drop: ["ArrowDown", "KeyS"],
};

const ACTION_BY_CODE = new Map(
  Object.entries(BINDINGS).flatMap(([action, codes]) =>
    codes.map((code) => [code, action])
  )
);

/**
 * Keyboard fallback, so the game can be played (and tested) on a machine
 * without a webcam. It produces the same {@link Controls} as the camera.
 */
export class KeyboardInput {
  #held = new Set();
  #controls = idleControls();
  #target;

  /** @param {EventTarget} [target] */
  constructor(target = window) {
    this.#target = target;
    this.#target.addEventListener("keydown", this.#onKeyDown);
    this.#target.addEventListener("keyup", this.#onKeyUp);
    window.addEventListener("blur", this.#onBlur);
  }

  /** @returns {import("./controls.js").Controls} */
  get controls() {
    return this.#controls;
  }

  destroy() {
    this.#target.removeEventListener("keydown", this.#onKeyDown);
    this.#target.removeEventListener("keyup", this.#onKeyUp);
    window.removeEventListener("blur", this.#onBlur);
  }

  /**
   * @param {number} now   timestamp of the current frame, in ms
   * @param {number} delta time since the previous frame, in ms
   */
  update(now, delta) {
    const direction =
      (this.#held.has("right") ? 1 : 0) - (this.#held.has("left") ? 1 : 0);
    const step = (direction * POINTER_SPEED * delta) / 1000;
    const pointerX = Math.min(
      Math.max(this.#controls.pointerX + step, 0),
      1
    );
    const active = this.#held.size > 0;

    this.#controls = {
      present: active,
      pointerX,
      rotate: this.#held.has("rotate"),
      drop: this.#held.has("drop"),
      taunt: false,
      activeAt: active ? now : this.#controls.activeAt,
    };
  }

  #onKeyDown = (event) => {
    const action = ACTION_BY_CODE.get(event.code);
    if (!action) return;
    event.preventDefault();
    this.#held.add(action);
  };

  #onKeyUp = (event) => {
    const action = ACTION_BY_CODE.get(event.code);
    if (action) this.#held.delete(action);
  };

  /** Losing focus with a key down would leave that key stuck. */
  #onBlur = () => this.#held.clear();
}
