#!/bin/bash
# Waits for the permission, chimes when it is listening, and records Brave until a long silence.
# usage: record.sh <out.wav> [silence seconds: 15] [longest wait and recording, seconds: 3600]
[ -n "$1" ] || { echo "usage: record.sh <out.wav> [silence] [max]"; exit 2; }
out="$(cd "$(dirname "$1")" && pwd)/$(basename "$1")"
cd "$(dirname "$0")"
# The first try also makes macOS show its permission dialog.
ask=--ask
for i in $(seq 600); do
  : > log.txt
  open -n -W --stdout "$PWD/log.txt" --stderr "$PWD/log.txt" BraveGrab.app --args Brave "$out" "${2:-15}" "${3:-3600}" $ask 2>/dev/null &
  recorder=$!
  ask=
  sleep 3
  if ! grep -q 'NOT ALLOWED' log.txt; then
    grep -q listening log.txt && afplay /System/Library/Sounds/Glass.aiff
    tail -f log.txt & follow=$!
    wait $recorder; sleep 1; kill $follow; exit
  fi
  [ "$i" = 1 ] && echo "waiting: turn on BraveGrab in Privacy & Security > Screen & System Audio Recording"
  wait
done
echo "never allowed"
