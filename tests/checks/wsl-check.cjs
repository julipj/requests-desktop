const { _electron } = require("playwright-core");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { randomUUID } = require("node:crypto");

async function check() {
  assert.equal(process.platform, "linux");
  const executablePath = path.resolve(process.env.RELAY_BINARY);
  const profile = fs.mkdtempSync(path.join(os.tmpdir(), "requests-wsl-"));
  const marker = "Prueba-東京-" + randomUUID();
  for (const first of [true, false]) {
    const app = await _electron.launch({
      executablePath,
      chromiumSandbox: true,
      args: ["--demo"],
      env: { ...process.env, RELAY_SMOKE: profile },
    });
    try {
      const page = await app.firstWindow();
      await page.waitForSelector(".top");
      const backend = await app.evaluate(({ safeStorage }) =>
        safeStorage.getSelectedStorageBackend(),
      );
      assert.equal(backend, "gnome_libsecret");
      assert.equal(
        await app.evaluate(() => process.argv.includes("--no-sandbox")),
        false,
      );
      if (first) {
        await page.evaluate(async (value) => {
          const state = await window.relay.load();
          state.spaces[0].globals.push({
            key: "wslMarker",
            value,
            type: "secret",
          });
          await window.relay.save(state);
        }, marker);
      } else {
        const value = await page.evaluate(
          async () =>
            (await window.relay.load()).spaces[0].globals.find(
              (row) => row.key === "wslMarker",
            )?.value,
        );
        assert.equal(value, marker);
      }
    } finally {
      await app.close();
    }
    const db = fs.readFileSync(path.join(profile, "relay.db"));
    assert.ok(db.length > 0 && !db.includes(Buffer.from(marker)));
  }
  console.log("WSLg: libsecret, encrypted SQLite and second launch passed");
}
check().catch((err) => {
  console.error(err);
  process.exitCode = 1;
});
