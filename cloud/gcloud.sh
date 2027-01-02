#!/bin/bash
# Puts Nerdium on Google Cloud: the website, cloud. and dashboard., on one small machine. Paste this into Cloud Shell:
#
#   curl -fsSL https://raw.githubusercontent.com/dpatel7-dev/nerdium/main/cloud/gcloud.sh | bash
#
# It says what it will make and asks before making anything. Run it again and it picks up where it left off.
set -euo pipefail
main() {
  P=${NERDIUM_PROJECT:-djp723}; Z=us-central1-a; R=us-central1; N=nerdium; RAW=https://raw.githubusercontent.com/dpatel7-dev/nerdium/main/cloud
  b() { printf '\n\033[1m%s\033[0m\n' "$1"; }
  b "Nerdium on Google Cloud"
  gcloud projects describe "$P" >/dev/null 2>&1 || { echo "I can't see the project $P from this account. Check the account at the top right of this page, then try again."; exit 1; }
  cat <<END
  Project   $P
  Machine   $N, an e2-micro in $R (Google's free size, one per billing account)
  Disk      20 GB, standard (inside the free 30 GB)
  Address   one that stays the same
  Open to   the web only (ports 80 and 443)

  Google's free tier covers the machine and disk if this is your only one. If it isn't, it's roughly 7 to 11 dollars a month.
  Google may charge for the address, about 4 dollars a month. Check Billing after a day or two.
END
  read -rp "  Make it? (y/n) " yes < /dev/tty; [ "$yes" = y ] || { echo "  Nothing was made."; exit 0; }
  G="gcloud --project $P --quiet compute"
  b "1. Switching Compute Engine on"; gcloud --project "$P" --quiet services enable compute.googleapis.com
  b "2. An address"; $G addresses describe $N --region $R >/dev/null 2>&1 || $G addresses create $N --region $R; IP=$($G addresses describe $N --region $R --format='value(address)'); echo "  $IP"
  b "3. Letting the web in"; $G firewall-rules describe $N-web >/dev/null 2>&1 || $G firewall-rules create $N-web --allow tcp:80,tcp:443,udp:443 --target-tags $N-web --description "Nerdium's website and cloud" >/dev/null
  b "4. The machine"
  if $G instances describe $N --zone $Z >/dev/null 2>&1; then echo "  It's there already, so its admin key stays as it was."; KEY=
  else
    KEY=$(head -c 24 /dev/urandom | base64 | tr '+/' '-_'); HASH=$(printf %s "$KEY" | sha256sum | cut -d' ' -f1); T=$(mktemp); curl -fsSL "$RAW/setup.sh" > "$T"
    $G instances create $N --zone $Z --machine-type e2-micro --image-family debian-12 --image-project debian-cloud --boot-disk-size 20GB --boot-disk-type pd-standard --address "$IP" --tags $N-web --no-service-account --no-scopes --shielded-secure-boot --metadata "nerdium-admin=$HASH" --metadata-from-file "startup-script=$T" >/dev/null; rm -f "$T"; echo "  Made."
  fi
  H=$(echo "$IP" | tr . -).sslip.io
  b "5. Waiting for it to set itself up (about three minutes)"
  for _ in $(seq 1 60); do curl -fsS -m 5 "https://cloud.$H/v1/hello" >/dev/null 2>&1 && ok=1 && break; printf .; sleep 6; done; echo
  [ -n "${ok:-}" ] || echo "  It's taking longer than usual. Give it five more minutes, then open the address below."
  b "Done. Keep these:"
  echo "  Website     https://$H"; echo "  Dashboard   https://dashboard.$H"; echo "  Cloud       https://cloud.$H"; echo "  Number      $IP"
  [ -z "$KEY" ] || { echo; echo "  Admin key   $KEY"; echo "  This is shown once. Put it in your password manager, and don't send it to anyone."; }
}
main
