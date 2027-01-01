#!/bin/bash
# Store screenshots, 1080 by 1920, from the test server (start it first: launch entry flyby-test, port 8766).
# Usage: tools/shots.sh <output folder> <en|de>   -> <folder>/<lang>/home.png, level.png, flown.png, rocket.png, facts.png, trip.png
# Takes about 40 seconds: the six screens are taken side by side, with the real graphics chip, or the planets come out flat.
# The banner: SHOTS=banner SIZE=1024,500 HOLD=14000 MORE="&sky" tools/shots.sh <folder> en, then sips -z 500 1024
# A tablet on its side, 1920 by 1080: SIZE=1280,720 SCALE=1.5 MORE="&wide=1280x720&sky" tools/shots.sh <folder>/wide en
O=${1:?output folder}; L=${2:-en}; T=$(mktemp -d); mkdir -p "$O/$L"
# Optional: SHOTS="stand standend" HOLD=34000 for the stand mode (its opening film and three levels take longer).
SHOTS=${SHOTS:-home level flown rocket facts trip}; HOLD=${HOLD:-32000}; PORT=${PORT:-8799}   # two runs at once need two ports
# holds each page "loading" for HOLD ms of real time, so the game's animations run before the picture is taken
node -e "require('http').createServer((q,r)=>setTimeout(()=>{r.writeHead(200,{'Content-Type':'image/gif','Cache-Control':'no-store'});r.end(Buffer.from('R0lGODlhAQABAAAAACH5BAEKAAEALAAAAAABAAEAAAICTAEAOw==','base64'))},$HOLD)).listen($PORT)" &
SLOW=$!; sleep 1; PIDS=""
for N in $SHOTS; do
  "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome" --headless=new --use-angle=metal --hide-scrollbars --user-data-dir="$T/$N" --force-device-scale-factor=${SCALE:-2} --window-size=${SIZE:-540,960} --screenshot="$O/$L/$N.png" "http://localhost:8766/tools/shots.html?shot=$N&lang=$L&port=$PORT$MORE" >/dev/null 2>&1 &
  PIDS="$PIDS $!"
done
( sleep 60; kill $PIDS 2>/dev/null ) & GUARD=$!     # never hang: after a minute the browsers are stopped
wait $PIDS 2>/dev/null; kill $GUARD $SLOW 2>/dev/null; rm -rf "$T"; ls -l "$O/$L"
