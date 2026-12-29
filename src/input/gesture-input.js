import { VISION } from "../config.js";
import { idleControls } from "./controls.js";

export const CameraStatus = Object.freeze({
  IDLE: "idle",
  LOADING: "loading",
  RUNNING: "running",
  UNSUPPORTED: "unsupported",
  DENIED: "denied",
  FAILED: "failed",
});

/** Landmark indices of the hand model that this game cares about. */
const LANDMARK = Object.freeze({
  indexTip: 8,
  middleBase: 9,
  middleTip: 12,
  ringTip: 16,
  littleTip: 20,
});

/**
 * Turns the webcam into {@link Controls}.
 *
 * MediaPipe's video recognition is synchronous, so it is driven straight from
 * the game loop via `update()` — no second animation loop and no promise chain
 * that could outlive a round.
 */
export class GestureInput {
  #video;
  #overlay;
  #overlayCtx;
  /** The MediaPipe module, only loaded once the camera is actually wanted. */
  #mediapipe = null;
  #recognizer = null;
  #stream = null;
  #onStatusChange;

  #status = CameraStatus.IDLE;
  #lastFrameTime = -1;
  #controls = idleControls();

  /**
   * @param {object} options
   * @param {HTMLVideoElement} options.video   hidden element the stream feeds
   * @param {HTMLCanvasElement} options.overlay canvas for the tracking preview
   * @param {(status: string, error?: unknown) => void} [options.onStatusChange]
   */
  constructor({ video, overlay, onStatusChange = () => {} }) {
    this.#video = video;
    this.#overlay = overlay;
    this.#overlayCtx = overlay.getContext("2d");
    this.#onStatusChange = onStatusChange;
  }

  get status() {
    return this.#status;
  }

  /** @returns {import("./controls.js").Controls} */
  get controls() {
    return this.#controls;
  }

  async start() {
    if (
      this.#status === CameraStatus.LOADING ||
      this.#status === CameraStatus.RUNNING
    ) {
      return;
    }

    if (!navigator.mediaDevices?.getUserMedia) {
      this.#setStatus(CameraStatus.UNSUPPORTED);
      return;
    }

    this.#setStatus(CameraStatus.LOADING);

    try {
      this.#mediapipe ??= await import(VISION.moduleUrl);
      this.#recognizer ??= await this.#createRecognizer();
    } catch (error) {
      this.#setStatus(CameraStatus.FAILED, error);
      return;
    }

    try {
      this.#stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: "user" },
      });
      this.#video.srcObject = this.#stream;
      await this.#video.play();
      // The preview is as wide as the CSS makes it and keeps the camera's shape.
      this.#overlay.style.aspectRatio = `${this.#video.videoWidth} / ${this.#video.videoHeight}`;
      this.#setStatus(CameraStatus.RUNNING);
    } catch (error) {
      const denied =
        error instanceof DOMException &&
        (error.name === "NotAllowedError" || error.name === "SecurityError");
      this.#setStatus(denied ? CameraStatus.DENIED : CameraStatus.FAILED, error);
    }
  }

  async #createRecognizer() {
    const { FilesetResolver, GestureRecognizer } = this.#mediapipe;
    const vision = await FilesetResolver.forVisionTasks(VISION.wasmBaseUrl);
    const create = (delegate) =>
      GestureRecognizer.createFromOptions(vision, {
        baseOptions: { modelAssetPath: VISION.modelUrl, delegate },
        runningMode: "VIDEO",
        numHands: 1,
      });

    try {
      return await create("GPU");
    } catch {
      // Some phones and older machines have no usable GPU backend.
      return create("CPU");
    }
  }

  stop() {
    this.#stream?.getTracks().forEach((track) => track.stop());
    this.#stream = null;
    this.#video.srcObject = null;
    this.#recognizer?.close();
    this.#recognizer = null;
    this.#controls = idleControls();
    this.#setStatus(CameraStatus.IDLE);
  }

  /** @param {number} now timestamp of the current frame, in ms */
  update(now) {
    if (this.#status !== CameraStatus.RUNNING || !this.#recognizer) return;

    const video = this.#video;
    if (video.readyState < HTMLMediaElement.HAVE_CURRENT_DATA) return;
    if (video.videoWidth === 0) return;
    // The camera runs slower than the display; re-recognising the same frame
    // would only cost time.
    if (video.currentTime === this.#lastFrameTime) return;
    this.#lastFrameTime = video.currentTime;

    let result;
    try {
      result = this.#recognizer.recognizeForVideo(video, now);
    } catch (error) {
      this.#setStatus(CameraStatus.FAILED, error);
      return;
    }

    this.#applyResult(result, now);
    this.#drawPreview(result);
  }

  #applyResult(result, now) {
    const landmarks = result.landmarks?.[0];
    const previous = this.#controls;

    if (!landmarks) {
      this.#controls = {
        ...idleControls(),
        // Keep the last known position so the piece does not jump when the
        // hand briefly leaves the frame.
        pointerX: previous.pointerX,
        source: previous.source,
        activeAt: previous.activeAt,
      };
      return;
    }

    const gesture = result.gestures?.[0]?.[0]?.categoryName.toLowerCase();

    this.#controls = {
      present: true,
      // The preview is mirrored, so moving the hand right has to move the
      // piece right as well.
      pointerX: 1 - withoutMargin(averageX(landmarks)),
      rotate: gesture === "closed_fist",
      drop: gesture === "thumb_down",
      taunt: isMiddleFingerRaised(landmarks),
      source: "hand",
      activeAt: now,
    };
  }

  #drawPreview(result) {
    const canvas = this.#overlay;
    const width = Math.round(canvas.clientWidth * (window.devicePixelRatio || 1));
    const height = Math.round(
      canvas.clientHeight * (window.devicePixelRatio || 1)
    );
    if (width === 0 || height === 0) return;

    if (canvas.width !== width || canvas.height !== height) {
      canvas.width = width;
      canvas.height = height;
    }

    const ctx = this.#overlayCtx;
    ctx.clearRect(0, 0, width, height);
    ctx.fillStyle = "#fff";
    for (const { x, y } of result.landmarks?.[0] ?? []) {
      ctx.beginPath();
      // Mirrored, so the dots move with the hand like in a mirror.
      ctx.arc((1 - x) * width, y * height, width * 0.006, 0, 2 * Math.PI);
      ctx.fill();
    }
  }

  #setStatus(status, error) {
    if (this.#status === status) return;
    this.#status = status;
    // A refused permission is the player's choice, not a malfunction.
    if (status === CameraStatus.DENIED) console.warn("Camera access denied.");
    else if (error) console.error(`Gesture input: ${status}`, error);
    this.#onStatusChange(status, error);
  }
}

function averageX(landmarks) {
  const sum = landmarks.reduce((total, point) => total + point.x, 0);
  return sum / landmarks.length;
}

/** Stretches the usable middle of the camera picture to the full 0..1 range. */
function withoutMargin(x) {
  const { edgeMargin } = VISION;
  const stretched = (x - edgeMargin) / (1 - 2 * edgeMargin);
  return Math.min(Math.max(stretched, 0), 1);
}

/**
 * True while the middle finger stands out at least half its own length above
 * every other fingertip — the trigger for the easter egg.
 */
function isMiddleFingerRaised(landmarks) {
  const tip = landmarks[LANDMARK.middleTip].y;
  const base = landmarks[LANDMARK.middleBase].y;
  const margin = (base - tip) / 2;

  return (
    tip < base &&
    tip + margin < landmarks[LANDMARK.indexTip].y &&
    tip + margin < landmarks[LANDMARK.ringTip].y &&
    tip + margin < landmarks[LANDMARK.littleTip].y
  );
}
