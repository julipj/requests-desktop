const desktop = require("./desktop-check.cjs"),
  assert = require("node:assert/strict");
desktop(
  async (p, click, app) => {
    const errors = [];
    p.on("pageerror", (e) => errors.push(e.message));
    p.setDefaultTimeout(6000);
    const b = (name) => p.getByRole("button", { name, exact: true }).first();
    const snap = async (name) => {
      await p.waitForTimeout(240);
      await p.screenshot({ path: ".smoke/review-" + name + ".png" });
    };
    try {
      await click("Requests");
      const active = b("Active environment");
      await active.click({ button: "right" });
      async function exportJSON() {
        await p.evaluate(() => {
          window.lastDownload = null;
          URL.createObjectURL = (blob) => {
            window.lastDownload = blob.text().then(JSON.parse);
            return "blob:test";
          };
          HTMLAnchorElement.prototype.click = () => {};
        });
        await click("Export with values");
        await click("Continue");
        await p.waitForFunction(() => !!window.lastDownload);
        return p.evaluate(() => window.lastDownload);
      }
      const before = await exportJSON();
      await click("Teal environment color");
      assert.deepEqual(await exportJSON(), before);
      await click("Done");
      await active.locator(".envDot").waitFor();
      await active.click();
      await p
        .getByRole("option", { name: "QA · Madrid", exact: true })
        .click({ button: "right" });
      assert.equal(
        await p.locator("article .objectName input").first().inputValue(),
        "QA · Madrid",
      );
      await click("Done");
      const target = p.locator(".url mark").first();
      async function preview() {
        const box = await target.boundingBox();
        await p.mouse.move(box.x + 10, box.y + 6);
        await p.locator(".varPeek").waitFor();
      }
      await preview();
      await snap("peek");
      const edit = p.locator(".varPeek input");
      const pos = await edit.boundingBox();
      await p.mouse.move(pos.x + 9, pos.y + 9, { steps: 25 });
      await edit.click();
      const base = await edit.inputValue();
      await edit.fill(base + "/inline");
      await edit.press("Enter");
      await preview();
      assert.equal(await edit.inputValue(), base + "/inline");
      await edit.fill(base);
      await edit.press("Enter");
      await preview();
      await click("Open environment");
      await p.waitForFunction(
        () => document.activeElement?.value === "baseUrl",
      );
      await click("Done");
      await p
        .locator(".tabList")
        .getByText("Create record", { exact: true })
        .click();
      await p
        .locator(".request .tabs button")
        .filter({ hasText: "Body" })
        .click();
      await click("Beautify");
      await click("Send");
      await p.locator(".output .cm-content").waitFor({ timeout: 30000 });
      await snap("post");
      await p
        .locator(".response .tabs button")
        .filter({ hasText: "Headers" })
        .click();
      await p.getByRole("button", { name: /^Copy x-resource-id$/i }).waitFor();
      await snap("headers");
      await p
        .getByRole("button", { name: /^Save x-resource-id as variable$/i })
        .click();
      assert.equal(await p.getByLabel("Initial value").inputValue(), "0042");
      await click("Cancel");
      for (const name of ["First", "Second"]) {
        await click("Save response");
        await p.getByLabel("Response name").fill(name);
        await p.locator(".confirmBox .primary").click();
      }
      await click("Saved responses · 2");
      await click("201 · First");
      await click("Saved responses for Create record");
      await p.locator(".savedLine").filter({ hasText: "Second" }).click();
      await p.locator(".output .cm-content").waitFor();
      assert.match(await p.locator(".responseTitle").innerText(), /\d+ B/);
      await click("Light theme");
      await snap("light");
      await p.reload();
      await click("Requests");
      await active.locator(".envDot").waitFor();
      await click("Saved responses · 2");
      const state = await p.evaluate(() => window.relay.load());
      const w = state.spaces[0];
      assert.equal(
        w.envs.some((x) => x.color !== undefined),
        false,
      );
      assert.equal(state.envColors[w.env], "#1ca599");
      assert.deepEqual(errors, []);
      console.log(
        "Review passed: environment colors, right-click, pointer travel, inline edit, definition, POST headers, two named responses and persistence.",
      );
    } catch (e) {
      await snap("error");
      console.log(errors, (await p.locator("body").innerText()).slice(-430));
      throw e;
    }
  },
  ["--demo"],
).catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
