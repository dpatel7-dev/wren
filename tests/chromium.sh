#!/bin/sh
# The same tests, in the Chromium edition. First: cd chromium && npm install && node node_modules/electron/install.js.  Without a screen: xvfb-run -a sh tests/chromium.sh
#   sh tests/chromium.sh live      one of them: brain, live or safe
cd "$(dirname "$0")/.." || exit 1
bad=0; site=; electron=${ELECTRON:-chromium/node_modules/.bin/electron}
trap '[ -z "$site" ] || kill "$site" 2>/dev/null' EXIT
for t in ${1:-brain live safe}; do
  home=$(mktemp -d); echo "$t:"
  if [ "$t" = safe ]; then python3 tests/site.py & site=$!; fi
  NERDIUM_BARE=0 NERDIUM_HOME="$home" NERDIUM_RUN="$PWD/tests/$t.js" timeout 110 "$electron" ${ELECTRON_ARGS:-} chromium || { bad=1; echo "  $t did not pass"; }
  case "$home" in /tmp/*) rm -rf -- "$home" ;; esac
done
exit $bad
