const desktop = require("./desktop-check.cjs"),
  assert = require("node:assert/strict");
desktop(
  async (p, click, app) => {
    p.on("pageerror", (e) => console.error(e.message));
    const snap = (n) => p.screenshot({ path: ".smoke/chain-" + n + ".png" });
    try {
      await click("Requests");
      await click("Runners");
      await click("GET → POST · Inherited auth");
      await click("Enter full screen");
      await click("Preview Read profile");
      await p.waitForTimeout(600);
      await snap("preview");
      assert(
        await app.evaluate(({ BrowserWindow }) =>
          BrowserWindow.getAllWindows()[0].isFullScreen(),
        ),
      );
      assert.match(
        await p.locator(".stepPreview").innerText(),
        /inherited from Script lab/i,
      );
      await p.keyboard.press("Escape");
      await p.getByRole("button", { name: "Enter full screen" }).waitFor();
      await click("Enter full screen");
      await click("Exit full screen");
      await click("Run collection");
      await p.locator(".entry.runLine").nth(1).waitFor();
      await p.waitForTimeout(600);
      await snap("results");
      const rows = await p.evaluate(async () =>
        Promise.all(
          (await window.relay.load()).spaces[0].history
            .slice(0, 2)
            .map((x) => window.relay.detail(x.key)),
        ),
      );
      const post = rows.find((x) => x.method === "POST");
      console.log(
        rows.map((r) => [
          r.code,
          r.url,
          r.variables,
          r.tests,
          r.sent?.body?.raw,
        ]),
      );
      assert.equal(rows.find((x) => x.method === "GET").code, 200);
      assert.equal(post.code, 201);
      for (const row of rows) {
        const endpoint = new URL(row.url);
        assert.equal(endpoint.hostname, "127.0.0.1");
        const noAuth = await fetch(endpoint, {
          method: row.method,
          redirect: "error",
        });
        assert.equal(noAuth.status, 401);
        await noAuth.text();
      }
      const body = JSON.parse(post.sent.body.raw);
      assert.equal(body.profile, "processed-0042");
      assert.equal(typeof body.random, "number");
      assert.deepEqual(JSON.parse(post.body).body, body);
      assert(rows.every((r) => !r.error && r.tests.every((t) => t.pass)));
      assert(
        post.variables.some(
          (v) => v.key === "$randomInt" && v.value === String(body.random),
        ),
      );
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
      assert(report.includes(post.url));
      assert(report.includes("$randomInt = " + body.random));
      assert(!report.includes("relay-demo-only"));
      await p
        .locator(".runLine")
        .filter({ hasText: "Send transformed ID" })
        .first()
        .click();
      await p.locator(".sentData").waitFor();
      await snap("snapshot");
      assert.deepEqual(
        JSON.parse(await p.locator(".sentData").innerText()),
        body,
      );
      await click("History");
      await p
        .locator("aside .entry")
        .filter({ hasText: "POST" })
        .first()
        .click();
      assert.deepEqual(
        JSON.parse(await p.locator(".sentData").innerText()),
        body,
      );
      await click("Back to editor");
      await click("Runners");
      await click("GET → POST · Inherited auth");
      // Leave work queued when resuming, even on slower WSLg displays.
      await p.getByRole("spinbutton", { name: /^Iterations/ }).fill("5");
      await p
        .locator(".runConfig label")
        .filter({ hasText: "Delay (ms)" })
        .locator("input")
        .fill("850");
      await click("Run collection");
      await p.locator(".entry.runLine").first().waitFor();
      await click("Pause");
      await p.getByText("Paused · Resume or stop this run").waitFor();
      await snap("paused");
      await click("Resume");
      await p
        .locator(".playback button")
        .first()
        .filter({ hasText: "Pause" })
        .waitFor();
      await click("Stop");
      await p.locator(".playback").waitFor({ state: "detached" });
      console.log("Chain OK");
    } catch (e) {
      await snap("failure");
      throw e;
    }
  },
  ["--demo"],
).catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
