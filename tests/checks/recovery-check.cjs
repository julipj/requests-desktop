const { _electron } = require("playwright-core"),
  fs = require("node:fs"),
  http = require("node:http"),
  assert = require("node:assert/strict");
const calls = [];
let notify;
const blocked = new Promise((done) => (notify = done));
const server = http.createServer((q, s) => {
  calls.push(q.url);
  if (calls.length === 2) {
    notify();
    return;
  }
  s.end("ok");
});
async function check() {
  fs.mkdirSync(".smoke", { recursive: true });
  const profile = fs.mkdtempSync(".smoke/recovery");
  let app, p;
  async function start() {
    app = await _electron.launch({
      ...(process.env.RELAY_BINARY
        ? {
            executablePath: require("node:path").resolve(
              process.env.RELAY_BINARY,
            ),
            args: [],
          }
        : { args: ["."] }),
      env: { ...process.env, RELAY_SMOKE: profile },
    });
    p = await app.firstWindow();
    p.setDefaultTimeout(12500);
    await p.waitForSelector(".top", { timeout: 25000 });
  }
  const click = (name) =>
    p.getByRole("button", { name, exact: true }).first().click();
  await new Promise((r) => server.listen(0, "127.0.0.1", r));
  try {
    await start();
    await click("Import");
    await p.locator("textarea").fill(
      JSON.stringify({
        info: { name: "Recovery" },
        item: [
          {
            name: "Read",
            request: {
              url: "http://127.0.0.1:" + server.address().port + "/{{id}}",
              method: "GET",
            },
          },
        ],
      }),
    );
    await click("Import JSON");
    await click("Import items");
    await click("Runner");
    await p.locator("article.Runner input[type=file]").setInputFiles({
      name: "rows.csv",
      mimeType: "text/csv",
      buffer: Buffer.from("id\n1\n2\n3"),
    });
    await p.waitForSelector("td");
    await click("Run collection");
    await Promise.race([
      blocked,
      new Promise((_, fail) =>
        setTimeout(
          () => fail(Error("second request not received")),
          12000,
        ).unref(),
      ),
    ]);
    await p.waitForFunction(
      async () => (await window.relay.load()).spaces[0].history.length === 1,
    );
    const pid = await app.evaluate(() => process.pid);
    const exited = new Promise((r) => app.once("close", r));
    process.kill(pid);
    await exited;
    app = null;
    await new Promise((r) => setTimeout(r, 1000));
    await start();
    await click("Runners");
    await click("Recover from iteration 2");
    await click("Run remaining iterations");
    await p.getByText("Results · 2 requests · 0 failed").waitFor();
    assert.deepEqual(calls, ["/1", "/2", "/2", "/3"]);
    await p.waitForFunction(async () => {
      const s = (await window.relay.load()).spaces[0];
      return s.history.length === 3 && Object.keys(s.interrupted).length === 0;
    });
    console.log("Recovery after isolated process exit passed", calls);
  } catch (e) {
    console.error(e);
    console.log(
      (await p?.locator("body").innerText({ timeout: 1000 }))?.slice(-700),
    );
    throw e;
  } finally {
    await app?.close();
    server.closeAllConnections();
    server.close();
  }
}
check().catch(() => (process.exitCode = 1));
