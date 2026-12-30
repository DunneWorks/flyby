/* Builds the next system off the main thread, so the search for a fair one
 * never holds up a tap. The game falls back to building it itself if this
 * worker is missing or late. */
importScripts('core.js');
onmessage = function (e) {
  var d = e.data, level = null;
  try { level = FlybyCore.generate(d.seed, FlybyCore.tierForStage(d.stage, d.day)); } catch (err) { /* the game will try itself */ }
  postMessage({ seed: d.seed, gen: FlybyCore.GEN, level: level });
};
