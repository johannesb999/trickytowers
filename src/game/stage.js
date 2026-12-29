import Matter from "matter-js";

import { PALETTE, PLATFORM, WORLD } from "../config.js";

const { Render } = Matter;

/** Sharper than this is not visible, but costs phones a lot of fill rate. */
const MAX_PIXEL_RATIO = 2;

const WORLD_ASPECT = WORLD.width / WORLD.height;

/**
 * Wraps the Matter renderer and keeps it fitted to the available space.
 *
 * The world itself always stays `WORLD.width` x `WORLD.height` logical pixels
 * wide, so the physics never depends on the window size. Only the resolution of
 * the canvas and its CSS box change: the frame is sized to the largest box with
 * the world's aspect ratio that fits into `container`, and the canvas backing
 * store is scaled by the device pixel ratio on top, which keeps the picture
 * sharp on high-density displays.
 */
export function createStage({ engine, container, frame }) {
  const render = Render.create({
    element: frame,
    engine,
    options: {
      width: WORLD.width,
      height: WORLD.height,
      wireframes: false,
      background: PALETTE.background,
    },
  });

  render.canvas.classList.add("stage__canvas");

  let displayWidth = 0;
  let displayHeight = 0;

  function fit() {
    const available = {
      width: container.clientWidth,
      height: container.clientHeight,
    };
    if (available.width === 0 || available.height === 0) return;

    const fitToWidth = available.width / available.height < WORLD_ASPECT;
    const width = fitToWidth ? available.width : available.height * WORLD_ASPECT;
    const height = fitToWidth ? available.width / WORLD_ASPECT : available.height;

    if (
      Math.abs(width - displayWidth) < 0.5 &&
      Math.abs(height - displayHeight) < 0.5
    ) {
      return;
    }
    displayWidth = width;
    displayHeight = height;

    frame.style.width = `${width}px`;
    frame.style.height = `${height}px`;

    // Matter maps world pixels to canvas pixels through `pixelRatio`, so this
    // is both the fit scale and the device pixel ratio in one number.
    Render.setPixelRatio(
      render,
      (width / WORLD.width) * Math.min(window.devicePixelRatio || 1, MAX_PIXEL_RATIO)
    );
    // setPixelRatio writes the unscaled world size onto the canvas as inline
    // styles; the canvas has to fill the frame instead.
    render.canvas.style.width = "100%";
    render.canvas.style.height = "100%";
  }

  const observer = new ResizeObserver(fit);
  observer.observe(container);
  fit();

  return {
    render,
    /**
     * @param {number} now
     * @param {Matter.Body | null} fallingPiece gets a faint guide to the ground
     */
    draw(now, fallingPiece) {
      Render.world(render, now);
      if (fallingPiece) drawGuide(render, fallingPiece);
    },
    destroy() {
      observer.disconnect();
      Render.stop(render);
      render.canvas.remove();
    },
  };
}

/** Shows where the piece would come down, which is hard to judge in mid-air. */
function drawGuide({ context, options }, { bounds }) {
  const top = Math.max(bounds.max.y, 0);
  const height = PLATFORM.y - PLATFORM.height / 2 - top;
  if (height <= 0) return;

  context.save();
  context.setTransform(options.pixelRatio, 0, 0, options.pixelRatio, 0, 0);
  context.fillStyle = PALETTE.guide;
  context.fillRect(bounds.min.x, top, bounds.max.x - bounds.min.x, height);
  context.restore();
}
