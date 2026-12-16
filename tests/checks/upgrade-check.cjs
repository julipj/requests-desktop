const { _electron } = require("playwright-core"),
  fs = require("node:fs"),
  path = require("node:path"),
  assert = require("node:assert/strict");
async function run() {
  fs.mkdirSync(".smoke", { recursive: true });
  const profile = fs.mkdtempSync(".smoke/upgrade-");
  const marker = "upgrade-ñ-東京-" + Date.now();
  for (const previous of [true, false, false]) {
    const executablePath = path.resolve(
      previous
        ? process.env.RELAY_PREVIOUS_BINARY ||
            "release/1.0.0-rc.6/win-unpacked/Relay.exe"
        : process.env.RELAY_BINARY ||
            "release/" +
              require("../../package.json").version +
              "/win-unpacked/Requests.exe",
    );
    const app = await _electron.launch({
      executablePath,
      args: ["--demo"],
      env: { ...process.env, RELAY_SMOKE: profile },
    });
    try {
      const p = await app.firstWindow();
      await p.waitForSelector(".top");
      const value = await p.evaluate(
        async ({ previous, marker }) => {
          const data = await window.relay.load(),
            space = data.spaces[0];
          if (previous) {
            space.globals.push({
              key: "upgradeTest",
              type: "secret",
              value: marker,
            });
            await window.relay.save(data);
          }
          return space.globals.find((v) => v.key === "upgradeTest").value;
        },
        { previous, marker },
      );
      assert.equal(value, marker);
      if (!previous) {
        const copy = path.join(profile, "before-update.db");
        assert.ok(fs.statSync(copy).size > 0);
        assert.ok(!fs.readFileSync(copy).includes(Buffer.from(marker)));
        const restored = await app.evaluate(async ({ safeStorage }, copy) => {
          const db = new (process.getBuiltinModule("node:sqlite").DatabaseSync)(
            copy,
            { readOnly: true },
          );
          try {
            return JSON.parse(
              (
                await safeStorage.decryptStringAsync(
                  Buffer.from(
                    db
                      .prepare("SELECT content FROM docs WHERE id='state'")
                      .get().content,
                  ),
                )
              ).result,
            ).spaces[0].globals.find((v) => v.key === "upgradeTest").value;
          } finally {
            db.close();
          }
        }, path.resolve(copy));
        assert.equal(restored, marker);
      }
    } finally {
      await app.close();
    }
  }
  console.log(
    "Upgrade from previous build, encrypted rollback snapshot and second launch passed",
  );
}
run().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
