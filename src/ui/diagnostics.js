/**
 * Shows what the game costs on this very computer, opened with `?werte`.
 *
 * How smooth it runs depends on the monitor, the graphics chip the browser
 * picked and the light in front of the camera. None of that can be measured
 * from outside.
 */
export class Diagnostics {
  #element = document.createElement("pre");
  #frames = [];
  #work = [];
  #since = performance.now();
  #cameraBefore = 0;
  #handBefore = 0;
  #graphics = graphicsChip();

  constructor() {
    this.#element.className = "diagnostics";
    document.body.append(this.#element);
  }

  /**
   * @param {object} frame
   * @param {number} frame.interval time since the previous frame, in ms
   * @param {number} frame.work     time the game needed for this one, in ms
   * @param {{ pictures: number, results: number, latency: number, size: string }} frame.camera
   */
  add({ interval, work, camera }) {
    this.#frames.push(interval);
    this.#work.push(work);
    const now = performance.now();
    const seconds = (now - this.#since) / 1000;
    if (seconds < 2) return;

    const perSecond = (count) => (count / seconds).toFixed(0);
    const canvas = document.querySelector(".stage__canvas");
    this.#element.textContent = [
      `Bilder pro Sekunde    ${perSecond(this.#frames.length)}`,
      `Längste Pause         ${Math.max(...this.#frames).toFixed(0)} ms`,
      `Rechenzeit pro Bild   ${Math.max(...this.#work).toFixed(1)} ms höchstens`,
      `Kamera                ${perSecond(camera.pictures - this.#cameraBefore)} pro Sekunde, ${camera.size}`,
      `Handerkennung         ${perSecond(camera.results - this.#handBefore)} pro Sekunde, ${camera.latency.toFixed(0)} ms`,
      `Zeichenfläche         ${canvas.width} × ${canvas.height}`,
      `Grafik                ${this.#graphics}`,
    ].join("\n");

    this.#frames = [];
    this.#work = [];
    this.#since = now;
    this.#cameraBefore = camera.pictures;
    this.#handBefore = camera.results;
  }
}

function graphicsChip() {
  const gl = document.createElement("canvas").getContext("webgl");
  if (!gl) return "keine Beschleunigung";
  const info = gl.getExtension("WEBGL_debug_renderer_info");
  const name = gl.getParameter(info ? info.UNMASKED_RENDERER_WEBGL : gl.RENDERER);
  gl.getExtension("WEBGL_lose_context")?.loseContext();
  return name;
}
