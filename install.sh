#!/bin/sh
# Installs wren for you, on Linux. No sudo, and nothing outside your own home folder.
#
#   sh install.sh             install, or update
#   sh install.sh --remove    take it off again (your history and saved pages stay)
set -eu
here=$(cd "$(dirname "$0")" && pwd)
: "${HOME:?}"; data=${XDG_DATA_HOME:-$HOME/.local/share}; app=$HOME/.local/lib/wren; bin=$HOME/.local/bin

if [ "${1:-}" = --remove ]; then
  [ -f "$app/wren" ] && [ -d "$app/ui" ] && rm -r -- "${app:?}/ui" && rm -- "$app/wren" "$app/VERSION" "$app/LICENSE" && rmdir -- "$app"
  rm -f -- "$bin/wren" "$data/applications/wren.desktop" "$data/icons/hicolor/scalable/apps/wren.svg"
  echo "wren is gone. Your history and saved pages are still in $data/wren; delete that folder if you don't want them."; exit 0
fi

if ! python3 - 2>/dev/null <<'PY'
import cairo, gi
gi.require_version('Gtk', '3.0'); gi.require_version('WebKit2', '4.1'); gi.require_foreign('cairo')
from gi.repository import Gtk, WebKit2
PY
then
  echo "wren needs GTK 3 and WebKitGTK 4.1. Install them with the line for your system, then run this again:"
  echo "  Debian, Ubuntu, Mint   sudo apt install python3-gi python3-gi-cairo gir1.2-gtk-3.0 gir1.2-webkit2-4.1"
  echo "  Fedora                 sudo dnf install python3-gobject python3-cairo gtk3 webkit2gtk4.1"
  echo "  Arch                   sudo pacman -S --needed python-gobject python-cairo gtk3 webkit2gtk-4.1"
  exit 1
fi

mkdir -p "$app" "$bin" "$data/applications" "$data/icons/hicolor/scalable/apps"
[ -f "$app/ui/wren.css" ] && rm -r -- "${app:?}/ui"
cp -R "$here/ui" "$app/ui"; cp "$here/VERSION" "$here/LICENSE" "$app/"; cp "$here/linux/wren" "$app/wren"; chmod 755 "$app/wren"
ln -sf "$app/wren" "$bin/wren"; cp "$here/linux/wren.svg" "$data/icons/hicolor/scalable/apps/wren.svg"
cat > "$data/applications/wren.desktop" <<END
[Desktop Entry]
Type=Application
Name=wren
GenericName=Web Browser
Comment=A small, calm web browser
Exec="$app/wren" %U
Icon=wren
Terminal=false
Categories=Network;WebBrowser;
MimeType=text/html;application/xhtml+xml;x-scheme-handler/http;x-scheme-handler/https;
StartupWMClass=wren
END
command -v update-desktop-database >/dev/null 2>&1 && update-desktop-database "$data/applications" 2>/dev/null || true
echo "Done. wren $(cat "$app/VERSION") is in your apps menu. To make it your usual browser: wren, Settings, Make it wren."
case ":$PATH:" in *":$bin:"*) echo "Or type: wren" ;; esac
