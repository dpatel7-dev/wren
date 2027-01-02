#!/bin/sh
# Installs Nerdium for you, on Linux. No sudo, and nothing outside your own home folder.
#
#   sh install.sh             install, or update
#   sh install.sh --remove    take it off again (your history and saved pages stay)
set -eu
here=$(cd "$(dirname "$0")" && pwd)
: "${HOME:?}"; data=${XDG_DATA_HOME:-$HOME/.local/share}; app=$HOME/.local/lib/nerdium-lite; bin=$HOME/.local/bin

if [ "${1:-}" = --remove ]; then
  [ -f "$app/nerdium" ] && [ -d "$app/ui" ] && rm -r -- "${app:?}/ui" && rm -- "$app/nerdium" "$app/VERSION" "$app/LICENSE" && rmdir -- "$app"
  rm -f -- "$bin/nerdium-lite" "$data/applications/nerdium-lite.desktop" "$data/icons/hicolor/scalable/apps/nerdium.svg"
  echo "Nerdium is gone. Your history and saved pages are still in $data/nerdium; delete that folder if you don't want them."; exit 0
fi

if ! python3 - 2>/dev/null <<'PY'
import cairo, gi
gi.require_version('Gtk', '3.0'); gi.require_version('WebKit2', '4.1'); gi.require_foreign('cairo')
from gi.repository import Gtk, WebKit2
PY
then
  echo "Nerdium needs GTK 3 and WebKitGTK 4.1. Install them with the line for your system, then run this again:"
  echo "  Debian, Ubuntu, Mint   sudo apt install python3-gi python3-gi-cairo gir1.2-gtk-3.0 gir1.2-webkit2-4.1"
  echo "  Fedora                 sudo dnf install python3-gobject python3-cairo gtk3 webkit2gtk4.1"
  echo "  Arch                   sudo pacman -S --needed python-gobject python-cairo gtk3 webkit2gtk-4.1"
  exit 1
fi

# it used to be called wren: take that one's program away. What it kept is brought along the first time Nerdium opens
old=$HOME/.local/lib/wren; if [ -f "$old/wren" ] && [ -d "$old/ui" ]; then rm -r -- "$old/ui"; rm -f -- "$old/wren" "$old/VERSION" "$old/LICENSE" "$bin/wren" "$data/applications/wren.desktop" "$data/icons/hicolor/scalable/apps/wren.svg"; rmdir -- "$old" 2>/dev/null || true; fi

mkdir -p "$app" "$bin" "$data/applications" "$data/icons/hicolor/scalable/apps"
[ -f "$app/ui/nerdium.css" ] && rm -r -- "${app:?}/ui"
cp -R "$here/ui" "$app/ui"; cp "$here/VERSION" "$here/LICENSE" "$app/"; cp "$here/linux/nerdium" "$app/nerdium"; chmod 755 "$app/nerdium"
ln -sf "$app/nerdium" "$bin/nerdium-lite"; cp "$here/linux/nerdium.svg" "$data/icons/hicolor/scalable/apps/nerdium.svg"
cat > "$data/applications/nerdium-lite.desktop" <<END
[Desktop Entry]
Type=Application
Name=Nerdium Lite
GenericName=Web Browser
Comment=A web browser with its tabs in order
Exec="$app/nerdium" %U
Icon=nerdium
Terminal=false
Categories=Network;WebBrowser;
MimeType=text/html;application/xhtml+xml;x-scheme-handler/http;x-scheme-handler/https;
StartupWMClass=nerdium
END
command -v update-desktop-database >/dev/null 2>&1 && update-desktop-database "$data/applications" 2>/dev/null || true
echo "Done. Nerdium $(cat "$app/VERSION") is in your apps menu. To make it your usual browser: Nerdium, Settings, Make it Nerdium."
case ":$PATH:" in *":$bin:"*) echo "Or type: nerdium-lite" ;; esac
