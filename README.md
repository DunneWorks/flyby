# Moonerang

A daily gravity puzzle. Play it here: https://moonerang.seandunne.ch/

You turn a tin toy rocket, choose how hard the boosters burn and press Launch. After that the rocket has no engine, so the planets do the steering: they pull on it and bend its path. The goal is to fly through every ring. Real spacecraft steer this way.

- **Eight new levels a day**, the same for everyone, each harder than the last. New ones come at midnight, local time.
- **32 tries a day** for all eight. Finish them and your result is the tries you used; run out and the day ends there.
- Two controls: drag to turn the rocket, slide to set how hard the boosters burn.
- From level 4 the day adds stranger things, in a different order every day: **black holes**, **pulsars**, **warp gates**, **dust clouds**, **solar wind** and **gas giants**.
- Every miss stays drawn and makes the dotted line longer. After three misses at one level, a mark on the slider shows a power that works, so nobody is left searching two things at once.
- **Your day in one picture**: at the end the rocket flies all your winning flights again, joined into one line, with your misses faint beside it.
- **My sky**: every day you play lights one of the 88 real constellations in your Logbook, with its stars where they really are and when to look for it outside. First tries turn stars gold, and a tap flies that day again.
- **36 real space facts** to find, in six chapters with photos from NASA, and a trip that leads from the Moon out to where Voyager 1 flies.
- In English and German.

It is an installable web app: open the link on a phone and choose "Add to Home screen". After the first visit it also opens without a connection. There is no account and there are no ads. Progress is saved on the device. Only if you join the ranking are a random name from the game, your tries and a random number for your phone sent; [the privacy page](https://moonerang.seandunne.ch/privacy.html) says exactly what and for how long.

For a shared screen, at a museum stand for example, add `?stand` to the address: a visit is then three levels, every visitor starts fresh, and it ends with a QR code to carry on at home.

Questions, or a ranking entry you want removed: open an issue in this repository.

A note for reading the code: it is older than the game's words. In the code a level is a system, a ring is a beacon and a try is a probe.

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

The app icons and the name are finished pictures (`icons/`, `art/name.webp`), not drawn by a script.

## Credits

Typefaces: Barlow and Barlow Condensed by Jeremy Tribby, under the SIL Open Font License (see `fonts/OFL-Barlow.txt`). The name is a picture, drawn from Molle by Elena Albertoni (SIL Open Font License).


Star places: Hipparcos catalogue, from [d3-celestial](https://github.com/ofrohn/d3-celestial) by Olaf Frohn (BSD license, in `stars.js`).

Photos in the Logbook: NASA and its partners, named beside each photo, and the EHT Collaboration (CC BY 4.0). Using them does not mean that NASA or anyone else named here stands behind this game.
