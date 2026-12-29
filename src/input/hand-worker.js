/*
 * Runs the hand recognition beside the game instead of in between two frames.
 *
 * Has to be a classic worker (not `type: "module"`), because MediaPipe loads
 * its WebAssembly through importScripts(), which modules do not have.
 */
const recognizer = import("./hand-recognizer.js").then((module) =>
  module.createHandRecognizer()
);

recognizer.then(
  () => self.postMessage({ type: "ready" }),
  (error) => self.postMessage({ type: "failed", message: String(error) })
);

self.onmessage = async ({ data: { image, timestamp } }) => {
  const recognize = await recognizer;
  try {
    self.postMessage({ type: "result", result: recognize(image, timestamp) });
  } catch (error) {
    self.postMessage({ type: "failed", message: String(error) });
  } finally {
    image.close();
  }
};
