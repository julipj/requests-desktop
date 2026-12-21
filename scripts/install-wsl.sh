#!/usr/bin/env bash
set -euo pipefail
if [[ $EUID -eq 0 ]]; then
  echo 'Run this installer as your regular Linux user, without sudo.' >&2
  exit 1
fi
cd -- "$(dirname -- "$0")"
./requests --check
version=$(cat VERSION)
[[ $version =~ ^[0-9]+\.[0-9]+\.[0-9]+[a-zA-Z0-9.-]*$ ]]
root="$HOME/.local/opt/requests-desktop"
dest="$root/$version"
bin="$HOME/.local/bin/requests-desktop"
if [[ -e $bin || -L $bin ]]; then
  if [[ ! -L $bin || $(readlink "$bin") != "$root/"*/requests ]]; then
    echo "Another program already uses $bin" >&2
    exit 1
  fi
fi
mkdir -p "$root" "$HOME/.local/bin"
if [[ ! -e $dest ]]; then
  stage=$(mktemp -d "$root/.install.XXXXXXXX")
  cp -a -- . "$stage/"
  mv -T -- "$stage" "$dest"
elif ! diff -qr -- . "$dest" >/dev/null; then
  echo "A different copy exists at $dest. Review it before installing." >&2
  exit 1
fi
ln -sfnT "$dest/requests" "$bin"
printf 'Requests installed. Start with %s or add --demo.\n' "$bin"
