import Matter from "matter-js";

import {
  DECOR,
  GRID_UNIT,
  GROUND,
  PHYSICS,
  PLATFORM,
  RULES,
  WORLD,
} from "../config.js";
import { createBlock, createDecorBlock, randomShapeName } from "./blocks.js";

const { Bodies, Body, Composite, Engine, Events } = Matter;

export const GameState = Object.freeze({
  /** Nobody is playing: title, hints and decorative pieces. */
  ATTRACT: "attract",
  PLAYING: "playing",
  /** The round is over and the tower is falling apart. */
  COLLAPSING: "collapsing",
});

/** Scoring from the original: one point per 30 world pixels above the platform. */
const SCORE_UNIT = GRID_UNIT * 2;
const SCORE_OFFSET = 17;

/** Pieces enter at the top edge, half above the visible field. */
const SPAWN_Y = 0;

export function createEngine() {
  const engine = Engine.create({
    positionIterations: PHYSICS.positionIterations,
    velocityIterations: PHYSICS.velocityIterations,
    constraintIterations: PHYSICS.constraintIterations,
  });
  engine.gravity.y = PHYSICS.gravityY;
  return engine;
}

/**
 * Owns the physics world and the rules of a round.
 *
 * Everything is driven from a single `update()` call, so no timers run behind
 * the game's back: delays are deadlines compared against the current frame's
 * timestamp, which makes them cancellable by just changing state.
 */
export class Game {
  #engine;
  #ground;
  #platform = null;
  #blocks = new Set();
  /** @type {Map<Matter.Body, number>} decorative body -> timestamp it expires */
  #decor = new Map();
  #current = null;

  #state = GameState.ATTRACT;
  #stateSince = 0;
  #now = 0;
  #accumulatorMs = 0;

  #score = 0;
  #best = 0;
  /** Result of the round that just ended, null before the first one. */
  #lastResult = null;

  #rotateWasDown = false;
  /** Where the player wants the piece, applied step by step in the physics. */
  #targetX = WORLD.width / 2;
  #dropping = false;
  /** False until "drop" was let go once since the current piece appeared. */
  #dropArmed = false;
  #idleTimeoutMs = RULES.idleTimeoutMs.manual;
  #lastPointerX = 0.5;
  #lastActivityAt = 0;
  #nextDecorBurstAt = 0;

  /**
   * @param {Matter.Engine} engine
   * @param {{ best?: number }} [options] best tower of earlier visits
   */
  constructor(engine, { best = 0 } = {}) {
    this.#engine = engine;
    this.#best = best;

    this.#ground = Bodies.rectangle(
      WORLD.width / 2,
      WORLD.height + GROUND.height / 2 + GROUND.offsetBelowWorld,
      WORLD.width,
      GROUND.height,
      { isStatic: true }
    );
    Composite.add(engine.world, this.#ground);

    Events.on(engine, "collisionStart", (event) =>
      this.#handleCollisions(event.pairs)
    );
  }

  get state() {
    return this.#state;
  }

  get stateSince() {
    return this.#stateSince;
  }

  get score() {
    return this.#score;
  }

  get best() {
    return this.#best;
  }

  /** @returns {{ score: number, isRecord: boolean } | null} */
  get lastResult() {
    return this.#lastResult;
  }

  /** The piece being steered, or null once it has touched down. */
  get fallingPiece() {
    return this.#current && !this.#current.hasSettled ? this.#current : null;
  }

  /**
   * @param {import("../input/controls.js").Controls} controls
   * @param {number} now   timestamp of this frame, in ms
   * @param {number} delta time since the previous frame, in ms
   */
  update(controls, now, delta) {
    this.#now = now;
    if (this.#stateSince === 0) this.#stateSince = now;

    this.#trackActivity(controls, now);

    switch (this.#state) {
      case GameState.ATTRACT:
        if (controls.present) this.#startRound(controls);
        else this.#spawnDecor(now);
        break;

      case GameState.PLAYING:
        this.#steer(controls);
        this.#releaseSettledPiece();
        this.#score = this.#towerHeight();
        if (now - this.#lastActivityAt > this.#idleTimeoutMs) this.#endRound();
        break;

      case GameState.COLLAPSING:
        if (now - this.#stateSince > RULES.collapseMs) this.#enterAttract();
        break;
    }

    this.#expireDecor(now);
    this.#stepPhysics(delta);
  }

  #stepPhysics(delta) {
    this.#accumulatorMs = Math.min(
      this.#accumulatorMs + delta,
      PHYSICS.stepMs * PHYSICS.maxStepsPerFrame
    );

    while (this.#accumulatorMs >= PHYSICS.stepMs) {
      this.#moveFallingPiece();
      Engine.update(this.#engine, PHYSICS.stepMs);
      this.#accumulatorMs -= PHYSICS.stepMs;
    }
  }

  #setState(state) {
    this.#state = state;
    this.#stateSince = this.#now;
  }

  #trackActivity(controls, now) {
    const moved =
      Math.abs(controls.pointerX - this.#lastPointerX) > RULES.pointerEpsilon;

    if (moved || controls.present || controls.rotate || controls.drop) {
      this.#lastPointerX = controls.pointerX;
      this.#lastActivityAt = now;
      this.#idleTimeoutMs = RULES.idleTimeoutMs[controls.source];
    }
  }

  #startRound(controls) {
    this.#clearField();

    this.#platform = Bodies.rectangle(
      WORLD.width / 2,
      PLATFORM.y,
      PLATFORM.width,
      PLATFORM.height,
      { isStatic: true, render: { fillStyle: PLATFORM.color } }
    );
    Composite.add(this.#engine.world, this.#platform);

    this.#score = 0;
    // The input that started the round must not turn the first piece as well.
    this.#rotateWasDown = controls.rotate;
    this.#lastActivityAt = this.#now;
    this.#setState(GameState.PLAYING);
    this.#spawnPiece();
  }

  #endRound() {
    if (this.#state !== GameState.PLAYING) return;

    this.#score = this.#towerHeight();
    this.#lastResult = {
      score: this.#score,
      isRecord: this.#score > this.#best,
    };
    this.#best = Math.max(this.#best, this.#score);
    this.#current = null;

    // Let go of everything that held the tower up: the platform drops away and
    // the stack falls apart while the attract screen comes back.
    if (this.#platform) Body.setStatic(this.#platform, false);
    for (const block of this.#blocks) {
      if (block.isStatic) Body.setStatic(block, false);
    }

    this.#setState(GameState.COLLAPSING);
  }

  #enterAttract() {
    this.#clearField();
    this.#score = 0;
    this.#nextDecorBurstAt = 0;
    this.#setState(GameState.ATTRACT);
  }

  #clearField() {
    for (const block of this.#blocks) {
      Composite.remove(this.#engine.world, block);
    }
    this.#blocks.clear();
    this.#current = null;

    if (this.#platform) {
      Composite.remove(this.#engine.world, this.#platform);
      this.#platform = null;
    }
  }

  #spawnPiece() {
    const block = createBlock(randomShapeName(), {
      x: WORLD.width / 2,
      y: SPAWN_Y,
    });
    Composite.add(this.#engine.world, block);
    this.#blocks.add(block);
    this.#current = block;
    this.#targetX = block.position.x;
    this.#dropping = false;
    this.#dropArmed = false;
  }

  #steer(controls) {
    // Holding "drop" must not send the next piece down as well.
    if (!controls.drop) this.#dropArmed = true;
    this.#dropping = controls.drop && this.#dropArmed;
    this.#targetX = Math.min(Math.max(controls.pointerX, 0), 1) * WORLD.width;

    const block = this.fallingPiece;
    const canRotate = block && block.shape !== "special";
    if (controls.rotate && !this.#rotateWasDown && canRotate) {
      Body.rotate(block, RULES.rotationStep);
    }
    this.#rotateWasDown = controls.rotate;
  }

  /**
   * Moves the piece a little in every physics step instead of once per frame.
   * In one big jump it would skip over the tower without ever touching it.
   * Once it has touched something, only the physics move it.
   */
  #moveFallingPiece() {
    const block = this.fallingPiece;
    if (!block || this.#state !== GameState.PLAYING) return;

    const seconds = PHYSICS.stepMs / 1000;
    const reach = RULES.steerSpeed * seconds;
    const distance = this.#targetX - block.position.x;

    Body.setPosition(block, {
      x: block.position.x + Math.min(Math.max(distance, -reach), reach),
      y: block.position.y + (this.#dropping ? RULES.dropSpeed * seconds : 0),
    });
  }

  /** Hands control to the next piece once the current one has come to rest. */
  #releaseSettledPiece() {
    const block = this.#current;
    if (!block?.settledAt) return;
    if (this.#now - block.settledAt < RULES.settleDelayMs) return;

    this.#current = null;
    this.#spawnPiece();
  }

  #handleCollisions(pairs) {
    for (const pair of pairs) {
      // The decorative pieces are sensors: they still report contacts, but a
      // falling piece passing through one has not landed anywhere.
      if (pair.isSensor) continue;

      const hitGround =
        pair.bodyA === this.#ground || pair.bodyB === this.#ground;

      // Compound bodies collide part by part; `parent` is the piece itself.
      for (const body of [pair.bodyA.parent, pair.bodyB.parent]) {
        if (!this.#blocks.has(body)) continue;
        if (hitGround) this.#despawn(body);
        else this.#settle(body);
      }
    }
  }

  #settle(block) {
    if (block.hasSettled || this.#state !== GameState.PLAYING) return;
    block.hasSettled = true;

    // The HfG bar sticks wherever it first touches down and becomes a ledge.
    if (block.shape === "special") Body.setStatic(block, true);

    if (block.position.y <= RULES.topOutY) {
      this.#endRound();
      return;
    }

    if (block === this.#current) block.settledAt = this.#now;
  }

  #despawn(block) {
    Composite.remove(this.#engine.world, block);
    this.#blocks.delete(block);

    if (block !== this.#current) return;
    this.#current = null;
    if (this.#state === GameState.PLAYING) this.#spawnPiece();
  }

  #towerHeight() {
    let highestY = Infinity;
    for (const block of this.#blocks) {
      if (block.hasSettled) highestY = Math.min(highestY, block.position.y);
    }
    if (highestY === Infinity) return 0;

    const height = WORLD.height - PLATFORM.height - highestY + SCORE_OFFSET;
    return Math.max(0, Math.round(height / SCORE_UNIT));
  }

  #spawnDecor(now) {
    if (now < this.#nextDecorBurstAt) return;
    this.#nextDecorBurstAt = now + DECOR.burstIntervalMs;

    for (let i = 0; i < DECOR.perBurst; i++) {
      const body = createDecorBlock({
        size: DECOR.size,
        maxSpeed: DECOR.maxSpeed,
        fromLeft: i % 2 === 0,
      });
      Composite.add(this.#engine.world, body);
      this.#decor.set(body, now + DECOR.lifetimeMs);
    }
  }

  #expireDecor(now) {
    for (const [body, expiresAt] of this.#decor) {
      if (now < expiresAt) continue;
      Composite.remove(this.#engine.world, body);
      this.#decor.delete(body);
    }
  }
}
