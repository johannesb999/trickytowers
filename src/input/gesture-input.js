import { VISION } from "../config.js";
import { idleControls } from "./controls.js";
import { Glide } from "./glide.js";
import { createHandRecognizer } from "./hand-recognizer.js";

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
 * Recognising a hand takes longer than a frame may take. It therefore runs in
 * a worker: the game hands over a camera picture, keeps drawing, and picks up
 * the result when it arrives. Only where the worker cannot start does the
 * recognition run on the page itself.
 */
export class GestureInput {
  #video;
  #overlay;
  #overlayCtx;
  /** @type {Worker | null} */
  #worker = null;
  /** Recognition on the page, only used without a worker. */
  #recognize = null;
  /** True while a picture is being worked on; newer ones are skipped. */
  #busy = false;
  #now = 0;
  #stream = null;
  #onStatusChange;

  #status = CameraStatus.IDLE;
  #lastFrameTime = -1;
  #controls = idleControls();
  #glide = new Glide(idleControls().pointerX);
  #results = 0;
  #sentAt = 0;
  #latency = 0;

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

  /** What the camera and the recognition deliver, for src/ui/diagnostics.js. */
  get stats() {
    const video = this.#video;
    return {
      pictures: video.getVideoPlaybackQuality?.().totalVideoFrames ?? 0,
      results: this.#results,
      latency: this.#latency,
      size: `${video.videoWidth} × ${video.videoHeight}`,
    };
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
      if (!this.#worker && !this.#recognize) await this.#loadRecognizer();
    } catch (error) {
      this.#setStatus(CameraStatus.FAILED, error);
      return;
    }

    try {
      this.#stream = await navigator.mediaDevices.getUserMedia({
        // More pixels only cost time, the model scales them down anyway.
        video: {
          facingMode: "user",
          width: { ideal: 640 },
          height: { ideal: 480 },
          frameRate: { ideal: 60 },
        },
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

  async #loadRecognizer() {
    try {
      this.#worker = await startWorker();
      this.#worker.onmessage = ({ data }) => {
        this.#busy = false;
        if (data.type === "failed") {
          this.#setStatus(CameraStatus.FAILED, data.message);
        } else if (this.#status === CameraStatus.RUNNING) {
          this.#handleResult(data.result);
        }
      };
    } catch (error) {
      console.warn("Hand recognition runs without a worker.", error);
      this.#recognize = await createHandRecognizer();
    }
  }

  stop() {
    this.#stream?.getTracks().forEach((track) => track.stop());
    this.#stream = null;
    this.#video.srcObject = null;
    this.#worker?.terminate();
    this.#worker = null;
    this.#recognize = null;
    this.#busy = false;
    this.#controls = idleControls();
    this.#setStatus(CameraStatus.IDLE);
  }

  /** @param {number} now timestamp of the current frame, in ms */
  update(now) {
    this.#now = now;
    this.#controls = {
      ...this.#controls,
      pointerX: this.#glide.at(performance.now()),
    };
    if (this.#status !== CameraStatus.RUNNING || this.#busy) return;

    const video = this.#video;
    if (video.readyState < HTMLMediaElement.HAVE_CURRENT_DATA) return;
    if (video.videoWidth === 0) return;
    // The camera runs slower than the display; re-recognising the same frame
    // would only cost time.
    if (video.currentTime === this.#lastFrameTime) return;
    this.#lastFrameTime = video.currentTime;
    this.#sentAt = performance.now();

    if (this.#worker) {
      this.#sendToWorker(video, now);
      return;
    }
    try {
      this.#handleResult(this.#recognize(video, now));
    } catch (error) {
      this.#setStatus(CameraStatus.FAILED, error);
    }
  }

  async #sendToWorker(video, timestamp) {
    this.#busy = true;
    try {
      const image = await createImageBitmap(video);
      this.#worker?.postMessage({ image, timestamp }, [image]);
    } catch {
      // The picture was not ready; the next one will be.
      this.#busy = false;
    }
  }

  #handleResult(result) {
    this.#results += 1;
    this.#latency = performance.now() - this.#sentAt;
    this.#applyResult(result, this.#now);
    this.#drawPreview(result);
  }

  #applyResult({ landmarks, gesture }, now) {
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

    // The preview is mirrored, so moving the hand right has to move the piece
    // right as well.
    const time = performance.now();
    this.#glide.moveTo(1 - withoutMargin(averageX(landmarks)), time);

    this.#controls = {
      present: true,
      pointerX: this.#glide.at(time),
      rotate: gesture === "closed_fist",
      drop: gesture === "thumb_down",
      taunt: isMiddleFingerRaised(landmarks),
      source: "hand",
      activeAt: now,
    };
  }

  #drawPreview({ landmarks }) {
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
    for (const { x, y } of landmarks ?? []) {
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

/** @returns {Promise<Worker>} once its model is loaded */
function startWorker() {
  return new Promise((resolve, reject) => {
    const worker = new Worker(new URL("./hand-worker.js", import.meta.url));
    const fail = (reason) => {
      worker.terminate();
      reject(reason);
    };
    worker.onerror = (event) => fail(event.message);
    worker.onmessage = ({ data }) => {
      if (data.type === "ready") resolve(worker);
      else fail(data.message);
    };
  });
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
