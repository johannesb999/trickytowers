/** Longest pause between two positions that is still bridged, in ms. */
const MAX_INTERVAL_MS = 120;
const MIN_INTERVAL_MS = 16;

/**
 * Turns the positions of a camera into an even movement.
 *
 * In dim light a webcam delivers 10 to 15 pictures per second. Following each
 * one directly makes a piece rush, wait and rush again. This spreads every
 * move over the time until the next picture is expected.
 */
export class Glide {
  #from;
  #to;
  #movedAt = -Infinity;
  #interval = MIN_INTERVAL_MS;

  /** @param {number} start */
  constructor(start) {
    this.#from = start;
    this.#to = start;
  }

  /** @param {number} position newly seen @param {number} now in ms */
  moveTo(position, now) {
    const gap = Math.min(
      Math.max(now - this.#movedAt, MIN_INTERVAL_MS),
      MAX_INTERVAL_MS
    );
    this.#from = this.at(now);
    this.#to = position;
    this.#movedAt = now;
    this.#interval += (gap - this.#interval) * 0.3;
  }

  /** @param {number} now in ms */
  at(now) {
    const progress = Math.min((now - this.#movedAt) / this.#interval, 1);
    return this.#from + (this.#to - this.#from) * progress;
  }
}
