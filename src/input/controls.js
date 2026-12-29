/**
 * The one shape the game reads its input from, so it never has to know whether
 * a hand in front of a webcam, a keyboard or a touchscreen is driving it.
 *
 * @typedef {object} Controls
 * @property {boolean} present  A player is currently being detected.
 * @property {number}  pointerX Target position across the playfield, 0 = left
 *                              edge, 1 = right edge, already in screen space.
 * @property {boolean} rotate   Turn the falling piece (held, not a pulse — the
 *                              game triggers on the rising edge).
 * @property {boolean} drop     Push the falling piece down.
 * @property {"hand" | "manual"} source Where the input comes from.
 * @property {boolean} taunt    Easter egg gesture.
 * @property {number}  activeAt Timestamp of the last real activity from this
 *                              source, used to pick between sources.
 */

/** @returns {Controls} */
export function idleControls() {
  return {
    present: false,
    pointerX: 0.5,
    rotate: false,
    drop: false,
    taunt: false,
    source: "manual",
    activeAt: 0,
  };
}

/**
 * Merges the available input sources. Buttons are combined, while the position
 * comes from whichever source was used last — so picking up the keyboard takes
 * over from the camera and vice versa, without either having to be switched off.
 *
 * @param {...Controls} sources
 * @returns {Controls}
 */
export function mergeControls(...sources) {
  const merged = idleControls();
  let primary = sources[0] ?? merged;

  for (const source of sources) {
    merged.present ||= source.present;
    merged.rotate ||= source.rotate;
    merged.drop ||= source.drop;
    merged.taunt ||= source.taunt;
    merged.activeAt = Math.max(merged.activeAt, source.activeAt);
    if (source.activeAt >= primary.activeAt) primary = source;
  }

  merged.pointerX = primary.pointerX;
  merged.source = primary.source;
  return merged;
}
