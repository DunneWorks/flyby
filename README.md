# Flyby

A daily gravity puzzle for phones. Launch a probe and bend its flight through every beacon in a single flight.

- **Eight systems a day**, the same for everyone, each harder than the last. They reset at midnight, local time.
- **One pool of 32 probes** has to last the whole run. A launch costs one. Clear all eight and your score is the probes you used; run out and the run ends there.
- Two controls: drag the chart to turn the arrow, slide the power bar to set how hard you launch.
- From system 5 the day's seed adds stranger things, in a different order every day: **black holes** (a pull far stronger than they look), **pulsars** (they push), **warp gates** (fly into one and the other throws the probe out the way its arrow points), **dust clouds** (they slow a probe) and **solar winds** (they blow it along their streaks).
- Every miss stays drawn on the chart and makes the dotted forecast longer. After three misses at one system, a gold mark on the power bar shows a power that works, so nobody is left searching two things at once.

It is an installable web app: open the link on a phone and choose "Add to Home screen". It then runs fullscreen and offline. Nothing is sent anywhere; progress is saved on the device only.

## How it works

- `core.js` holds the physics and the system generator. Systems are generated on the device from a seed (the date and the stage number), so they must come out identical everywhere. That file therefore uses only `+ - * /` and `Math.sqrt`, never `sin`, `cos` or `atan2`.
- The generator flies a probe first and puts the beacons where it went, so every system is solvable. It then checks the solution survives a wobbly thumb (a degree or two and a few percent of speed either way) before accepting it. A phenomenon only counts if the solution makes use of it: it has to go through the gates, cross the dust or the wind, and pass close to the pulsar.
- `app.js` draws the chart on a canvas, handles aiming, sound, saving and sharing.
- `sw.js` caches the app for offline use (network first, so a new build reaches players the next time they are online).

No build step and no dependencies. To run it locally, serve this folder with any static server:

```bash
python3 -m http.server 8765
```

## The day's story

Every run carries a short true story of a real place or moment in space, from `stories.js`, one a day in turn. Clearing all eight systems reveals it on the result sheet. The flight log counts the ones read.

## The board

`server/main.js` is a small Deno server for a shared daily and weekly board. A phone sends the launches of a finished run; the server builds the same systems from the date with `core.js`, flies every launch again and stores the score it counted itself. It keeps a nickname, a random id made on the phone and the score: no account, no email.

Run it locally:

```bash
deno run --unstable-kv --allow-net --allow-env --allow-read --allow-write server/main.js
```

The game shows nothing about boards until `BOARD_URL` in `app.js` names a server. To try one from a browser without editing code, set `localStorage['flyby.board']` to its address (for example `http://localhost:8787`) and reload. `FLYBY_ORIGINS` lists the sites allowed to call the server.

Known limit: the server proves a run is real, not that a person flew it. A script could work out winning launches from `core.js` and send those.

## Dev tools

```bash
node tools/test-core.cjs 40 runs.svg
```

audits the next 40 days: builds all eight systems of each day the way a phone would, re-flies every solution to confirm it wins, and measures how wide the winning window is in aim and in power. It exits with an error if any system cannot be built or solved. The optional second argument writes a contact sheet of the first three days. Run it after any change to `core.js`, and bump `GEN` there so saved systems are rebuilt.

```bash
node tools/make-icons.cjs
```

redraws the app icons.

## Credits

Typeface: Jost by Owen Earl, under the SIL Open Font License (see `fonts/OFL.txt`).
