/* Builds the next system off the main thread, so the search for a fair one
 * never holds up a tap. The game falls back to building it itself if this
 * worker is missing or late. It also prepares the picture at the end of a day
 * (flown.js); without the worker the day simply ends without that picture. */
importScripts('core.js', 'flown.js');
var made = {};
onmessage = function (e) {
  var d = e.data, level = null, flown = null;
  if (d.flown) {
    try { flown = FlybyFlown.make(FlybyCore, d.flown, made); } catch (err) { /* no picture, no harm */ }
    postMessage({ flown: flown, id: d.flown.id });
    return;
  }
  try { level = made[d.seed] = FlybyCore.generate(d.seed, FlybyCore.tierForStage(d.stage, d.day)); } catch (err) { /* the game will try itself */ }
  postMessage({ seed: d.seed, gen: FlybyCore.GEN, level: level });
};
