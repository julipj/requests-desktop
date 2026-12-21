const { _electron } = require("playwright-core");
const fs = require("node:fs");
const assert = require("node:assert/strict");

async function desktop(run, args = []) {
  fs.mkdirSync(".smoke", { recursive: true });
  const app = await _electron.launch({
    chromiumSandbox: process.platform === "linux",
    ...(process.env.RELAY_BINARY
      ? {
          executablePath: require("node:path").resolve(
            process.env.RELAY_BINARY,
          ),
          args,
        }
      : { args: [".", ...args] }),
    env: { ...process.env, RELAY_SMOKE: fs.mkdtempSync(".smoke/demo-") },
  });
  try {
    const p = await app.firstWindow();
    p.setDefaultTimeout(20000);
    await p.waitForSelector(".top", { timeout: 30000 });
    await run(
      p,
      (name) => p.getByRole("button", { name, exact: true }).first().click(),
      app,
    );
  } finally {
    await app.close();
  }
}
module.exports = desktop;

// Explicit opt-in. Only the public demo client from https://demo.duendesoftware.com/
async function oauth(p, click) {
  const issuer = "https://demo.duendesoftware.com";
  const fill = (name, value) => p.getByLabel(name, { exact: true }).fill(value);
  async function send(count) {
    await click("Send");
    let stats;
    for (let i = 0; i < 100 && !stats; i++) {
      await p.waitForTimeout(200);
      stats = await p.evaluate(async (n) => {
        const history = (await window.relay.load())?.spaces[0].history;
        if (history?.length !== n) return null;
        const entry = history[0];
        const r = await window.relay.detail(entry.key);
        return {
          code: r.code,
          ms: r.ms,
          bytes: r.bytes,
          client: r.body?.includes("m2m"),
        };
      }, count);
    }
    assert.ok(stats, "No response recorded");
    console.log("Duende /api/test", stats);
    return stats;
  }
  await fill("Request URL", issuer + "/api/test");
  assert.equal((await send(1)).code, 401);
  await click("Authorization");
  await click("Auth type");
  await p.getByRole("option", { name: "OAuth 2.0" }).click();
  await fill("Client ID", "m2m");
  await fill("Client secret", "secret");
  await fill("Token URL", issuer + "/connect/token");
  await fill("Scope", "api");
  await click("Get token");
  await p.getByLabel("Saved tokens", { exact: true }).waitFor();
  const result = await send(2);
  assert.equal(result.code, 200);
  assert.equal(result.client, true);
  assert.ok(result.bytes > 0);
  await click("Sign out locally");
  await p.locator(".confirmBox .primary").click();
  await p
    .getByLabel("Saved tokens", { exact: true })
    .waitFor({ state: "hidden" });
  await click("Send");
  await p
    .getByText(/OAuth token missing/)
    .first()
    .waitFor();
  assert.equal(
    await p.evaluate(
      async () => (await window.relay.load()).spaces[0].history.length,
    ),
    2,
  );
  console.log("Local sign-out blocked the next send before HTTP");
}
if (require.main === module && process.argv.includes("--duende")) {
  desktop(oauth).catch((e) => {
    console.error(e.message);
    process.exitCode = 1;
  });
}
