#!/bin/bash
# Brings in the newest version from GitHub, and keeps Caddy's list of names right. setup.sh runs this every ten minutes.
set -euo pipefail
APP=/opt/nerdium; DATA=/var/lib/nerdium; cd "$APP"; was=$(git rev-parse HEAD)
git fetch -q --depth 1 origin main && git reset -q --hard origin/main; touch "$DATA/updated"
if [ "$(git rev-parse HEAD)" != "$was" ] || [ "${1:-}" = --force ]; then systemctl restart nerdium.service; fi
domain=$(python3 -c "import json;print(json.load(open('$DATA/config.json')).get('domain',''))")
echo "$domain" | grep -Eqx '([a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,24}' || { echo "That domain isn't right: $domain"; exit 1; }
ip=$(curl -fsS -H 'Metadata-Flavor: Google' http://metadata.google.internal/computeMetadata/v1/instance/network-interfaces/0/access-configs/0/external-ip 2>/dev/null || true); first="${ip//./-}.sslip.io"
python3 cloud/caddy.py "$domain" "$first" > /tmp/Caddyfile.new
if ! cmp -s /tmp/Caddyfile.new /etc/caddy/Caddyfile; then caddy validate --adapter caddyfile --config /tmp/Caddyfile.new >/dev/null 2>&1 && install -m 644 /tmp/Caddyfile.new /etc/caddy/Caddyfile && systemctl reload-or-restart caddy; fi
rm -f /tmp/Caddyfile.new
