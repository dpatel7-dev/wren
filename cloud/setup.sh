#!/bin/bash
# Turns a fresh Debian 12 machine into Nerdium's home: the website, cloud. and dashboard. Run it again to repair it.
# gcloud.sh runs this for you. It reads two things from the machine's settings: the domain, and the admin key's fingerprint.
set -euo pipefail
REPO=https://github.com/dpatel7-dev/nerdium; APP=/opt/nerdium; DATA=/var/lib/nerdium
meta() { curl -fsS -H 'Metadata-Flavor: Google' "http://metadata.google.internal/computeMetadata/v1/instance/$1" 2>/dev/null || true; }
export DEBIAN_FRONTEND=noninteractive
if ! command -v caddy >/dev/null; then
  apt-get update -qq; apt-get install -y -qq git python3 curl gnupg debian-keyring debian-archive-keyring apt-transport-https unattended-upgrades
  curl -fsSL https://dl.cloudsmith.io/public/caddy/stable/gpg.key | gpg --dearmor --yes -o /usr/share/keyrings/caddy-stable-archive-keyring.gpg
  curl -fsSL https://dl.cloudsmith.io/public/caddy/stable/debian.deb.txt > /etc/apt/sources.list.d/caddy-stable.list
  apt-get update -qq; apt-get install -y -qq caddy
fi
# a small machine: give it somewhere to put things down
[ -f /swapfile ] || { fallocate -l 1G /swapfile && chmod 600 /swapfile && mkswap -q /swapfile && swapon /swapfile && echo '/swapfile none swap sw 0 0' >> /etc/fstab; } || true
id nerdium >/dev/null 2>&1 || useradd --system --home "$DATA" --shell /usr/sbin/nologin nerdium
install -d -o nerdium -g nerdium -m 750 "$DATA"
[ -d "$APP/.git" ] || git clone -q --depth 1 "$REPO" "$APP"
# the first time: who may manage it, and what it's called
if [ ! -f "$DATA/config.json" ]; then
  admin=$(meta attributes/nerdium-admin); domain=$(meta attributes/nerdium-domain); ip=$(meta network-interfaces/0/access-configs/0/external-ip)
  [ -n "$domain" ] || domain="$(echo "${ip:-127.0.0.1}" | tr . -).sslip.io"
  python3 - "$DATA/config.json" "$admin" "$domain" <<'PY'
import json, sys
open(sys.argv[1], 'w').write(json.dumps({'admin': sys.argv[2], 'domain': sys.argv[3], 'open': True}))
PY
  chown nerdium:nerdium "$DATA/config.json"; chmod 600 "$DATA/config.json"
fi
cat > /etc/systemd/system/nerdium.service <<END
[Unit]
Description=Nerdium Cloud
After=network-online.target
[Service]
User=nerdium
Environment=NERDIUM_DATA=$DATA
ExecStart=/usr/bin/python3 $APP/cloud/server.py
Restart=always
NoNewPrivileges=yes
ProtectSystem=strict
ProtectHome=yes
PrivateTmp=yes
ReadWritePaths=$DATA
MemoryMax=400M
[Install]
WantedBy=multi-user.target
END
# looks for a new version every ten minutes, and whenever the dashboard asks
cat > /etc/systemd/system/nerdium-keeper.service <<END
[Unit]
Description=Keep Nerdium up to date
[Service]
Type=oneshot
ExecStart=/bin/bash $APP/cloud/keeper.sh
END
printf '[Timer]\nOnBootSec=2min\nOnUnitActiveSec=10min\n[Install]\nWantedBy=timers.target\n' > /etc/systemd/system/nerdium-keeper.timer
printf '[Path]\nPathChanged=%s/please\n[Install]\nWantedBy=multi-user.target\n' "$DATA" > /etc/systemd/system/nerdium-keeper.path
systemctl daemon-reload; systemctl enable -q --now nerdium.service nerdium-keeper.timer nerdium-keeper.path; systemctl restart nerdium.service
bash "$APP/cloud/keeper.sh" --force
echo "Nerdium is up."
