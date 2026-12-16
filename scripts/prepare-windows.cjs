// Prepare Windows downloads locally. Publishing is always a separate operation.
const fs = require("node:fs");
const path = require("node:path");
const { execFileSync } = require("node:child_process");
const { createHash } = require("node:crypto");
const { version } = require("../package.json");
if (
  process.platform !== "win32" ||
  !/^\d+\.\d+\.\d+(?:-[a-zA-Z0-9.-]+)?$/.test(version)
)
  throw Error("Expected Windows and a valid release version");
process.chdir(path.join(__dirname, ".."));
const dir = path.resolve("release", version);
const npm = (...args) =>
  execFileSync(process.execPath, [process.env.npm_execpath, ...args], {
    stdio: "inherit",
  });
if (!process.argv.includes("--existing")) {
  npm("test");
  npm("run", "package", "--", "--config.directories.output=release/" + version);
}
npm("run", "inventory");
const base = path.join(dir, "win-unpacked");
const dest = path.join(dir, "downloads");
fs.mkdirSync(dest, { recursive: true });
const sha = (p) =>
  createHash("sha256").update(fs.readFileSync(p)).digest("hex");
const assets = [];
for (const [file, out] of [
  [
    "Requests Setup " + version + ".exe",
    "Requests-" + version + "-windows-x64-setup.exe",
  ],
  ["dependencies.cdx.json", "dependencies.cdx.json"],
  ["packaged-modules.json", "packaged-modules.json"],
]) {
  const src = path.join(dir, file),
    target = path.join(dest, out);
  fs.copyFileSync(src, target);
  if (sha(src) !== sha(target)) throw Error("Copy failed for " + file);
  assets.push(out);
}
const zip = "Requests-" + version + "-windows-x64-no-install.zip";
const allowed = new Set([
  "locales",
  "resources",
  "Requests.exe",
  "LICENSE.electron.txt",
  "LICENSES.chromium.html",
  "chrome_100_percent.pak",
  "chrome_200_percent.pak",
  "d3dcompiler_47.dll",
  "dxcompiler.dll",
  "electron_wer.dll",
  "dxil.dll",
  "ffmpeg.dll",
  "icudtl.dat",
  "libEGL.dll",
  "libGLESv2.dll",
  "resources.pak",
  "snapshot_blob.bin",
  "v8_context_snapshot.bin",
  "vk_swiftshader.dll",
  "vk_swiftshader_icd.json",
  "vulkan-1.dll",
]);
const top = fs.readdirSync(base);
if (top.some((p) => !allowed.has(p)) || !top.includes("Requests.exe"))
  throw Error(
    "Review Windows files, including " +
      top.filter((p) => !allowed.has(p)).join(", "),
  );
for (const p of fs.readdirSync(base, { recursive: true })) {
  const full = path.join(base, p);
  if (
    fs.lstatSync(full).isSymbolicLink() ||
    /\.(?:db|relay|relaybackup|p12|pfx|pem|har|env|sqlite|lnk)$/i.test(p)
  )
    throw Error("Review " + p);
}
execFileSync(
  "tar.exe",
  ["-a", "-cf", path.join(dest, zip), "-C", base, ...top],
  { stdio: "inherit" },
);
assets.push(zip);
const unexpected = fs
  .readdirSync(dest)
  .filter((f) => !assets.includes(f) && f !== "SHA256SUMS.txt");
if (unexpected.length)
  throw Error("Review additional files in downloads: " + unexpected.join(", "));
fs.writeFileSync(
  path.join(dest, "SHA256SUMS.txt"),
  assets.map((f) => sha(path.join(dest, f)) + "  " + f + "\n").join(""),
);
console.log("Prepared local release assets in", dest);
