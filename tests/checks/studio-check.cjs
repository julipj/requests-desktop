const desktop = require("./desktop-check.cjs"),
  assert = require("node:assert/strict");
desktop(
  async (p, click, app) => {
    const errors = [];
    p.on("pageerror", (e) => errors.push(e.message));
    p.setDefaultTimeout(7500);
    const label = (name) => p.getByLabel(name, { exact: true });
    const snap = async (name) => {
      await p.waitForTimeout(240);
      await p.screenshot({
        path: ".smoke/studio-" + name + ".png",
        animations: "disabled",
      });
    };
    assert.equal(await p.locator(".dirRow:not(.dirLegend)").count(), 36);
    await snap("env");
    await click("Light theme");
    await snap("light");
    await label("Find environment").fill("Madrid");
    assert.equal(await p.locator(".dirRow:not(.dirLegend)").count(), 6);
    await click("Rename QA · Madrid");
    await label("Environment name").fill("Sandbox · Madrid");
    await label("Environment name").press("Enter");
    await click("Activate Sandbox · Madrid");
    await click("Favorite Sandbox · Madrid");
    await click("Duplicate Sandbox · Madrid");
    await label("Environment name").press("Escape");
    assert.equal(await p.locator(".dirRow:not(.dirLegend)").count(), 37);
    await click("Expand navigation");
    await click("Requests");
    await click("Toggle sidebar");
    assert.equal(await p.locator("aside").count(), 0);
    await click("Toggle sidebar");
    await click("Cookies");
    assert.equal(await p.locator(".cookieItem").count(), 24);
    await snap("cookies");
    await click("New cookie");
    await label("Cookie").fill("invalid");
    await click("Add cookie");
    await p.getByRole("alert").waitFor();
    await label("Cookie").fill("example=42; Path=/; HttpOnly");
    await click("Add cookie");
    await p.locator(".cookieItem").filter({ hasText: "example" }).waitFor();
    await click("Close");
    await click("Send");
    await p.locator(".output .cm-content").waitFor();
    await snap("request");
    await click("Dark theme");
    await p
      .locator(".tabList")
      .getByText("Create record", { exact: true })
      .click();
    await p
      .locator(".request .tabs button")
      .filter({ hasText: "Body" })
      .click();
    const cm = p.locator(".editor .cm-content");
    await cm.click();
    await p.keyboard.press("Control+a");
    await p.keyboard.insertText("hello");
    assert.match(await label("Body language").innerText(), /TEXT/);
    await p.keyboard.press("Control+a");
    await p.keyboard.insertText('{"name":"Málaga 東京"}');
    assert.match(await label("Body language").innerText(), /JSON/);
    await click("Send");
    await p.locator(".output .cm-content").waitFor();
    await snap("json");
    assert.match(await p.locator(".output").innerText(), /application\/json/);
    await label("Body language").click();
    await p.getByRole("option", { name: "text", exact: true }).click();
    await cm.click();
    await p.keyboard.press("Control+a");
    await p.keyboard.insertText("{}");
    assert.equal(await label("Body language").innerText(), "TEXT");
    await click("Runners");
    await p
      .locator("aside .wide")
      .filter({ hasText: "Regional checks" })
      .first()
      .click();
    await click("Run collection");
    await p
      .getByText("Results · 18 requests · 0 failed")
      .waitFor({ timeout: 30000 });
    assert.deepEqual(errors, []);
    console.log(
      "Studio passed: environments, navigation, cookies, automatic and manual body formats, HTTP JSON, 18 demo runner calls.",
    );
  },
  ["--demo"],
).catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
