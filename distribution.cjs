const fs = require("node:fs");
const path = require("node:path");
function config(env = process.env) {
  const publisherName = env.RELAY_PUBLISHER?.trim();
  const certificateSha1 = env.RELAY_CERT_SHA1?.replace(/\s/g, "");
  if (!publisherName || !env.RELAY_UPDATE_URL)
    throw Error(
      "Set RELAY_PUBLISHER and RELAY_UPDATE_URL before building a signed installer.",
    );
  const url = new URL(env.RELAY_UPDATE_URL);
  if (
    url.protocol !== "https:" ||
    url.username ||
    url.password ||
    url.search ||
    url.hash
  )
    throw Error(
      "Use a public HTTPS update directory without credentials or query parameters.",
    );
  if (certificateSha1 && !/^[a-f0-9]{40}$/i.test(certificateSha1))
    throw Error("Invalid signing certificate thumbprint.");
  if (!certificateSha1 && !env.WIN_CSC_LINK && !env.CSC_LINK)
    throw Error("Set RELAY_CERT_SHA1 or WIN_CSC_LINK.");
  if (!url.pathname.endsWith("/")) url.pathname += "/";
  const pkg = require("./package.json");
  return {
    ...pkg.build,
    forceCodeSigning: true,
    directories: { output: "release/signed/" + pkg.version },
    publish: [{ provider: "generic", url: url.href }],
    win: {
      ...pkg.build.win,
      signAndEditExecutable: true,
      signExecutable: true,
      verifyUpdateCodeSignature: true,
      signtoolOptions: {
        publisherName,
        ...(certificateSha1 ? { certificateSha1 } : {}),
        signingHashAlgorithms: ["sha256"],
      },
    },
  };
}
async function run() {
  require("./build-guard.cjs").check();
  const options = config();
  const { build, Platform } = require("electron-builder");
  const output = path.resolve(options.directories.output);
  await build({
    targets: Platform.WINDOWS.createTarget(
      ["nsis"],
      require("electron-builder").Arch.x64,
    ),
    config: options,
    publish: "never",
  });
  const manifest = fs.readFileSync(
    path.join(output, "win-unpacked", "resources", "app-update.yml"),
    "utf8",
  );
  if (!/^publisherName:/m.test(manifest))
    throw Error("Missing publisher in update manifest");
  for (const file of [
    "win-unpacked/Requests.exe",
    "Requests Setup " + require("./package.json").version + ".exe",
  ]) {
    const target = path.resolve(output, file);
    require("node:child_process").execFileSync(
      "powershell.exe",
      [
        "-NoProfile",
        "-NonInteractive",
        "-Command",
        "$s=Get-AuthenticodeSignature -LiteralPath $env:RELAY_VERIFY_FILE; if($s.Status -ne 'Valid' -or !$s.TimeStamperCertificate -or $s.SignerCertificate.GetNameInfo('SimpleName',$false) -ne $env:RELAY_PUBLISHER){throw 'Signature, timestamp or publisher mismatch'};Get-FileHash -LiteralPath $env:RELAY_VERIFY_FILE",
      ],
      { env: { ...process.env, RELAY_VERIFY_FILE: target }, stdio: "inherit" },
    );
  }
}
module.exports = { config };
if (require.main === module)
  run().catch((e) => {
    console.error(e.message);
    process.exitCode = 1;
  });
