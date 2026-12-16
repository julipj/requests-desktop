const fs = require("node:fs"),
  path = require("node:path");
const { execFileSync } = require("node:child_process");
const { createHash } = require("node:crypto");
const asar = require("@electron/asar");
const pkg = require("./package.json");
const lock = require("./package-lock.json").packages;
const dir = path.resolve("release", pkg.version);
const archive = path.join(dir, "win-unpacked", "resources", "app.asar");
const allowed = new Map(
  Object.entries(lock).map(([k, v]) => [
    k.split("node_modules/").pop() + "@" + v.version,
    v,
  ]),
);
function checkPackage() {
  const files = asar
    .listPackage(archive)
    .map((x) => x.slice(1).replaceAll("\\", "/"));
  const roots = new Set(
    pkg.build.files.map((f) => f.split("/")[0]).concat("node_modules"),
  );
  const bad = files.filter(
    (f) =>
      !roots.has(f.split("/")[0]) ||
      /\.(pfx|p12|db|env|pem|har|relay|relaybackup|postman_[^.]+\.json)$/i.test(
        f,
      ),
  );
  if (bad.length) throw Error("Review unexpected files: " + bad.join(", "));
  const list = [];
  for (const file of files.filter((x) =>
    /node_modules\/(?:@[^/]+\/)?[^/]+\/package.json$/.test(x),
  )) {
    const { name, version } = JSON.parse(
      asar.extractFile(archive, path.normalize(file)),
    );
    const key = name + "@" + version;
    if (!allowed.has(key)) throw Error("Unexpected package " + key);
    list.push({
      name,
      version,
      location: file,
      license: license(name, allowed.get(key)),
    });
  }
  return list;
}
function license(name, v) {
  return (
    {
      "stack-trace": "MIT",
      "valid-url": "MIT",
      "curl-to-postmanv2": "Apache-2.0",
    }[name] ||
    v.license ||
    "NOASSERTION"
  );
}
function generate() {
  if (!process.env.npm_execpath) throw Error("Use npm run inventory");
  const components = checkPackage();
  const bom = JSON.parse(
    execFileSync(
      process.execPath,
      [
        process.env.npm_execpath,
        "sbom",
        "--sbom-format=cyclonedx",
        "--package-lock-only",
        "--offline",
      ],
      { encoding: "utf8", maxBuffer: 32 * 1024 * 1024 },
    ),
  );
  for (const c of bom.components || []) {
    const name = c.group ? c.group + "/" + c.name : c.name;
    if (["stack-trace", "valid-url", "curl-to-postmanv2"].includes(name))
      c.licenses = [{ license: { id: license(name, {}) } }];
  }
  const write = (file, data) =>
    fs.writeFileSync(
      path.join(dir, file),
      JSON.stringify(data, null, 2) + "\n",
    );
  write("dependencies.cdx.json", bom);
  write("packaged-modules.json", {
    version: pkg.version,
    electron: pkg.devDependencies.electron,
    scope:
      "Package manifests in app.asar. Frontend bundles and build tools are covered by the separate npm dependency inventory.",
    components,
  });
  const setup = "Requests Setup " + pkg.version + ".exe";
  const sha = (f) =>
    createHash("sha256")
      .update(fs.readFileSync(path.join(dir, f)))
      .digest("hex");
  fs.writeFileSync(
    path.join(dir, "SHA256SUMS.txt"),
    [
      setup,
      "win-unpacked/Requests.exe",
      "win-unpacked/resources/app.asar",
      "dependencies.cdx.json",
      "packaged-modules.json",
    ]
      .map((f) => sha(f) + "  " + f)
      .join("\n") + "\n",
  );
  console.log(
    bom.components.length,
    "npm components,",
    components.length,
    "packaged manifests checked",
  );
}
if (require.main === module) generate();
module.exports = { checkPackage };
