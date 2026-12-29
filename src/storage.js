const BEST_KEY = "trickytowers.best";

/** Storage can be blocked (private mode, embedded page); the game runs without. */
export function loadBest() {
  try {
    const best = Number(localStorage.getItem(BEST_KEY));
    return Number.isFinite(best) && best > 0 ? best : 0;
  } catch {
    return 0;
  }
}

export function saveBest(best) {
  try {
    localStorage.setItem(BEST_KEY, String(best));
  } catch {
    // The record then only lasts until the page is closed.
  }
}
