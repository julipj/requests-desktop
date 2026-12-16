const desktop = require("./desktop-check.cjs"),
  assert = require("node:assert/strict");
desktop(
  async (p, click, app) => {
    p.setDefaultTimeout(12000);
    const errors = [];
    p.on("pageerror", (e) => errors.push(e.message));
    const snap = async (n) => {
      await p.waitForTimeout(200);
      await p.screenshot({ path: ".smoke/data-" + n + ".png" });
    };
    const w = () =>
      p.evaluate(async () => (await window.relay.load()).spaces[0]);
    try {
      await click("Requests");
      const original = await w();
      await p.locator("aside .heading strong").click({ button: "right" });
      await p
        .locator(".context")
        .getByRole("button", { name: "New standalone request" })
        .click();
      await p
        .getByLabel("Request URL", { exact: true })
        .fill("{{baseUrl}}/customers/free?region={{region}}");
      await click("Send");
      await p.locator(".output .cm-content").waitFor({ timeout: 30000 });
      await p.keyboard.press("Control+s");
      await p.getByLabel("Save name").fill("Independent");
      assert.match(
        await p.getByLabel("Destination", { exact: true }).innerText(),
        /Standalone/,
      );
      await p.locator("article footer .primary").click();
      await p.locator(".tab.current").getByText("Independent").waitFor();
      await snap("loose");
      await p.reload();
      await click("Requests");
      const updated = await w();
      assert.equal(updated.standalone[0].name, "Independent");
      assert.deepEqual(updated.collections, original.collections);
      await p
        .locator(".tabList")
        .getByText("Get profile", { exact: true })
        .click();
      await click("Runner");
      await click("Clear");
      await p
        .locator(".step")
        .filter({ hasText: "Get profile" })
        .first()
        .locator("input")
        .check();
      const upload = async (count) =>
        p.locator("article input[type=file]").setInputFiles({
          name: "regions.csv",
          mimeType: "text/csv",
          buffer: Buffer.from(
            "region,customerId\n" +
              Array.from({ length: count }, (_, i) => "ES," + (i + 1)).join(
                "\n",
              ),
          ),
        });
      await upload(301);
      await click("Next rows");
      await p.getByLabel("Edit region row 301", { exact: true }).waitFor();
      await click("Previous rows");
      await upload(127);
      await p.getByText("Data preview · 127 rows", { exact: true }).waitFor();
      await p.getByText("Run options", { exact: true }).click();
      await p.locator(".retrySetting").scrollIntoViewIfNeeded();
      await snap("retry");
      assert(
        await p.locator(".retrySetting").evaluate((el) => {
          const box = el.getBoundingClientRect(),
            parent = el.closest("section").getBoundingClientRect();
          return (
            box.bottom <= parent.bottom + 1 &&
            box.top >= parent.top - 1 &&
            el.scrollWidth <= el.clientWidth + 1
          );
        }),
      );
      await p.getByText("Run options", { exact: true }).click();
      await p.getByLabel("Go to row").fill("127");
      await click("Go");
      await click("Edit region row 127");
      const input = p.getByLabel("region row 127", { exact: true });
      await input.fill("FINAL");
      await input.press("Enter");
      await snap("csv");
      await click("Run collection");
      await p
        .getByText("Results · 127 requests · 0 failed")
        .waitFor({ timeout: 150000 });
      await click("Next results");
      await snap("page");
      await click("Statistics");
      await snap("stats");
      await p.evaluate(() => {
        URL.createObjectURL = (blob) => {
          window.report = blob.text();
          return "blob:test";
        };
        HTMLAnchorElement.prototype.click = () => {};
      });
      await click("HTML report");
      await p.waitForFunction(() => !!window.report);
      const report = await p.evaluate(() => window.report);
      assert.match(report, /127 of 127/);
      assert.match(report, /Execution log/);
      assert(report.includes("127.0.0.1"));
      const after = await w();
      assert.equal(after.history[0].iteration, 127);
      assert.match(after.history[0].url, /FINAL/);
      const detail = await p.evaluate(
        (key) => window.relay.detail(key),
        after.history[0].key,
      );
      assert.equal(JSON.parse(detail.body).region, "FINAL");
      await p.evaluate(() => {
        window.report = null;
      });
      await click("Export CSV");
      await p.waitForFunction(() => !!window.report);
      const csv = await p.evaluate(() => window.report);
      assert.match(csv, /FINAL/);
      assert.match(csv, /assertions/);
      require("node:fs").writeFileSync(".smoke/runner-example.html", report);
      await p.setContent(report);
      assert.equal(
        await p.evaluate(() => getComputedStyle(document.body).backgroundColor),
        "rgb(255, 255, 255)",
      );
      assert.equal(
        await p.locator("table").last().locator("tbody tr").count(),
        127,
      );
      await snap("report");
      assert.deepEqual(errors, []);
      console.log(
        "Passed: independent save/send/reload, 301-row navigation, 127 iterations, edited last row received, statistics and HTML export.",
      );
    } catch (e) {
      await snap("error");
      console.log(errors, (await p.locator("body").innerText()).slice(-400));
      throw e;
    }
  },
  ["--demo"],
).catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
