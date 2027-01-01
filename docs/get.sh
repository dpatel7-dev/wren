#!/bin/sh
# Gets Nerdium's code from GitHub and installs it for you, on Linux. No sudo.
#
#   curl -fsSL https://raw.githubusercontent.com/dpatel7-dev/wren/main/docs/get.sh | sh
#
# It downloads one archive into a temporary folder, runs the install.sh inside it, and clears up after itself.
set -eu
main() {
  temp=$(mktemp -d); trap 'rm -rf -- "$temp"' EXIT
  echo "Getting the code"
  curl -fsSL https://github.com/dpatel7-dev/wren/archive/refs/heads/main.tar.gz | tar -xz -C "$temp"
  sh "$temp/wren-main/install.sh"
}
main # only once all of it has arrived
