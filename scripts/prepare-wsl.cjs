const { execFileSync } = require("node:child_process");
const { version } = require("../package.json");
const { createHash } = require("node:crypto");
const fs = require("node:fs");
const name = "Requests-" + version + "-linux-x64";
const args = ["bash", "scripts/package-wsl.sh", name];
if (process.platform === "win32") {
  execFileSync(
    "wsl.exe",
    ["-d", process.env.WSL_BUILD_DISTRO || "Ubuntu", "--", ...args],
    { stdio: "inherit" },
  );
} else {
  execFileSync(args[0], args.slice(1), { stdio: "inherit" });
}
const file = name + ".tar.gz";
const target = "release/wsl/" + file;
const hash = createHash("sha256").update(fs.readFileSync(target)).digest("hex");
fs.writeFileSync(target + ".sha256", hash + "  " + file + "\n");
console.log("Prepared", target);
