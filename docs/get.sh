#!/bin/sh
# Nerdium for Linux: bare bones, on its own Chromium. No sudo, and nothing outside your own home folder.
#
#   curl -fsSL https://raw.githubusercontent.com/dpatel7-dev/nerdium/main/docs/get.sh | sh
#
# Then:  nerdium              open it
#        nerdium --full       with Nert, widgets and the moving backgrounds
#        nerdium --update     get the newest one
#        nerdium --remove     take it off (your data stays)
set -eu
main() {
  E=45.8.3; app=$HOME/.local/lib/nerdium; bin=$HOME/.local/bin; share=${XDG_DATA_HOME:-$HOME/.local/share}; say() { printf '  %s\n' "$*"; }
  for c in curl tar unzip sha256sum; do command -v $c >/dev/null || { say "This needs $c. Install it, then try again."; exit 1; }; done
  case $(uname -m) in x86_64) a=x64 ;; aarch64|arm64) a=arm64 ;; *) say "There's no Chromium for this kind of computer ($(uname -m))."; exit 1 ;; esac
  t=$(mktemp -d); trap 'rm -rf -- "$t"' EXIT; say "Nerdium for Linux"
  say "Getting Nerdium"; curl -fsSL https://github.com/dpatel7-dev/nerdium/archive/refs/heads/main.tar.gz | tar -xz -C "$t"; src=$(echo "$t"/*/)
  mkdir -p "$app" "$bin" "$share/applications" "$share/icons/hicolor/scalable/apps"
  if [ "$(cat "$app/engine/version" 2>/dev/null)" != "$E" ]; then
    say "Getting Chromium (about 115 MB, and only when it changes)"; z=electron-v$E-linux-$a.zip; u=https://github.com/electron/electron/releases/download/v$E
    curl -fL --progress-bar -o "$t/$z" "$u/$z"; curl -fsSL -o "$t/sums" "$u/SHASUMS256.txt"; (cd "$t" && grep -F " *$z" sums | sha256sum -c - >/dev/null) || { say "Chromium didn't arrive in one piece. Try again."; exit 1; }
    mkdir "$t/engine"; unzip -q "$t/$z" -d "$t/engine"; printf %s "$E" > "$t/engine/version"; find "$t/engine/locales" -name '*.pak' ! -name 'en-*' -delete; rm -rf -- "$app/engine"; mv "$t/engine" "$app/engine"
  fi
  # the old one, on the system's own engine, had its files here
  [ ! -f "$app/nerdium" ] || [ ! -d "$app/ui" ] || { rm -rf -- "$app/ui"; rm -f -- "$app/nerdium" "$app/VERSION" "$app/LICENSE"; }
  rm -rf -- "$app/app.new"; mkdir "$app/app.new"; cp "$src"/chromium/*.js "$src/chromium/package.json" "$src/VERSION" "$src/LICENSE" "$app/app.new/"; cp -R "$src/ui" "$app/app.new/ui"; cp "$src/docs/get.sh" "$app/get.sh"; rm -rf -- "$app/app"; mv "$app/app.new" "$app/app"
  cat > "$t/run" <<'RUN'
#!/bin/sh
app=$HOME/.local/lib/nerdium; share=${XDG_DATA_HOME:-$HOME/.local/share}
case "${1:-}" in
  --update) curl -fsSL https://raw.githubusercontent.com/dpatel7-dev/nerdium/main/docs/get.sh | exec sh ;;
  --remove) rm -rf -- "$app"; rm -f -- "$HOME/.local/bin/nerdium" "$share/applications/nerdium.desktop" "$share/icons/hicolor/scalable/apps/nerdium.svg"; echo "Nerdium is gone. What it kept is still in $share/nerdium-chromium; delete that folder if you don't want it."; exit ;;
  --version) cat "$app/app/VERSION"; exit ;;
  --help|-h) echo "nerdium [address]   --full  --update  --remove  --version"; exit ;;
esac
# Chromium keeps each page in a sandbox. Some systems, like Ubuntu 24.04, only allow that with one setting changed
if ! unshare -Ur true 2>/dev/null && [ "$(stat -c %u:%a "$app/engine/chrome-sandbox")" != 0:4755 ]; then
  echo "Your system needs one thing before Nerdium can keep web pages in their sandbox. Type this, then open Nerdium again:"; echo; echo "  sudo chown root:root $app/engine/chrome-sandbox && sudo chmod 4755 $app/engine/chrome-sandbox"; exit 1
fi
exec "$app/engine/electron" "$app/app" "$@"
RUN
  install -m 755 "$t/run" "$bin/nerdium"; cp "$src/linux/nerdium.svg" "$share/icons/hicolor/scalable/apps/nerdium.svg"
  printf '[Desktop Entry]\nType=Application\nName=Nerdium\nGenericName=Web Browser\nExec="%s/nerdium" %%U\nIcon=nerdium\nTerminal=false\nCategories=Network;WebBrowser;\nMimeType=text/html;x-scheme-handler/http;x-scheme-handler/https;\n' "$bin" > "$share/applications/nerdium.desktop"
  say "Done. Nerdium $(cat "$app/app/VERSION") is in your apps menu."; case ":$PATH:" in *":$bin:"*) say "Or type: nerdium" ;; *) say "Or type: $bin/nerdium" ;; esac
}
main # only once all of it has arrived
