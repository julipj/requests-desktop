const fs = require("node:fs"),
  path = require("node:path"),
  { execFileSync } = require("node:child_process");
const { version } = require("../package.json");
process.chdir(path.join(__dirname, ".."));
const git = (...args) => execFileSync("git", args, { encoding: "utf8" });
if (git("status", "--porcelain").trim())
  throw Error("Commit or review pending changes first.");
execFileSync(process.execPath, ["git-check.cjs"], { stdio: "inherit" });
if (!/^[a-z0-9.-]+$/i.test(version)) throw Error("Unexpected version");
const output = path.resolve(
  "release",
  version,
  "Requests-" + version + "-source.zip",
);
fs.mkdirSync(path.dirname(output), { recursive: true });
// Archive a tree, not the commit containing the author identity.
git(
  "archive",
  "--format=zip",
  "--prefix=Requests/",
  "--output=" + output,
  "HEAD^{tree}",
);
console.log("Source snapshot:", output);
