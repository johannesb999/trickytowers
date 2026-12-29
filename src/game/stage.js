import { CELL, PALETTE, PLATFORM, WORLD } from "../config.js";

/** Sharper than this is not visible, but costs phones a lot of fill rate. */
const MAX_PIXEL_RATIO = 2;

/**
 * Draws the game across the whole window.
 *
 * The physics always use the same units. This decides which part of that world
 * is visible: the lane the pieces fall in is centred, the platform stands on
 * `--floor` (CSS, room for the touch buttons), and whatever the window has
 * left over becomes empty space around it. So there is no visible playfield
 * format, on any screen.
 */
export class Stage {
  #canvas;
  #context;
  #container;
  #bar;
  #barHeight = 0;
  #images = new Map();
  #pixelRatio = 1;
  /** CSS pixels per world unit. */
  #scale = 1;
  #view = { left: 0, top: 0, right: WORLD.width, bottom: WORLD.minHeight };

  /**
   * @param {HTMLElement} container element that fills the window
   * @param {HTMLElement} bar logo and scores along the upper edge
   * @param {(view: Stage["view"]) => void} onViewChange
   */
  constructor(container, bar, onViewChange) {
    this.#bar = bar;
    this.#container = container;
    this.#canvas = container.querySelector("canvas");
    this.#context = this.#canvas.getContext("2d", { alpha: false });

    const fit = () => {
      this.#fit();
      onViewChange(this.#view);
    };
    new ResizeObserver(fit).observe(container);
    fit();
  }

  /** Visible part of the world, in world units. */
  get view() {
    return this.#view;
  }

  /** Width of the lane the player steers in, in CSS pixels. */
  get laneWidth() {
    return WORLD.width * this.#scale;
  }

  /** World x position of a point in the window. */
  toWorldX(clientX) {
    return this.#view.left + clientX / this.#scale;
  }

  #fit() {
    const width = this.#container.clientWidth;
    const height = this.#container.clientHeight;
    if (width === 0 || height === 0) return;

    this.#barHeight = this.#bar.offsetHeight;
    const floor = parseFloat(getComputedStyle(this.#container).paddingBottom);
    this.#scale = Math.min(
      width / WORLD.width,
      (height - floor) / WORLD.minHeight
    );

    const viewWidth = width / this.#scale;
    const bottom =
      PLATFORM.y + PLATFORM.height / 2 + floor / this.#scale;
    const left = (WORLD.width - viewWidth) / 2;
    this.#view = {
      left,
      right: left + viewWidth,
      top: bottom - height / this.#scale,
      bottom,
    };

    this.#pixelRatio = Math.min(window.devicePixelRatio || 1, MAX_PIXEL_RATIO);
    this.#canvas.width = Math.round(width * this.#pixelRatio);
    this.#canvas.height = Math.round(height * this.#pixelRatio);
    this.#container.style.setProperty("--lane", `${this.laneWidth}px`);
  }

  /**
   * @param {import("./game.js").Game} game
   * @param {import("./decor.js").Decor} decor
   */
  draw(game, decor) {
    const context = this.#context;
    const zoom = this.#scale * this.#pixelRatio;

    context.setTransform(1, 0, 0, 1, 0, 0);
    context.fillStyle = "#000";
    context.fillRect(0, 0, this.#canvas.width, this.#canvas.height);
    context.setTransform(
      zoom, 0, 0, zoom, -this.#view.left * zoom, -this.#view.top * zoom
    );

    this.#drawDecor(decor);

    if (game.recordLineY !== null) this.#drawRecordLine(game);
    if (game.fallingPiece) {
      this.#drawGuide(game.fallingPiece, game.stepProgress);
    }
    for (const body of game.bodies) this.#drawBody(body, game.stepProgress);
  }

  /** The squares fade in below the logo and the record, to keep both readable. */
  #drawDecor({ squares }) {
    const context = this.#context;
    const fadeStart = this.#view.top + this.#barHeight / this.#scale + CELL / 2;
    for (const { x, y, color } of squares) {
      context.globalAlpha = Math.min(Math.max((y - fadeStart) / CELL, 0), 1);
      context.fillStyle = color;
      context.fillRect(x - CELL / 2, y - CELL / 2, CELL, CELL);
    }
    context.globalAlpha = 1;
  }

  /** The height to beat, drawn where the tower has to reach it. */
  #drawRecordLine({ recordLineY, best }) {
    const context = this.#context;
    context.save();
    context.strokeStyle = PALETTE.record;
    context.fillStyle = PALETTE.record;
    context.lineWidth = 1;
    context.setLineDash([6, 6]);
    context.beginPath();
    context.moveTo(WORLD.width / 2 - PLATFORM.width / 2, recordLineY);
    context.lineTo(WORLD.width / 2 + PLATFORM.width / 2, recordLineY);
    context.stroke();
    context.font = "500 11px Inter, sans-serif";
    context.textBaseline = "middle";
    context.fillText(
      `Rekord ${best} m`,
      WORLD.width / 2 + PLATFORM.width / 2 + 8,
      recordLineY
    );
    context.restore();
  }

  /** Shows where the piece would come down, which is hard to judge in mid-air. */
  #drawGuide(piece, progress) {
    const { bounds, position } = piece;
    const pose = poseBetweenSteps(piece, progress);
    const left = bounds.min.x + pose.x - position.x;
    const top = bounds.max.y + pose.y - position.y;
    const height = PLATFORM.y - PLATFORM.height / 2 - top;
    if (height <= 0) return;
    this.#context.fillStyle = PALETTE.guide;
    this.#context.fillRect(
      left, top, bounds.max.x - bounds.min.x, height
    );
  }

  #drawBody(body, progress) {
    const context = this.#context;
    const pose = poseBetweenSteps(body, progress);
    context.save();
    context.translate(pose.x, pose.y);
    context.rotate(pose.angle - body.angle);
    context.translate(-body.position.x, -body.position.y);

    // The first part of a compound body is its hull, not something to draw.
    const parts = body.parts.length > 1 ? body.parts.slice(1) : body.parts;
    for (const part of parts) {
      if (part.render.sprite?.texture) this.#drawSprite(part);
      else this.#drawShape(part);
    }
    context.restore();
  }

  #drawShape({ vertices, render }) {
    const context = this.#context;
    context.beginPath();
    for (const { x, y } of vertices) context.lineTo(x, y);
    context.closePath();
    context.fillStyle = render.fillStyle;
    context.fill();
    if (render.lineWidth) {
      context.lineWidth = render.lineWidth;
      context.strokeStyle = render.strokeStyle;
      context.stroke();
    }
  }

  #drawSprite({ position, angle, render: { sprite } }) {
    const context = this.#context;
    let image = this.#images.get(sprite.texture);
    if (!image) {
      image = new Image();
      image.src = sprite.texture;
      this.#images.set(sprite.texture, image);
    }

    context.save();
    context.translate(position.x, position.y);
    context.rotate(angle);
    if (image.complete && image.naturalWidth > 0) {
      const { width, height } = sprite;
      context.drawImage(image, -width / 2, -height / 2, width, height);
    }
    context.restore();
  }
}

/** Position and angle of a body at the moment this frame shows. */
function poseBetweenSteps({ position, angle, turn = 0, lastPose }, progress) {
  const shown = { x: position.x, y: position.y, angle: angle + turn };
  if (!lastPose) return shown;
  return {
    x: lastPose.x + (shown.x - lastPose.x) * progress,
    y: lastPose.y + (shown.y - lastPose.y) * progress,
    angle: lastPose.angle + (shown.angle - lastPose.angle) * progress,
  };
}
