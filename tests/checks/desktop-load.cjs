const { _electron } = require("playwright-core"),
  fs = require("fs"),
  assert = require("node:assert/strict"),
  http = require("node:http");
let requests = 0;
const server = http.createServer((q, s) => {
  s.setHeader("Content-Type", "application/json");
  s.end(JSON.stringify({ seq: ++requests, city: "Málaga" }));
});
async function main() {
  const n = 1000;
  fs.mkdirSync(".smoke", { recursive: true });
  const profile = fs.mkdtempSync(".smoke/desktop-load");
  let app;
  const start = async () => {
    app = await _electron.launch({
      args: ["."],
      env: { ...process.env, RELAY_SMOKE: profile },
    });
    const p = await app.firstWindow();
    await p.waitForSelector(".top");
    return p;
  };
  try {
    await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
    const p = await start();
    const click = (name) =>
      p.getByRole("button", { name, exact: true }).first().click();
    const doc = {
      info: { name: "Load test" },
      item: [
        {
          name: "GET JSON",
          request: {
            url: "http://127.0.0.1:" + server.address().port + "/{{id}}",
            method: "GET",
          },
          event: [
            {
              listen: "test",
              script: {
                exec: [
                  'pm.test("sequence",()=>pm.expect(pm.response.json().seq).to.equal(+pm.iterationData.get("id")))',
                ],
              },
            },
          ],
        },
      ],
    };
    await click("Import");
    await p.locator("textarea").fill(JSON.stringify(doc));
    await click("Import JSON");
    await click("Import items");
    await click("Runner");
    await p.locator("input[type=file]").setInputFiles({
      name: "rows.csv",
      mimeType: "text/csv",
      buffer: Buffer.from(
        "id\n" + Array.from({ length: n }, (_, i) => i + 1).join("\n"),
      ),
    });
    await p.waitForSelector("td");
    const t = Date.now();
    await click("Run collection");
    await p
      .getByText("Results · " + n + " requests · 0 failed", { exact: true })
      .waitFor({ timeout: 420000 });
    assert.equal(requests, n);
    const usage = await app.evaluate(({ app }) =>
      app
        .getAppMetrics()
        .map((m) => [m.type, Math.round(m.memory.workingSetSize / 1024)]),
    );
    console.log(
      "Desktop",
      requests,
      "requests",
      Date.now() - t,
      "ms. MiB by process",
      usage,
    );
    await p.keyboard.press("Escape");
    await p.waitForFunction(
      async (n) => (await window.relay.load()).spaces[0].history.length === n,
      n,
    );
    await app.close();
    const restored = await start();
    const result = await restored.evaluate(async () => {
      const w = (await window.relay.load()).spaces[0];
      let valid = 0;
      for (let i = 0; i < w.history.length; i += 20) {
        const rows = await Promise.all(
          w.history.slice(i, i + 20).map((e) => window.relay.detail(e.key)),
        );
        valid += rows.filter(
          (r) =>
            r.code === 200 &&
            r.tests[0]?.pass &&
            JSON.parse(r.body).seq === r.iteration &&
            r.hops[0].response.httpVersion === "1.1",
        ).length;
      }
      return {
        valid,
        bytes: await window.relay.usage(),
        total: w.history.length,
      };
    });
    console.log("History after restart", result);
    assert.equal(result.valid, n);
    assert.equal(result.total, n);
  } finally {
    await app?.close();
    server.close();
  }
}
main();
