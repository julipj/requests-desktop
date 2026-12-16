const desktop = require("./desktop-check.cjs"),
  assert = require("node:assert/strict");
desktop(
  async (p, click, app) => {
    p.setDefaultTimeout(9500);
    const errors = [];
    p.on("pageerror", (e) => errors.push(e.message));
    const snap = async (n) => {
      await p.waitForTimeout(150);
      await p.screenshot({ path: ".smoke/polish-" + n + ".png" });
    };
    const size = (w, h) =>
      app.evaluate(
        ({ BrowserWindow }, [w, h]) =>
          BrowserWindow.getAllWindows()[0].setSize(w, h),
        [w, h],
      );
    try {
      await click("Requests");
      await click("Find open tab");
      await p.getByLabel("Filter open tabs").fill("Create record");
      await snap("tabs");
      await p.getByLabel("Filter open tabs").press("Enter");
      await p.locator(".tab.current").getByText("Create record").waitFor();
      await p
        .locator(".request .tabs button")
        .filter({ hasText: "Params" })
        .click();
      await p.getByLabel("Resize key column").press("ArrowRight");
      assert.equal(
        await p.evaluate(
          () => JSON.parse(localStorage.getItem("layout:parameters"))[0],
        ),
        182,
      );
      await click("Environments");
      await click("New folder");
      await p.getByLabel("Folder name", { exact: true }).fill("Clients");
      await click("Create folder");
      await p.getByLabel("Color folder Clients").click();
      await click("Blue group color");
      await p
        .locator(".dirRow:not(.dirLegend)")
        .first()
        .dragTo(p.locator(".folderGroup").first());
      await p
        .locator(".folderGroup")
        .first()
        .getByText("1", { exact: true })
        .waitFor();
      await snap("folders");
      await p.locator(".folderGroup button").first().click();
      await click("Requests");
      await click("Environments");
      assert.equal(
        await p
          .locator(".folderGroup button")
          .first()
          .getAttribute("aria-expanded"),
        "false",
      );
      await click("Requests");
      await click("Active environment");
      await p
        .getByRole("option", { name: "Production · Madrid", exact: true })
        .click();
      await p.locator(".prodFlag").waitFor();
      await click("Light theme");
      await click("Authorization");
      await click("Auth type");
      await p.getByRole("option", { name: "JWT Bearer" }).click();
      await snap("jwt");
      await click("Runners");
      const runner = "GET → POST · Inherited auth";
      await click("Favorite runner " + runner);
      assert.match(
        await p.locator("aside button.wide").first().innerText(),
        /Inherited auth/,
      );
      await click(runner);
      await click("Preview Send transformed ID");
      await p.getByText("Earlier script", { exact: true }).waitFor();
      await snap("runner");
      await click("Enter full screen");
      await snap("wide");
      await p.keyboard.press("Escape");
      await click("Run collection");
      await p
        .getByText("Results · 2 requests · 0 failed")
        .waitFor({ timeout: 30000 });
      await p.getByLabel("Sent bodies").check();
      await p.getByLabel("Search run results").fill("processed-0042");
      await p.locator(".entry.runLine").first().waitFor();
      assert.equal(await p.locator(".entry.runLine").count(), 1);
      await snap("search");
      await p.evaluate(() => {
        URL.createObjectURL = (b) => {
          window.data = b.text();
          return "blob:test";
        };
        HTMLAnchorElement.prototype.click = () => {};
      });
      await click("Export results");
      await click("Continue");
      await p.waitForFunction(() => !!window.data);
      const exported = JSON.parse(await p.evaluate(() => window.data));
      assert.equal(exported.length, 1);
      assert.match(exported[0].sent.body.raw, /processed-0042/);

      await p.locator(".entry.runLine").first().click();
      await click("Changes");
      await p.locator(".sentDiff ins").last().waitFor();
      assert.match(await p.locator(".sentDiff").innerText(), /processed/);
      await snap("diff");
      await click("History");
      await p.locator("aside .entry").first().click({ button: "right" });
      await p.locator(".context").getByText("Copy sent as cURL").click();
      await p.locator(".confirmBox").waitFor();
      await click("Cancel");
      await click("Back to editor");
      await size(1030, 720);
      await snap("compact");
      assert.deepEqual(errors, []);
      console.log("Polish checks passed");
    } catch (e) {
      console.error(errors);
      await snap("error");
      throw e;
    }
  },
  ["--demo"],
).catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
