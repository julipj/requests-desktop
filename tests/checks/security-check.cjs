// Synthetic profile only. Chromium net log plus a loopback control request.
// Covers Chromium's network stack, not arbitrary system calls from other processes.
const desktop = require("./desktop-check.cjs");
const fs = require("node:fs"),
  path = require("node:path"),
  http = require("node:http"),
  assert = require("node:assert/strict");
async function run() {
  fs.mkdirSync(".smoke", { recursive: true });
  const file = path.resolve(fs.mkdtempSync(".smoke/net-"), "events.json");
  let requests = 0;
  const server = http.createServer((req, res) => {
    if (req.url === "/control") return res.end("control");
    requests++;
    res.setHeader("Content-Type", "application/json");
    res.end('{"ok":true}');
  });
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  const url = "http://127.0.0.1:" + server.address().port;
  try {
    await desktop(
      async (p, click, app) => {
        p.setDefaultTimeout(10000);
        const failures = [];
        p.on("pageerror", (err) => failures.push(err.message));
        await p.waitForTimeout(3000);
        for (const width of [1000, 1130, 1460]) {
          await app.evaluate(
            ({ BrowserWindow }, n) =>
              BrowserWindow.getAllWindows()[0].setSize(n, 840),
            width,
          );
          await p.waitForTimeout(200);
          const fits = await p
            .locator("header.top")
            .evaluate((el) =>
              [...el.querySelectorAll("button")].every(
                (b) =>
                  b.getBoundingClientRect().bottom <=
                  el.getBoundingClientRect().bottom + 1,
              ),
            );
          assert.ok(fits, "Toolbar overflow at " + width);
        }
        await click("Preferences");
        await click("Storage");
        await p.keyboard.press("Escape");
        await click("Import");
        await p
          .getByLabel("Import text")
          .fill(
            JSON.stringify({
              info: { name: "Check scripts" },
              event: [
                {
                  listen: "prerequest",
                  script: {
                    type: "text/javascript",
                    exec: [
                      'console.log(pm.collectionVariables.get("privateCustom"))',
                    ],
                  },
                },
              ],
              variable: [
                {
                  key: "privateCustom",
                  value: "test-confidential-123",
                  type: "secret",
                },
              ],
              item: [
                {
                  name: "Local request",
                  request: {
                    method: "GET",
                    url: url + "/demo?access_token=test-confidential-123",
                  },
                },
              ],
            }),
          );
        await click("Import JSON");
        await p.getByText(/1 scripts/).waitFor();
        await click("Import items");
        await click("Preferences");
        await p
          .getByLabel("Block requests and runners that use scripts")
          .click();
        await p.keyboard.press("Escape");
        await click("Send");
        await p
          .getByText(/Scripts are blocked/)
          .first()
          .waitFor();
        assert.equal(requests, 0);
        await click("Preferences");
        await p
          .getByLabel("Block requests and runners that use scripts")
          .click();
        await p.keyboard.press("Escape");
        await click("Send");
        await p
          .getByRole("button", { name: "Send", exact: true })
          .first()
          .waitFor();
        let entry;
        for (let n = 0; n < 100 && !entry; n++) {
          await p.waitForTimeout(100);
          entry = await p.evaluate(
            async () => (await window.relay.load()).spaces[0].history[0],
          );
        }
        assert.ok(
          entry,
          JSON.stringify({
            requests,
            failures,
            alerts: await p.locator('[role="alert"]').allTextContents(),
          }),
        );
        const detail = await p.evaluate(
          (key) => window.relay.detail(key),
          entry.key,
        );
        assert.equal(requests, 1);
        assert.ok(detail.logs.length);
        assert.doesNotMatch(
          JSON.stringify(detail.logs),
          /test-confidential-123/,
        );
        assert.doesNotMatch(entry.url, /test-confidential-123/);
        assert.match(detail.url, /test-confidential-123/);
        assert.deepEqual(failures, []);
        assert.equal(
          await app.evaluate(
            async ({ net }, url) => (await net.fetch(url + "/control")).text(),
            url,
          ),
          "control",
        );
        console.log(
          "Blocked scripted send, allowed local send, masked history and logs, preserved complete detail",
        );
      },
      ["--log-net-log=" + file],
    );
    const net = JSON.parse(fs.readFileSync(file, "utf8"));
    const urls = net.events
      .map((e) => e.params?.url)
      .filter((x) => /^https?:/i.test(x));
    assert.ok(urls.some((x) => x === url + "/control"));
    const outside = urls.filter((x) => new URL(x).hostname !== "127.0.0.1");
    assert.equal(outside.length, 0);
    console.log(
      "Chromium startup, idle and UI check with loopback control: 0 external HTTP(S) URLs",
    );
  } finally {
    server.close();
    if (fs.existsSync(file)) fs.unlinkSync(file);
  }
}
run().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
