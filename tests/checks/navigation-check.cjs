const desktop = require("./desktop-check.cjs"),
  assert = require("node:assert/strict"),
  http = require("node:http");
desktop(
  async (p, click, app) => {
    p.setDefaultTimeout(7500);
    const errors = [];
    p.on("pageerror", (e) => errors.push(e.message));
    const server = http.createServer((req, res) => {
      res.setHeader("Content-Type", "application/json");
      res.end(JSON.stringify({ ok: true, path: req.url }));
    });
    await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
    try {
      await click("Requests");
      await click("History");
      await click("Environments");
      await p.keyboard.press("Alt+ArrowLeft");
      const active = (name) =>
        p
          .locator('button[aria-label="' + name + '"][aria-pressed=true]')
          .waitFor();
      await active("History");
      await click("Go forward");
      await active("Environments");
      await app.evaluate(({ BrowserWindow }) =>
        BrowserWindow.getAllWindows()[0].emit(
          "app-command",
          { preventDefault() {} },
          "browser-backward",
        ),
      );
      await active("History");
      await click("Import");
      await p.getByLabel("Import text").fill(`openapi: 3.0.3
info: {title: Local example}
servers: [{url: "http://127.0.0.1:${server.address().port}"}]
paths:
  /check/{id}:
    get:
      summary: Read a sample
      parameters:
        - {in: path, name: id, example: 42}
`);
      await click("Import API");
      await click("Import items");
      await click("Scripts");
      await click("Post-response");
      await click("Add check");
      await p.screenshot({ path: ".smoke/check-builder.png" });
      await click("Insert test");
      await click("Add check");
      await click("Check type");
      await p.getByRole("option", { name: "JSON field equals" }).click();
      await p.getByLabel("JSON path", { exact: true }).fill("path");
      await p.getByLabel("Expected value").fill("/check/42");
      await click("Insert test");
      await click("Send");
      await p.waitForSelector(".output .cm-content");
      await p
        .locator(".response .tabs button")
        .filter({ hasText: "Tests" })
        .click();
      await p.waitForFunction(
        () =>
          document.querySelector(".output")?.innerText.match(/PASS/g)
            ?.length === 2,
      );
      await click("Runners");
      await click("GET → POST · Inherited auth");
      await click("Run collection");
      await p.locator(".entry.runLine").nth(1).waitFor();
      await p.locator(".playback").waitFor({ state: "detached" });
      await p
        .getByPlaceholder("Name, URL, status or error")
        .fill("Read profile");
      await p.locator(".entry.runLine").first().click();
      await p.getByRole("button", { name: "Back to run" }).waitFor();
      await p.keyboard.press("Alt+ArrowLeft");
      assert.equal(
        await p.getByPlaceholder("Name, URL, status or error").inputValue(),
        "Read profile",
      );
      await click("Close");
      assert.deepEqual(errors, []);
      console.log("Navigation, OpenAPI and generated tests OK");
    } catch (e) {
      await p.screenshot({ path: ".smoke/nav-failure.png" });
      console.error(errors);
      throw e;
    } finally {
      server.close();
    }
  },
  ["--demo"],
).catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
