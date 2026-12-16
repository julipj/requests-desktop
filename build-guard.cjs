const fs = require("node:fs");
const path = require("node:path");
function verifyPaths(roots) {
  for (const root of roots.filter(Boolean)) {
    const dir = path.resolve(root);
    if (
      /[{}]/.test(dir) ||
      (fs.existsSync(dir) && /[{}]/.test(fs.realpathSync(dir)))
    )
      throw Error("Build in a path without braces. See GHSA-c6wh-w8c3-cv3g.");
  }
}
function check() {
  verifyPaths([
    process.cwd(),
    __dirname,
    require("node:os").tmpdir(),
    process.env.ELECTRON_BUILDER_CACHE,
    process.env.npm_config_cache,
    process.env.LOCALAPPDATA,
  ]);
}
module.exports = { verifyPaths, check };
if (require.main === module) check();
