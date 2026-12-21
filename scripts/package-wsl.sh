#!/usr/bin/env bash
set -euo pipefail
name=$1
[[ $name =~ ^Requests-[a-zA-Z0-9.-]+-linux-x64$ ]]
base=release/wsl/linux-unpacked
test -f "$base/requests-desktop"
test -f "$base/resources/app.asar"
cp scripts/requests-wsl.sh "$base/requests"
cp scripts/install-wsl.sh "$base/install.sh"
version=${name#Requests-}
printf '%s\n' "${version%-linux-x64}" > "$base/VERSION"
cp docs/WSL.md "$base/WSL.md"
# DrvFS can present every file as executable. Keep only the entry points executable.
python3 - "$base" "$name" <<'PY'
import pathlib, sys, tarfile
base, name = sys.argv[1:]
def normalize(entry):
    if not (entry.isfile() or entry.isdir()):
        raise ValueError(entry.name)
    entry.uid = entry.gid = 0
    entry.uname = entry.gname = ""
    executable = pathlib.PurePosixPath(entry.name).name in {
        "requests", "requests-desktop", "install.sh", "chrome_crashpad_handler", "chrome-sandbox"
    }
    entry.mode = 0o755 if entry.isdir() or executable else 0o644
    return entry
with tarfile.open(f"release/wsl/{name}.tar.gz", "w:gz", compresslevel=3) as archive:
    archive.add(base, arcname=name, filter=normalize)
PY
