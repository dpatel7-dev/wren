#!/bin/sh
# Runs Nerdium's tests in Nerdium itself, on Linux, in a folder of its own, so your real one is never touched.
# Without a screen: xvfb-run -a tests/run.sh
#   sh tests/run.sh            everything (needs the internet)
#   sh tests/run.sh brain      one of them: brain, live or safe
cd "$(dirname "$0")/.." || exit 1
bad=0; site=
trap '[ -z "$site" ] || kill "$site" 2>/dev/null' EXIT
for t in ${1:-brain live safe}; do
  home=$(mktemp -d); echo "$t:"
  if [ "$t" = safe ]; then python3 tests/site.py & site=$!; fi
  NERDIUM_HOME="$home" NERDIUM_RUN="tests/$t.js" timeout 110 python3 linux/nerdium || { bad=1; echo "  $t did not pass"; }
  case "$home" in /tmp/*) rm -r -- "$home" ;; esac
done
exit $bad
