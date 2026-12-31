#!/bin/bash
# Store screenshots, 1080 by 1920, from the test server (start it first: launch entry flyby-test, port 8766).
# Usage: tools/shots.sh <output folder> <en|de>   -> <folder>/<lang>/home.png, level.png, trip.png, facts.png, card.png, rocket.png
# Takes about 20 seconds: the six screens are taken side by side.
O=${1:?output folder}; L=${2:-en}; T=$(mktemp -d); mkdir -p "$O/$L"
# Optional: SHOTS="stand standend" HOLD=34000 for the stand mode (its opening film and three levels take longer).
SHOTS=${SHOTS:-home level trip facts card rocket}; HOLD=${HOLD:-17000}
# holds each page "loading" for 17 s of real time, so the game's animations run before the picture is taken
node -e "require('http').createServer((q,r)=>setTimeout(()=>{r.writeHead(200,{'Content-Type':'image/gif','Cache-Control':'no-store'});r.end(Buffer.from('R0lGODlhAQABAAAAACH5BAEKAAEALAAAAAABAAEAAAICTAEAOw==','base64'))},$HOLD)).listen(8799)" &
SLOW=$!; sleep 1; PIDS=""
for N in $SHOTS; do
  "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome" --headless=new --disable-gpu --hide-scrollbars --user-data-dir="$T/$N" --force-device-scale-factor=2 --window-size=540,960 --screenshot="$O/$L/$N.png" "http://localhost:8766/tools/shots.html?shot=$N&lang=$L" >/dev/null 2>&1 &
  PIDS="$PIDS $!"
done
( sleep 60; kill $PIDS 2>/dev/null ) & GUARD=$!     # never hang: after a minute the browsers are stopped
wait $PIDS 2>/dev/null; kill $GUARD $SLOW 2>/dev/null; rm -rf "$T"; ls -l "$O/$L"
