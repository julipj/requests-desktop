#!/usr/bin/env bash
set -eu
dir=$(dirname -- "$(readlink -f -- "$0")")
binary="$dir/requests-desktop"
missing=0
need() { printf 'Missing: %s\n' "$1" >&2; missing=1; }
[[ $(uname -m) == x86_64 ]] || need 'Linux x86_64'
[[ -n ${DISPLAY:-} || -n ${WAYLAND_DISPLAY:-} ]] || need 'WSLg graphical session'
[[ -x $binary ]] || need 'executable requests-desktop next to this launcher'
if [[ -x $binary ]]; then
  libs=$(ldd "$binary" 2>&1) || need 'Linux runtime'
  if grep -F 'not found' <<< "$libs"; then need 'desktop libraries listed above'; fi
fi
if ! ldconfig -p | grep -F 'libsecret-1.so.0' >/dev/null; then
  found=false
  IFS=: read -ra paths <<< "${LD_LIBRARY_PATH:-}"
  for path in "${paths[@]}"; do
    if [[ -n $path && -r $path/libsecret-1.so.0 ]]; then found=true; break; fi
  done
  "$found" || need 'libsecret-1-0'
fi
if [[ -z ${DBUS_SESSION_BUS_ADDRESS:-} && ! -S ${XDG_RUNTIME_DIR:-/run/user/$(id -u)}/bus ]]; then
  command -v dbus-run-session >/dev/null || need 'dbus-daemon'
fi
if ! command -v gnome-keyring-daemon >/dev/null &&
   ! dbus-send --session --print-reply --dest=org.freedesktop.DBus /org/freedesktop/DBus org.freedesktop.DBus.NameHasOwner string:org.freedesktop.secrets 2>/dev/null | grep -q 'boolean true'; then
  need 'gnome-keyring or a running Secret Service provider'
fi
command -v xdg-open >/dev/null || echo 'Optional: xdg-utils and a browser for OAuth sign-in links.' >&2
if ((missing)); then echo 'See WSL.md. No changes were made.' >&2; exit 1; fi
if [[ ${1:-} == --check ]]; then
  echo 'Desktop prerequisites found. Keyring unlock is checked when Requests starts.'
  exit 0
fi
if [[ -z ${DBUS_SESSION_BUS_ADDRESS:-} ]]; then
  bus=${XDG_RUNTIME_DIR:-/run/user/$(id -u)}/bus
  if [[ -S $bus ]]; then export DBUS_SESSION_BUS_ADDRESS="unix:path=$bus"
  else exec dbus-run-session -- "$binary" --password-store=gnome-libsecret "$@"; fi
fi
exec "$binary" --password-store=gnome-libsecret "$@"
