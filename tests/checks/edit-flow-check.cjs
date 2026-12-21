const desktop = require("./desktop-check.cjs"),
  assert = require("node:assert/strict");
desktop(
  async (p, click, app) => {
    p.setDefaultTimeout(6200);
    const snap = async (n) => {
      await p.waitForTimeout(210);
      await p.screenshot({ path: ".smoke/work-" + n + ".png" });
    };
    const errors = [];
    p.on("pageerror", (e) => errors.push(e.message));
    const right = (el) => el.click({ button: "right" });
    const node = (n) => p.locator("aside .node").filter({ hasText: n }).first();
    const tab = (n) =>
      p.locator(".tabList .tab").filter({ hasText: n }).first();
    const menu = async () => {
      await right(tab("Get profile"));
      await click("Close other tabs");
    };
    const confirm = async (n) =>
      p
        .locator(".confirmBox")
        .getByRole("button", { name: n, exact: true })
        .click();
    const state = () =>
      p.evaluate(async () => (await window.relay.load()).spaces[0]);
    try {
      await click("Requests");
      await right(node("Customers"));
      await click("Edit settings");
      await snap("settings");
      await click("Done");
      await right(node("Updates"));
      await click("Teal folder color");
      await snap("folder");
      await click("Create folder runner");
      await snap("runner");
      await click("Select all");
      assert.equal(await p.locator(".order .step").count(), 3);
      await app.evaluate(({ BrowserWindow }) =>
        BrowserWindow.getAllWindows()[0].setSize(1030, 720),
      );
      await snap("small");
      assert(
        await p
          .locator("article.Runner")
          .evaluate((el) => el.scrollWidth <= el.clientWidth + 1),
      );
      await click("Save runner");
      const w = await state();
      assert.equal(w.runners.at(-1).order.length, 3);
      assert.equal(w.runners.at(-1).folderId, w.collections[0].item[3].id);
      assert(!JSON.stringify(w.collections).includes("#1ca599"));
      await p
        .locator("aside .wide")
        .filter({ hasText: "Updates run" })
        .first()
        .click();
      await click("Run folder");
      await p
        .getByText("Results · 3 requests · 0 failed")
        .waitFor({ timeout: 30000 });
      await snap("results");
      await p.keyboard.press("Escape");
      await click("Collections");
      await click("Light theme");
      await click("Edit environment");
      assert.equal(
        await p.locator("article .pair input[type=password]").count(),
        2,
      );
      const val = p
        .locator("article .pair")
        .filter({ has: p.locator("input[aria-label=key]") })
        .nth(3)
        .locator("input[aria-label=value]");
      const text = "Madrid 東京 ".repeat(34);
      await val.fill(text);
      await val.click();
      await snap("expand");
      const field = p.locator(".confirmBox textarea");
      assert.equal(await field.inputValue(), text);
      await field.fill(text + "end");
      await confirm("Apply");
      assert.equal(await val.inputValue(), text + "end");
      await snap("variables");
      assert(
        await p
          .locator("article.Variables")
          .evaluate((el) => el.scrollWidth <= el.clientWidth + 1),
      );
      await click("Done");
      await click("Dark theme");
      for (const n of ["Create record", "List records"]) {
        await tab(n).click();
        await p
          .getByLabel("Request URL", { exact: true })
          .fill("http://127.0.0.1/test-" + n.replace(" ", ""));
      }
      await click("New request");
      await click("New request");
      await menu();
      await confirm("Save");
      await confirm("Discard");
      await confirm("Cancel");
      await p.waitForFunction(
        () => document.querySelectorAll(".tabList .tab").length === 3,
      );
      await menu();
      await confirm("Save");
      await p.getByLabel("Save name").fill("Saved fresh");
      await click("Destination");
      await p.getByRole("option", { name: "Customers", exact: true }).click();
      await p.locator("article footer .primary").click();
      await confirm("Discard");
      await p.waitForFunction(
        () => document.querySelectorAll(".tabList .tab").length === 1,
      );
      const result = await state();
      assert.equal(result.tabs.length, 1);
      assert.equal(result.active, result.tabs[0]);
      assert(result.collections[0].item.some((x) => x.name === "Saved fresh"));
      assert.deepEqual(errors, []);
      console.log(
        "Passed: folder color and runner scope, long values, tab save/discard/cancel, fresh save.",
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
