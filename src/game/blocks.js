import Matter from "matter-js";

import { CELL, PALETTE, PLATFORM, WORLD } from "../config.js";

const { Bodies, Body } = Matter;

/**
 * Friction of the faces a piece rests on. The original left a few parts on
 * Matter's default instead, which makes those parts noticeably more slippery —
 * that is part of how the pieces feel, so it is kept explicit here.
 */
const GRIP = 1;
const SLIPPERY = 0.1;

/** Intrinsic size of assets/hfg2.svg, needed to scale the sprite to its body. */
const LOGO_TEXTURE = { width: 162, height: 24 };

const SPECIAL_WIDTH = PLATFORM.width / 2;

/**
 * Piece definitions in piece-local coordinates.
 *
 * `cell` parts are the visible, outlined cells. `seam` parts are the thin dark
 * lines that make a single solid part read as several stacked cells; they are
 * real physics parts, which is why they carry a friction value too.
 */
const SHAPES = {
  square: {
    color: PALETTE.magenta,
    parts: [
      { x: 0, y: 0, w: CELL, h: CELL },
      { x: CELL, y: 0, w: CELL, h: CELL },
      { x: 0, y: CELL, w: CELL, h: CELL },
      { x: CELL, y: CELL, w: CELL, h: CELL },
    ],
  },
  line: {
    color: PALETTE.blue,
    parts: [
      { x: 0, y: 0, w: CELL, h: CELL * 4 },
      { x: 0, y: -CELL, w: CELL - 1, h: 1, seam: true },
      { x: 0, y: 0, w: CELL - 1, h: 1, seam: true },
      { x: 0, y: CELL, w: CELL - 1, h: 1, seam: true },
    ],
  },
  lBlock: {
    color: PALETTE.orange,
    parts: [
      { x: 0, y: 0, w: CELL, h: CELL * 3 },
      { x: 0, y: -CELL / 2, w: CELL, h: 1, seam: true },
      { x: 0, y: CELL / 2, w: CELL, h: 1, seam: true },
      { x: CELL, y: CELL, w: CELL, h: CELL, friction: SLIPPERY },
    ],
  },
  reverseLBlock: {
    color: PALETTE.green,
    parts: [
      { x: 0, y: 0, w: CELL, h: CELL * 3 },
      { x: 0, y: -CELL / 2, w: CELL, h: 1, seam: true },
      { x: 0, y: CELL / 2, w: CELL, h: 1, seam: true },
      { x: -CELL, y: CELL, w: CELL, h: CELL, friction: SLIPPERY },
    ],
  },
  tBlock: {
    color: PALETTE.indigo,
    parts: [
      { x: 0, y: 0, w: CELL * 3, h: CELL },
      { x: -CELL / 2, y: 0, w: 0.5, h: CELL, seam: true },
      { x: CELL / 2, y: 0, w: 0.5, h: CELL, seam: true },
      { x: 0, y: CELL, w: CELL, h: CELL, friction: SLIPPERY },
    ],
  },
  /** The wide HfG bar. It cannot be rotated and freezes in mid-air on impact. */
  special: {
    parts: [
      {
        x: 0,
        y: 0,
        w: SPECIAL_WIDTH,
        h: CELL,
        sprite: {
          texture: "assets/hfg2.svg",
          xScale: SPECIAL_WIDTH / LOGO_TEXTURE.width,
          yScale: CELL / LOGO_TEXTURE.height,
        },
      },
    ],
  },
};

/** How often each shape turns up, as in the original's draw pile. */
const SPAWN_WEIGHTS = {
  square: 4,
  line: 4,
  lBlock: 4,
  reverseLBlock: 4,
  tBlock: 4,
  special: 7,
};

const WEIGHTED_SHAPE_NAMES = Object.entries(SPAWN_WEIGHTS).flatMap(
  ([name, weight]) => Array.from({ length: weight }, () => name)
);

export function randomShapeName() {
  const index = Math.floor(Math.random() * WEIGHTED_SHAPE_NAMES.length);
  return WEIGHTED_SHAPE_NAMES[index];
}

function partRender(part, color) {
  if (part.sprite) return { sprite: part.sprite };
  if (part.seam) return { fillStyle: PALETTE.outline };
  return { lineWidth: 3, strokeStyle: PALETTE.outline, fillStyle: color };
}

/**
 * Builds a compound body for the given shape, centred on `position`.
 *
 * @param {keyof typeof SHAPES} name
 * @param {{x: number, y: number}} position
 */
export function createBlock(name, position) {
  const shape = SHAPES[name];
  if (!shape) throw new Error(`Unknown block shape: ${name}`);

  const parts = shape.parts.map((part) =>
    Bodies.rectangle(part.x, part.y, part.w, part.h, {
      friction: part.friction ?? GRIP,
      render: partRender(part, shape.color),
    })
  );

  const block = Body.create({
    parts,
    // Pieces must never fall asleep: a sleeping piece stops reporting
    // collisions, which would strand the round.
    sleepThreshold: Infinity,
  });

  Body.setPosition(block, position);

  block.shape = name;
  block.isControllable = true;
  block.hasSettled = false;
  block.settledAt = null;

  return block;
}

/** A decorative, non-colliding piece that drifts across the attract screen. */
export function createDecorBlock({ size, maxSpeed, fromLeft }) {
  const colors = [
    PALETTE.orange,
    PALETTE.green,
    PALETTE.magenta,
    PALETTE.indigo,
    PALETTE.blue,
  ];

  const body = Bodies.rectangle(
    fromLeft ? 0 : WORLD.width,
    Math.random() * WORLD.height + 150,
    size,
    size,
    {
      isSensor: true,
      render: { fillStyle: colors[Math.floor(Math.random() * colors.length)] },
    }
  );

  Body.setVelocity(body, {
    x: Math.random() * maxSpeed * (fromLeft ? 2 : -2),
    y: 0,
  });

  return body;
}
