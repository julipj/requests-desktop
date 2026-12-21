const { _electron } = require("playwright-core");
const http = require("node:http");
const fs = require("node:fs");
const assert = require("node:assert/strict");
const received = [];
const server = http.createServer(async (req, res) => {
  const chunks = [];
  for await (const chunk of req) chunks.push(chunk);
  received.push({
    body: Buffer.concat(chunks),
    headers: req.headers,
    method: req.method,
    url: req.url,
  });
  if (
    req.url === "/saved/2" &&
    received.filter((x) => x.url === req.url).length === 1
  )
    res.statusCode = 503;
  res.setHeader("content-type", "application/json");
  if (req.url === "/revoke") {
    if (received.filter((x) => x.url === "/revoke").length === 2)
      res.statusCode = 503;
    return res.end();
  }
  if (req.url === "/token") {
    const params = new URLSearchParams(Buffer.concat(chunks).toString());
    const refresh = params.get("refresh_token") === "refresh-id";
    return res.end(
      JSON.stringify({
        access_token: refresh ? "updated" : "temporary",
        refresh_token: refresh ? "next-id" : "refresh-id",
        expires_in: refresh ? 3600 : 1,
      }),
    );
  }
  res.setHeader("set-cookie", "demo=yes; Path=/");
  res.end(
    JSON.stringify({
      id: req.url.split("/").pop(),
      path: req.url,
      status: "active",
      active: true,
    }),
  );
});
async function test() {
  fs.mkdirSync(".smoke", { recursive: true });
  const folder = fs.mkdtempSync(".smoke/profile");
  await new Promise((r) => server.listen(0, "127.0.0.1", r));
  let app, p;
  const exceptions = [];
  async function start() {
    app = await _electron.launch({
      chromiumSandbox: process.platform === "linux",
      ...(process.env.PACKAGED
        ? {
            executablePath: require("node:path").resolve(
              process.env.RELAY_BINARY || "release/win-unpacked/Requests.exe",
            ),
            args: [],
          }
        : { args: ["."] }),
      env: { ...process.env, RELAY_SMOKE: folder },
    });
    app
      .process()
      .stderr.on("data", (d) => console.log(d.toString().slice(-600)));
    p = await app.firstWindow();
    p.setDefaultTimeout(12000);
    p.on("pageerror", (e) => {
      exceptions.push(e.message);
      console.error(e);
    });
    p.on("dialog", (d) => d.accept());
    await p.waitForSelector(".top", { timeout: 25000 });
  }
  const click = (t) =>
    p.getByRole("button", { name: t, exact: true }).first().click();
  try {
    await start();
    const doc = [
      {
        info: { name: "Customer API" },
        item: [
          {
            name: "Customers",
            item: [
              {
                name: "Lookup",
                request: {
                  method: "GET",
                  url: "{{baseUrl}}/customers/{{input}}",
                },
                event: [
                  {
                    listen: "test",
                    script: {
                      type: "text/javascript",
                      exec: [
                        'pm.environment.set("id",pm.response.json().id);pm.test("OK",()=>pm.response.to.have.status(200))',
                      ],
                    },
                  },
                ],
              },
              {
                name: "Orders",
                request: { method: "GET", url: "{{baseUrl}}/orders/{{id}}" },
              },
            ],
          },
        ],
      },
      {
        name: "Development",
        values: [
          {
            key: "baseUrl",
            value: "http://127.0.0.1:" + server.address().port,
          },
        ],
      },
    ];
    for (const width of [1000, 1030, 1100, 1150, 1250, 1460]) {
      await app.evaluate(
        ({ BrowserWindow }, width) =>
          BrowserWindow.getAllWindows()[0].setSize(
            width,
            width === 1460 ? 940 : 720,
          ),
        width,
      );
      await p.waitForTimeout(100);
      const fit = await p.locator(".quick").evaluate((el) => {
        const box = el.getBoundingClientRect();
        return [...el.children].every((c) => {
          const r = c.getBoundingClientRect();
          return (
            r.left >= box.left &&
            r.right <= box.right &&
            r.top >= box.top &&
            r.bottom <= box.bottom &&
            c.scrollWidth <= c.clientWidth + 1
          );
        });
      });
      assert.ok(fit, "Ctrl K overflow at " + width);
    }
    await p.locator(".crumb button").first().click();
    await p
      .locator("article")
      .getByRole("button", { name: "Auth type" })
      .click();
    await p.getByRole("option", { name: "Basic Auth" }).click();
    let user = p.locator('article input[aria-label="Username"]');
    await user.pressSequentially("{{");
    await p.locator(".suggest").getByText("$guid", { exact: true }).waitFor();
    await p.keyboard.press("Escape");
    assert.equal(await user.isVisible(), true);
    await user.fill("{{guid");
    await p.keyboard.press("Enter");
    assert.equal(await user.inputValue(), "{{$guid}}");
    await user.fill("{{relayLocalUser");
    await p.keyboard.press("Enter");
    await click("Variable scope");
    await p.getByRole("option", { name: /Collection · My collection/ }).click();
    await p.getByLabel("Initial value").fill("demo");
    await p.locator(".confirmBox .primary").click();
    await p.waitForFunction(
      () =>
        document.querySelector('article input[aria-label="Username"]')
          ?.value === "{{relayLocalUser}}",
    );
    await user.fill("{{relayLocal");
    await p.locator(".suggest").getByText("Collection").waitFor();
    await p.keyboard.press("Tab");
    assert.equal(await user.inputValue(), "{{relayLocalUser}}");
    await p.keyboard.press("Control+s");
    await click("Done");
    await click("Authorization");
    await click("Auth type");
    await p.getByRole("option", { name: "Basic Auth" }).click();
    await p.getByLabel("Password", { exact: true }).fill("test");
    await click("Show Password");
    assert.equal(
      await p.getByLabel("Password", { exact: true }).getAttribute("type"),
      "text",
    );
    await click("Hide Password");
    await click("Auth type");
    await p.getByRole("option", { name: "Bearer Token" }).click();
    await click("Auth type");
    await p.getByRole("option", { name: "Basic Auth" }).click();
    assert.equal(
      await p.getByLabel("Password", { exact: true }).inputValue(),
      "test",
    );
    assert.equal(
      await p.getByLabel("Password", { exact: true }).getAttribute("type"),
      "password",
    );
    await p.screenshot({ animations: "disabled", path: ".smoke/auth.png" });
    await click("Auth type");
    await p.waitForTimeout(200);
    await p.screenshot({ animations: "disabled", path: ".smoke/drop.png" });
    await p.keyboard.press("Escape");
    await click("Import");
    await p.screenshot({ animations: "disabled", path: ".smoke/import.png" });
    await p.locator("textarea").fill(JSON.stringify(doc));
    await click("Import JSON");
    await click("Import items");
    await click("Runner");
    await p.locator(".runConfig .drop:visible").last().click();
    await p.getByRole("option", { name: "Development", exact: true }).click();
    assert.ok(await p.locator("article.Runner").isVisible());
    await p.locator("input[type=file]").setInputFiles({
      name: "rows.csv",
      mimeType: "text/csv",
      buffer: Buffer.from("input\n42\n76"),
    });
    await p.waitForSelector("td");
    await click("Type for input");
    await p.getByRole("option", { name: "Number", exact: true }).click();
    await click("Edit input row 2");
    await p.getByLabel("input row 2", { exact: true }).fill("076");
    await p.keyboard.press("Enter");
    await p.screenshot({ animations: "disabled", path: ".smoke/runner.png" });
    await click("Run collection");
    await p.getByText("Results · 4 requests · 0 failed").waitFor();
    assert.match(await p.locator("article").innerText(), /orders\/76/);
    await click("Statistics");
    await p.locator(".runSummary").filter({ hasText: /P95/ }).first().waitFor();
    await click("Requests");
    const results = p.getByLabel("Search run results");
    await results.fill("orders/76");
    assert.equal(await p.locator("article .entry").count(), 1);
    await results.fill("");
    await p.screenshot({ animations: "disabled", path: ".smoke/results.png" });
    await p.locator("article .entry").last().click();
    await p.screenshot({ animations: "disabled", path: ".smoke/preview.png" });
    await p.getByText("Orders", { exact: true }).first().click();
    await click("Send");
    await p.waitForSelector(".output .cm-content");
    await p.waitForTimeout(500);
    await p
      .locator(".response .tabs button")
      .filter({ hasText: "Headers" })
      .click();
    await p.getByText(/Sent headers ·/).waitFor();
    await p.getByLabel("Filter headers").fill("set-cookie");
    assert.equal(await p.locator(".headerInfo tbody tr").count(), 1);
    assert.ok(
      !(await p.locator(".headerInfo").innerText()).includes("demo=yes"),
    );
    await click("Details");
    await p
      .locator(".output")
      .getByText(/bodyBytes/)
      .first()
      .waitFor();
    await click("Timing");
    await p.getByText("Wait for first byte").waitFor();
    await p.locator(".tabs").getByText("Body", { exact: true }).last().click();
    await p.getByLabel("Response view").click();
    await p.getByRole("option", { name: "Hex", exact: true }).click();
    await p.locator(".output").filter({ hasText: "00000000" }).waitFor();
    await p.getByLabel("Response view").click();
    await p.getByRole("option", { name: "Tree", exact: true }).click();
    await p.evaluate(() => {
      Object.defineProperty(navigator.clipboard, "writeText", {
        value: async (s) => (window.clipTest = s),
        configurable: true,
      });
    });
    await p
      .locator(".jsonNode>.bar")
      .filter({ hasText: "status" })
      .getByLabel("Copy property path")
      .click();
    assert.equal(await p.evaluate(() => window.clipTest), "$.status");
    console.log(await p.locator(".bottom").innerText());
    await app.close();
    await start();
    await click("History");
    assert.equal(await p.locator(".entry").count(), 5);
    await click("Filters");
    await p.getByLabel("Body filter").fill("orders/42");
    await p.waitForFunction(
      () => document.querySelectorAll(".entry").length === 1,
    );
    assert.match(await p.locator(".entry").innerText(), /orders\/42/);
    await click("Clear filters");
    await click("Filters");
    await p.waitForFunction(
      () => document.querySelectorAll(".entry").length === 5,
    );
    await p.locator(".entry").first().click();
    await p.waitForSelector(".output .cm-content");
    await app.evaluate(({ BrowserWindow }) =>
      BrowserWindow.getAllWindows()[0].setSize(1030, 720),
    );
    await p.waitForTimeout(350);
    await p.screenshot({ animations: "disabled", path: ".smoke/small.png" });
    await click("Light theme");
    await p.waitForTimeout(300);
    await p.screenshot({ animations: "disabled", path: ".smoke/light.png" });
    await click("Dark theme");
    await p.locator(".record input").nth(1).check();
    await p.locator(".record input").nth(2).check();
    await click("Compare (2/2)");
    await p.waitForSelector(".changed");
    await p.screenshot({
      animations: "disabled",
      path: ".smoke/comparison.png",
    });
    await p.keyboard.press("Escape");
    await click("Import");
    await p
      .locator("textarea")
      .fill("curl http://127.0.0.1:" + server.address().port + "/imported");
    await click("Import cURL");
    await p.waitForFunction(() =>
      document
        .querySelector('[aria-label="Request URL"]')
        ?.value?.endsWith("/imported"),
    );
    await click("Send");
    await p.waitForSelector(".output .cm-content");
    assert.match(await p.locator(".output").innerText(), /imported/);
    await click("Scripts");
    await click("Post-response");
    await click("Insert snippet");
    await p.getByRole("option", { name: "Status is 200" }).click();
    await click("Send");
    await p.waitForSelector(".output .cm-content");
    await p
      .locator(".response .tabs button")
      .filter({ hasText: "Tests" })
      .click();
    await p.waitForFunction(() =>
      document.querySelector(".output")?.innerText.includes("PASS"),
    );
    await click("Preferences");
    await click("Network");
    await p.screenshot({ animations: "disabled", path: ".smoke/settings.png" });
    await click("Close");
    await click("Runner");
    await p.locator("input[type=file]").setInputFiles({
      name: "data.json",
      mimeType: "application/json",
      buffer: Buffer.from('[{"input":"a"},{"input":"b"}]'),
    });
    await p.waitForSelector("td");
    await p.screenshot({
      animations: "disabled",
      path: ".smoke/runner-small.png",
    });
    const bounded = await p.locator("article.Runner").evaluate((el) => {
      const box = el.getBoundingClientRect();
      return [
        ...el.querySelectorAll("button,.button,input:not([hidden])"),
      ].every((node) => {
        const r = node.getBoundingClientRect();
        return (
          !r.width ||
          (r.left >= box.left &&
            r.right <= box.right &&
            r.top >= box.top &&
            r.bottom <= box.bottom)
        );
      });
    });
    assert.ok(bounded, "Runner control clipped at 1030 x 720");
    await p.keyboard.press("Escape");
    await click("Cookies");
    await p.waitForSelector(".cookieItem");
    await p.screenshot({ animations: "disabled", path: ".smoke/cookies.png" });
    await click("Close");
    await click("Environments");
    await p
      .locator("aside .wide")
      .filter({ hasText: "Development" })
      .first()
      .click();
    await p.waitForSelector("article .pairs");
    await p.screenshot({
      animations: "disabled",
      path: ".smoke/variables.png",
    });
    await click("Done");
    await p.keyboard.press("Control+k");
    await p.waitForSelector(".Quick-search");
    await p.keyboard.press("Escape");
    await click("Collections");
    await p
      .locator(".tree")
      .filter({ hasText: "Customer API" })
      .first()
      .click({ button: "right" });
    await click("Edit settings");
    await p
      .locator("article")
      .getByRole("button", { name: "Auth type" })
      .click();
    await p.getByRole("option", { name: "Basic Auth" }).click();
    user = p.locator('article input[aria-label="Username"]');
    await user.fill("{{base");
    await p.locator(".suggest").getByText("Environment").first().waitFor();
    await p.keyboard.press("Tab");
    assert.equal(await user.inputValue(), "{{baseUrl}}");
    await user.fill("");
    await p
      .locator("article")
      .getByRole("button", { name: "Auth type" })
      .click();
    await p.getByRole("option", { name: "No Auth", exact: true }).click();
    await p.screenshot({
      animations: "disabled",
      path: ".smoke/collection.png",
    });
    await click("Done");
    await p.keyboard.press("Control+t");
    await p
      .getByLabel("Request URL", { exact: true })
      .fill("http://127.0.0.1:" + server.address().port + "/utf8");
    await click("HTTP method");
    await p.getByRole("option", { name: "POST", exact: true }).click();
    await p
      .locator(".request .tabs")
      .getByText("Body", { exact: true })
      .click();
    await p.locator(".editor").getByText("Raw", { exact: true }).click();
    await p.locator(".editor .drop").click();
    await p.getByRole("option", { name: "json", exact: true }).click();
    const content =
      '{"pedido":"Málaga ñ á é 👋 東京 e\u0301","id":9223372036854775807}';
    const code = p.locator(".editor .cm-content");
    await code.click();
    await p.keyboard.insertText(content);
    await click("Send");
    await p.waitForSelector(".output .cm-content");
    assert.equal(received.at(-1).method, "POST");
    assert.deepEqual(received.at(-1).body, Buffer.from(content));
    assert.equal(
      received.at(-1).headers["content-length"],
      String(Buffer.byteLength(content)),
    );
    await click("Beautify");
    assert.match(await code.innerText(), /9223372036854775807/);
    const count = received.length;
    await code.click();
    await p.keyboard.press("Control+a");
    await p.keyboard.insertText('{"invalid":}');
    await click("Send");
    await p.getByText("Check request data", { exact: true }).waitFor();
    await click("Cancel");
    assert.equal(received.length, count);
    console.log(
      "UI POST byte-for-byte UTF-8 and invalid JSON cancellation passed",
    );
    await p.keyboard.press("Control+k");
    await p.waitForSelector(".Quick-search");
    await p.locator(".Quick-search input").fill("Orders");
    await p.keyboard.press("Enter");
    await p.getByLabel("Request URL", { exact: true }).waitFor();
    await click("Runner");
    await p.locator("input[type=file]").setInputFiles({
      name: "invalid.csv",
      mimeType: "text/csv",
      buffer: Buffer.from([0x61, 0x0a, 0xe9]),
    });
    await p.getByText(/could not be decoded/).waitFor();
    assert.ok(
      await p.getByRole("button", { name: "Run collection" }).isDisabled(),
    );
    await p.locator("input[type=file]").setInputFiles({
      name: "data.csv",
      mimeType: "text/csv",
      buffer: Buffer.from("id,id\n1,2"),
    });
    await p.getByText(/Duplicate CSV/).waitFor();
    await p.locator("input[type=file]").setInputFiles({
      name: "data.json",
      mimeType: "application/json",
      buffer: Buffer.from('[{"id":"0001","token":"hidden-test"}]'),
    });
    await p.locator("td").getByText("0001").waitFor();
    assert.ok(!(await p.locator("table").innerText()).includes("hidden-test"));
    await p.keyboard.press("Control+s");
    await p.locator("article.Runner").waitFor({ state: "detached" });
    await p.keyboard.press("Escape");
    await click("Import");
    await p.locator("input[type=file]").setInputFiles({
      name: "env.json",
      mimeType: "application/json",
      buffer: Buffer.from(
        "\uFEFF" +
          JSON.stringify({
            name: "España 東京",
            values: [{ key: "test", type: "secret", value: "café 🍵" }],
          }),
      ),
    });
    await click("Import items");
    await p.locator(".environment").getByText("España 東京").waitFor();
    await click("Edit environment");
    await click("Show value");
    assert.equal(
      await p.locator("article .pair input[aria-label=value]").inputValue(),
      "café 🍵",
    );
    await click("Hide value");
    await click("Done");
    // This case requires inherited collection auth. New tabs are standalone.
    await click("Collections");
    const customerCollection = p
      .locator("aside .tree")
      .filter({ hasText: "Customer API" })
      .first();
    await customerCollection.click({ button: "right" });
    await p
      .locator(".context")
      .getByRole("button", { name: "Add request", exact: true })
      .click();
    const url = p.getByLabel("Request URL", { exact: true });
    const original = "http://127.0.0.1:" + server.address().port + "/saved";
    await url.fill(original);
    await p.locator(".crumb button").first().click();
    await p
      .locator("article")
      .getByRole("button", { name: "Auth type" })
      .click();
    await p.getByRole("option", { name: "Basic Auth" }).click();
    await p.locator('article input[aria-label="Username"]').fill("demo");
    const password = p.locator('article input[aria-label="Password"]');
    await password.press("Control+Space");
    await p.locator(".suggest").getByText("test", { exact: true }).click();
    assert.equal(await password.inputValue(), "{{test}}");
    await password.hover();
    await p
      .locator(".varPeek")
      .getByText("Environment", { exact: true })
      .waitFor();
    assert.ok(!(await p.locator(".varPeek").innerText()).includes("café"));
    await p.mouse.move(1, 1);
    assert.equal(await password.getAttribute("type"), "password");
    await click("Done");
    await p.keyboard.press("Control+s");
    await p.getByLabel("Save name").fill("Saved Unicode ñ");
    await p.locator("article .primary").click();
    await p.locator(".tab.current").getByText("Saved Unicode ñ").waitFor();
    assert.equal(await p.locator(".tab.current .unsaved").count(), 0);
    await url.fill(original + "/draft");
    await p.waitForSelector(".tab.current .unsaved");
    await click("Send");
    await p.waitForSelector(".output .cm-content");
    assert.equal(received.at(-1).url, "/saved/draft");
    assert.equal(
      received.at(-1).headers.authorization,
      "Basic " + Buffer.from("demo:café 🍵").toString("base64"),
    );
    await click("Runner");
    await p
      .locator("article")
      .getByRole("button", { name: "Clear", exact: true })
      .click();
    await p
      .locator("article .step")
      .filter({ hasText: "Saved Unicode ñ" })
      .locator('input[type="checkbox"]')
      .check();
    await click("Run collection");
    await p.getByText("Results · 1 requests · 0 failed").waitFor();
    assert.equal(received.at(-1).url, "/saved");
    await p.keyboard.press("Escape");
    await app.close();
    await start();
    const restored = p.getByLabel("Request URL", { exact: true });
    assert.equal(await restored.inputValue(), original + "/draft");
    await p.keyboard.press("Control+w");
    await click("Cancel");
    await p.keyboard.press("Control+w");
    await click("Discard");
    await p.keyboard.press("Control+Shift+t");
    await p.locator(".tab.current").getByText("Saved Unicode ñ").waitFor();
    assert.equal(await restored.inputValue(), original);
    await restored.fill(original + "/update");
    await p.keyboard.press("Control+s");
    await p.waitForSelector(".tab.current .unsaved", { state: "detached" });
    await p.keyboard.press("Control+Shift+s");
    await p.locator("article .primary").click();
    await p.locator(".tab.current").getByText("Saved Unicode ñ copy").waitFor();
    await p.keyboard.press("Control+d");
    await p.waitForSelector(".tab.current .unsaved");
    await p.keyboard.press("Control+w");
    await click("Discard");
    await click("Import");
    await p.locator("textarea").fill(
      JSON.stringify({
        info: { name: "Step test" },
        item: Array.from({ length: 200 }, (_, i) => ({
          name: "Example " + (i + 1),
          request: { method: "GET", url: original },
        })),
      }),
    );
    await click("Import JSON");
    await click("Import items");
    await click("Runner");
    assert.equal(await p.locator(".order .step").count(), 150);
    await p.getByPlaceholder("Find a request").fill("Example 200");
    await click("Move up Example 200");
    await p.getByPlaceholder("Find a request").fill("");
    await p.getByText(/Show more requests/).click();
    assert.equal(
      await p.locator(".order .step strong").nth(198).innerText(),
      "Example 200",
    );
    await p.keyboard.press("Escape");
    await click("Import");
    await p.locator("textarea").fill(
      JSON.stringify({
        info: { name: "Retry suite" },
        item: [
          {
            name: "Retry target",
            request: { method: "GET", url: original + "/{{id}}" },
          },
        ],
      }),
    );
    await click("Import JSON");
    await click("Import items");
    await click("Runner");
    await p.locator("input[type=file]").setInputFiles({
      name: "repeat.csv",
      mimeType: "text/csv",
      buffer: Buffer.from("id\\n1\\n2\\n3".replaceAll("\\n", "\n")),
    });
    await p.waitForSelector("td");
    await click("Run collection");
    await p.getByText("Results · 3 requests · 1 failed").waitFor();
    await p.evaluate(() => {
      window.oldClick = HTMLAnchorElement.prototype.click;
      window.oldURL = URL.createObjectURL;
      URL.createObjectURL = (blob) => {
        window.failedFile = blob.text();
        return "blob:test";
      };
      HTMLAnchorElement.prototype.click = () => {};
    });
    await click("Export failed data");
    await p.locator(".confirmBox .primary").click();
    await p.waitForFunction(() => !!window.failedFile);
    const failed = await p.evaluate(async () => {
      URL.createObjectURL = window.oldURL;
      HTMLAnchorElement.prototype.click = window.oldClick;
      return JSON.parse(await window.failedFile);
    });
    assert.equal(failed.length, 1);
    assert.equal(String(failed[0].id), "2");
    const beforeRetry = received.length;
    await click("Retry failed");
    await p.locator(".confirmBox .primary").click();
    await p.getByText("Results · 1 requests · 0 failed").waitFor();
    assert.equal(received.length, beforeRetry + 1);
    assert.equal(received.at(-1).url, "/saved/2");
    await p.keyboard.press("Escape");
    await p.keyboard.press("Control+t");
    await p
      .getByLabel("Request URL", { exact: true })
      .fill(original + "/oauth");
    await click("Authorization");
    await click("Auth type");
    await p.getByRole("option", { name: "OAuth 2.0" }).click();
    await p.getByLabel("Client ID", { exact: true }).fill("relay-client");
    await p
      .getByLabel("Token URL", { exact: true })
      .fill("http://127.0.0.1:" + server.address().port + "/token");
    await click("Get token");
    await p.getByLabel("Saved tokens", { exact: true }).waitFor();
    await p.waitForTimeout(1100);
    await click("Send");
    await p.waitForSelector(".output .cm-content");
    assert.equal(received.at(-1).headers.authorization, "Bearer updated");
    assert.equal(
      await p.locator('input[aria-label="Refresh token"]').inputValue(),
      "next-id",
    );
    await p
      .getByLabel("Revocation URL", { exact: true })
      .fill("http://127.0.0.1:" + server.address().port + "/revoke");
    await click("Revoke tokens");
    await p.locator(".confirmBox .primary").click();
    await p
      .getByText(/Refresh token revoked\./)
      .first()
      .waitFor();
    assert.equal(
      await p.locator('input[aria-label="Refresh token"]').inputValue(),
      "",
    );
    const countPartial = received.length;
    await click("Send");
    await p
      .getByText(/Access token revocation pending/)
      .first()
      .waitFor();
    assert.equal(received.length, countPartial);
    await click("Revoke tokens");
    await p.locator(".confirmBox .primary").click();
    await p
      .getByLabel("Saved tokens", { exact: true })
      .waitFor({ state: "detached" });
    assert.deepEqual(
      received
        .filter((x) => x.url === "/revoke")
        .map((x) => new URLSearchParams(x.body.toString()).get("token")),
      ["next-id", "updated", "updated"],
    );
    await click("Send");
    await p
      .getByText(/OAuth token missing/)
      .first()
      .waitFor();
    await click("Get token");
    await p.getByLabel("Saved tokens", { exact: true }).waitFor();
    const beforeLogout = received.length;
    await click("Sign out locally");
    await p.locator(".confirmBox .primary").click();
    await p
      .getByLabel("Saved tokens", { exact: true })
      .waitFor({ state: "detached" });
    assert.equal(received.length, beforeLogout);
    await click("Get token");
    await p.getByLabel("Saved tokens", { exact: true }).waitFor();
    await p.locator(".environment .drop").click();
    await p.getByRole("option", { name: "Development", exact: true }).click();
    const requestsBefore = received.length;
    await click("Send");
    await p.getByText(/Token issued for another environment/).waitFor();
    assert.equal(received.length, requestsBefore);

    await click("Import");
    await p.locator("textarea").fill(
      JSON.stringify({
        info: { name: "Visual test" },
        item: [
          {
            name: "Chart",
            request: {
              method: "GET",
              url: original + "/chart",
              header: [{ key: "X-Relay", value: "{{vault:sample}}" }],
            },
            event: [
              {
                listen: "test",
                script: {
                  exec: [
                    'const helper=pm.require("@local/helpers"); pm.expect(helper.readId(pm.response)).to.equal("chart")',
                    'await pm.sendRequest(pm.request.url.toString()+"/extra")',
                    'pm.visualizer.set("<h2>{{title}}</h2><table>{{#each rows}}<tr><td>{{name}}</td></tr>{{/each}}</table>", {title:"Visual output",rows:[{name:"Málaga"}]})',
                  ],
                },
              },
            ],
          },
        ],
      }),
    );
    await click("Import JSON");
    await click("Import items");
    await p.locator(".crumb button").first().click();
    await click("Packages");
    await click("Add module");
    await p
      .getByText('pm.require("@local/helpers")', { exact: true })
      .waitFor();
    await click("Vault");
    await click("Add secret");
    await p.locator("article .pair input[aria-label=key]").fill("sample");
    await p.locator("article .pair input[aria-label=value]").fill("testvalue");
    await click("Done");
    await click("Send");
    await click("Visualize");
    await p
      .locator(".output")
      .getByText("Visual output", { exact: true })
      .waitFor();
    assert.equal(await p.locator(".output td").innerText(), "Málaga");
    assert.equal(received.at(-2).headers["x-relay"], "testvalue");
    assert.equal(received.at(-1).url, "/saved/chart/extra");
    await p.locator('[aria-label="Exchange"]').click();
    await p.getByRole("option", { name: /Script 1/ }).click();
    await p
      .locator(".output")
      .filter({ hasText: "/saved/chart/extra" })
      .waitFor();
    const beforeStale = received.length;
    await click("Import");
    await p.locator("textarea").fill(
      JSON.stringify({
        info: { name: "Detached OAuth snapshot" },
        item: [
          {
            name: "Old profile",
            request: {
              url: original + "/stale",
              method: "GET",
              auth: {
                type: "oauth2",
                oauth2: [
                  { key: "relayTokenId", value: "no-longer-saved" },
                  { key: "accessToken", value: "old-value" },
                ],
              },
            },
          },
        ],
      }),
    );
    await click("Import JSON");
    await click("Import items");
    await click("Send");
    await p
      .getByText(/OAuth profile unavailable/)
      .first()
      .waitFor();
    assert.equal(received.length, beforeStale);
    assert.deepEqual(exceptions, []);
    console.log("Smoke passed");
  } catch (e) {
    console.error(e);
    console.log(await p?.locator("body").innerText({ timeout: 1000 }));
    process.exitCode = 1;
  } finally {
    await app?.close();
    server.close();
  }
}
test();
