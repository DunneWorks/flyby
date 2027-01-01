/* Builds the next system off the main thread, so the search for a fair one
 * never holds up a tap. The game falls back to building it itself if this
 * worker is missing or late. It also prepares the picture at the end of a day
 * (flown.js) and its short form for the Logbook; without the worker the day simply ends without that picture. */
importScripts('core.js' + self.location.search, 'flown.js' + self.location.search);      // the address says which version, so the browser never mixes two
var made = {};
onmessage = function (e) {
  var d = e.data, level = null, flown = null;
  if (d.flown) {
    try { flown = FlybyFlown.make(FlybyCore, d.flown, made); } catch (err) { /* no picture, no harm */ }
    var keep = null;
    try { if (flown) keep = FlybyFlown.pack(flown, d.flown.tries, flown.sky); } catch (err) { /* nothing for the Logbook this time */ }
    postMessage({ flown: flown, keep: keep, id: d.flown.id, day: d.flown.key });
    return;
  }
  try { level = made[d.seed] = FlybyCore.generate(d.seed, FlybyCore.tierForStage(d.stage, d.day)); } catch (err) { /* the game will try itself */ }
  postMessage({ seed: d.seed, gen: FlybyCore.GEN, level: level });
};
