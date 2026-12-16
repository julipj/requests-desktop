const desktop = require("./desktop-check.cjs");
const assert = require("node:assert/strict");
const http = require("node:http");
const server = http.createServer((q, s) => {
  if (q.url === "/empty") {
    s.writeHead(204);
    return s.end();
  }
  if (q.url === "/binary") {
    s.setHeader("Content-Type", "application/octet-stream");
    return s.end(Buffer.from([0, 255, 1, 128]));
  }
  if (q.url === "/large") {
    s.setHeader("Content-Type", "text/plain");
    return s.end("sample ".repeat(310000));
  }
  s.setHeader("Content-Type", "application/json; charset=utf-8");
  s.end(JSON.stringify({ name: "Málaga 東京", items: [1, 2], url: q.url }));
});
async function check(p, click, app) {
  const errors = [];
  p.on("pageerror", (e) => errors.push(e.message));
  p.setDefaultTimeout(7500);
  const label = (name) => p.getByLabel(name, { exact: true });
  const snap = async (name) => {
    await p.waitForTimeout(220);
    await p.screenshot({
      path: ".smoke/graphite-" + name + ".png",
      animations: "disabled",
    });
  };
  const resize = async (width, height, zoom = 1) => {
    await app.evaluate(
      ({ BrowserWindow }, args) => {
        const w = BrowserWindow.getAllWindows()[0];
        w.setSize(args[0], args[1]);
        w.webContents.setZoomFactor(args[2]);
      },
      [width, height, zoom],
    );
    await p.waitForTimeout(180);
  };
  const host = "http://127.0.0.1:" + server.address().port;
  const doc = JSON.stringify([
    {
      info: { name: "Accounts" },
      variable: [{ key: "host", value: "other" }],
      item: [
        {
          name: "Get profile",
          request: { url: "{{host}}/customers/42", method: "GET" },
          event: [
            {
              listen: "test",
              script: {
                type: "text/javascript",
                exec: [
                  'pm.test("OK",()=>pm.response.to.have.status(200))',
                  'pm.test("Expected failure",()=>pm.expect(1).to.equal(2))',
                ],
              },
            },
          ],
        },
      ],
    },
    {
      name: "Development",
      values: [
        { key: "host", value: host },
        { key: "empty", value: "" },
        { key: "password", value: "hiddenSecret", type: "secret" },
      ],
    },
  ]);
  await click("Import");
  await label("Import text").fill(doc);
  await p.keyboard.press("Escape");
  await p.waitForFunction(
    () => document.activeElement?.textContent === "Import",
  );
  await click("Import");
  assert.equal(await label("Import text").inputValue(), doc);
  await click("Import JSON");
  await click("Import items");
  const url = label("Request URL");
  await url.fill("{{host}}/{{missing}}/{{empty}}/{{$guid}}");
  await p.locator(".url .refToken.resolved").waitFor();
  for (const kind of ["missing", "emptyRef", "dynamic"])
    assert.equal(await p.locator(".url .refToken." + kind).count(), 1);
  const mark = await p.locator(".url .refToken.resolved").boundingBox();
  await p.mouse.move(mark.x + 3, mark.y + 4);
  await p.waitForTimeout(600);
  await snap("tokens");
  await p.getByText("Overrides Collection").waitFor();
  await p.mouse.move(1, 1);
  await url.press("End");
  await url.press("F2");
  await p.getByText("Generated on send").waitFor();
  await url.press("Escape");
  await url.fill("{{host}}/customers/42");
  await click("Authorization");
  await click("Auth type");
  await p.getByRole("option", { name: "Basic Auth" }).click();
  await label("Username").fill("demo-user");
  await label("Password").fill("{{password}}");
  assert.equal(await p.locator(".credential .tokenLayer").count(), 0);
  await resize(1000, 680);
  const editor = await p.locator(".scroll.editor").boundingBox(),
    pass = await label("Password").boundingBox();
  assert.ok(
    pass.y + pass.height <= editor.y + editor.height,
    "Password outside editor",
  );
  await snap("compact");
  const split = label("Resize response");
  const height = async () =>
    Math.round((await p.locator(".request").boundingBox()).height);
  const initial = await height();
  const box = await split.boundingBox(),
    x = box.x + box.width / 2,
    y = box.y;
  await p.mouse.move(x, y);
  await p.mouse.down();
  await p.mouse.move(x, y + 56, { steps: 10 });
  await p.mouse.up();
  assert.ok((await height()) >= initial + 53, "Drag failed");
  await split.press("ArrowUp");
  assert.ok(Math.abs((await height()) - initial - 46) < 3);
  await click("Toggle response size");
  await click("Toggle response size");
  assert.ok(Math.abs((await height()) - initial - 46) < 3, "Restore failed");
  const pos = await split.boundingBox();
  await p.mouse.dblclick(pos.x + pos.width / 2, pos.y);
  assert.ok(Math.abs((await height()) - initial) < 3, "Reset failed");
  await label("Resize sidebar").press("ArrowRight");
  await resize(1320, 840);
  await click("Send");
  await p.waitForSelector(".output .cm-content");
  await p.mouse.move(0, 0);
  await snap("classic");
  await p.locator(".metric").nth(1).hover();
  await p.locator(".metricInfo").first().waitFor();
  await p.locator(".metric").nth(1).click();
  await p.locator(".networkInfo").waitFor();
  await p.locator(".response .tabs button").filter({ hasText: "Body" }).click();
  assert.match(await label("Response format").innerText(), /JSON/);
  assert.match(await label("Response encoding").innerText(), /UTF-8/);
  await click("Find in response (Ctrl+F)");
  await p.locator(".cm-search").waitFor();
  await p.keyboard.press("Escape");
  await p
    .locator(".response .tabs button")
    .filter({ hasText: "Tests" })
    .click();
  await click("Failed · 1");
  assert.equal(await p.locator(".assertion").count(), 1);
  await p.locator(".response .tabs button").filter({ hasText: "Body" }).click();
  for (const zoom of [1.25, 1.5]) {
    await resize(1510, 960, zoom);
    const capture = await app.evaluate(async ({ BrowserWindow }) =>
      (await BrowserWindow.getAllWindows()[0].capturePage())
        .toPNG()
        .toString("base64"),
    );
    require("node:fs").writeFileSync(
      ".smoke/graphite-zoom" + zoom + ".png",
      Buffer.from(capture, "base64"),
    );
    assert.ok(
      await p.evaluate(() =>
        [
          ...document.querySelectorAll(
            ".top button,.address button,.credential input,.bodyTools .drop",
          ),
        ].every((e) => e.getBoundingClientRect().right <= innerWidth + 1),
      ),
    );
    assert.ok(
      await p
        .locator(".top .quick")
        .evaluate((el) =>
          [...el.children].every((c) => c.clientWidth >= c.scrollWidth - 1),
        ),
    );
    assert.ok((await label("Password").boundingBox()).width > 100);
  }
  await resize(1280, 820);
  await click("History");
  await click("Filters");
  await click("From date");
  await click("Today");
  assert.match(await label("From date").innerText(), /\d{4}-\d{2}-\d{2}/);
  await click("Clear filters");
  await click("Filters");
  await p.locator("aside .search input").fill("profile");
  await click("Collections");
  await click("History");
  assert.equal(await p.locator("aside .search input").inputValue(), "profile");
  await p.locator(".entry").first().click();
  await p.locator(".snapshotLabel").waitFor();
  await snap("history");
  await click("Collections");
  await click("Runner");
  const count = p.locator(".runConfig input[type=number]").first();
  const original = +(await count.inputValue());
  await click("Increase");
  assert.equal(+(await count.inputValue()), original + 1);
  await p.keyboard.press("Escape");
  await p.locator(".request .tabs").getByText("Body", { exact: true }).click();
  await click("Raw");
  await p.locator(".editor .drop").click();
  await p.getByRole("option", { name: "json", exact: true }).click();
  await p.locator(".editor .cm-content").click();
  await p.keyboard.insertText('{"name":"{{host}}"}');
  await p.locator(".editor .cm-editor .refToken").first().waitFor();
  await click("Authorization");
  await click("Auth type");
  await p.getByRole("option", { name: "OAuth 2.0" }).click();
  await click("Get token");
  await p.getByRole("alert").first().waitFor();
  await snap("oauth");
  await label("Token URL").fill(host + "/token");
  assert.equal(await label("Token URL").getAttribute("aria-invalid"), "false");
  await p
    .locator(".request .tabs button")
    .filter({ hasText: "Params" })
    .click();
  await click("Add row");
  const key = p.locator(".editor .pair input[aria-label=key]").first();
  await key.fill("tag");
  await key.press("Enter");
  assert.equal(
    await p.evaluate(() => document.activeElement.ariaLabel),
    "value",
  );
  await p.keyboard.insertText("{{host}}");
  await p.locator(".editor .refToken").first().waitFor();
  assert.ok((await url.inputValue()).includes("tag={{host}}"));
  await p.keyboard.press("Control+t");
  await url.fill(host + "/empty");
  await click("Send");
  await p.locator(".blankBody").waitFor();
  await url.fill(host + "/binary");
  await click("Send");
  await p.getByText("application/octet-stream", { exact: true }).waitFor();
  await label("Response view").click();
  await p.getByRole("option", { name: "Hex", exact: true }).click();
  assert.match(
    (await p.locator(".output").innerText()).toLowerCase(),
    /00 ff 01 80/,
  );
  await url.fill(host + "/large");
  await click("Send");
  await p.getByText("Load full body", { exact: true }).waitFor();
  assert.deepEqual(errors, []);
  console.log(
    "Graphite desktop passed: drafts, scopes, secrets, Basic, splitters, response, search, tests, zoom and OAuth validation",
  );
}
server.listen(0, "127.0.0.1", () =>
  desktop(check)
    .catch((e) => {
      console.error(e);
      process.exitCode = 1;
    })
    .finally(() => {
      server.closeAllConnections();
      server.close();
    }),
);
