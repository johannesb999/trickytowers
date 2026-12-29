import { VISION } from "../config.js";

/**
 * Loads MediaPipe and wraps it into one function, so it can run in the worker
 * as well as on the page.
 *
 * @returns {Promise<(image: TexImageSource, timestamp: number) => HandResult>}
 *
 * @typedef {object} HandResult
 * @property {{ x: number, y: number }[] | null} landmarks
 * @property {string | null} gesture
 */
export async function createHandRecognizer() {
  const { FilesetResolver, GestureRecognizer } = await import(VISION.moduleUrl);
  const vision = await FilesetResolver.forVisionTasks(VISION.wasmBaseUrl);
  const create = (delegate) =>
    GestureRecognizer.createFromOptions(vision, {
      baseOptions: { modelAssetPath: VISION.modelUrl, delegate },
      runningMode: "VIDEO",
      numHands: 1,
    });

  let recognizer;
  try {
    recognizer = await create("GPU");
  } catch {
    // Some phones and older machines have no usable GPU backend.
    recognizer = await create("CPU");
  }

  return (image, timestamp) => {
    const result = recognizer.recognizeForVideo(image, timestamp);
    return {
      landmarks: result.landmarks?.[0]?.map(({ x, y }) => ({ x, y })) ?? null,
      gesture: result.gestures?.[0]?.[0]?.categoryName.toLowerCase() ?? null,
    };
  };
}
