import { BLOCK_COLORS, CELL, DECOR } from "../config.js";

/**
 * The coloured squares from the original poster. They fall left and right of
 * the title, never behind it, and only while nobody is playing.
 */
export class Decor {
  /** @type {{ x: number, y: number, speed: number, color: string }[]} */
  squares = [];
  #filled = false;
  #still;

  /** @param {{ still: boolean }} options `still` for reduced motion */
  constructor({ still }) {
    this.#still = still;
  }

  /**
   * @param {object} frame
   * @param {number} frame.delta  time since the previous frame, in ms
   * @param {boolean} frame.active keep new squares coming
   * @param {{ left: number, right: number, top: number, bottom: number }} frame.view
   * @param {() => { left: number, right: number }} frame.keepClear world x range
   *   of the text, only asked for when a square is placed
   */
  update({ delta, active, view, keepClear }) {
    const seconds = delta / 1000;

    if (!active) {
      // Clear the stage quickly for the round.
      for (const square of this.squares) {
        square.speed += DECOR.exitAcceleration * seconds;
      }
    }

    const moving = !this.#still || !active;
    if (moving) {
      for (const square of this.squares) square.y += square.speed * seconds;
      this.squares = this.squares.filter(
        ({ y }) => y - CELL / 2 < view.bottom
      );
    }

    if (!active) {
      this.#filled = false;
      return;
    }

    const area = (view.right - view.left) * (view.bottom - view.top);
    const wanted = Math.min(
      Math.round(area / DECOR.areaPerSquare),
      DECOR.maxSquares
    );
    if (this.squares.length >= wanted) {
      this.#filled = true;
      return;
    }

    const clear = keepClear();
    while (this.squares.length < wanted) {
      this.squares.push(this.#createSquare(view, clear));
    }
    this.#filled = true;
  }

  /** Places everything anew, for a window that changed its size. */
  reset() {
    this.squares = [];
    this.#filled = false;
  }

  #createSquare(view, clear) {
    const leftRoom = Math.max(clear.left - view.left, CELL);
    const rightRoom = Math.max(view.right - clear.right, CELL);
    const onLeft = Math.random() * (leftRoom + rightRoom) < leftRoom;
    const offset = Math.random() * (onLeft ? leftRoom : rightRoom);

    return {
      x: onLeft ? view.left + offset : view.right - offset,
      // The first ones are spread over the window, later ones enter from above.
      y: this.#filled
        ? view.top - CELL
        : view.top + Math.random() * (view.bottom - view.top),
      speed: DECOR.minSpeed + Math.random() * (DECOR.maxSpeed - DECOR.minSpeed),
      color: BLOCK_COLORS[Math.floor(Math.random() * BLOCK_COLORS.length)],
    };
  }
}
