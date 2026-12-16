const desktop = require("./desktop-check.cjs"),
  assert = require("node:assert/strict");
desktop(
  async (p, click) => {
    p.on("pageerror", (e) => console.error(e.message));
    const snap = async (n) => {
      await p.waitForTimeout(200);
      await p.screenshot({ path: ".smoke/workspace-" + n + ".png" });
    };
    try {
      await click("Requests");
      await click("Environments");
      await click("New folder");
      await p.getByLabel("Folder name", { exact: true }).fill("Europe");
      await click("Create folder");
      await p
        .getByRole("button", { name: "Move to folder QA · Madrid" })
        .scrollIntoViewIfNeeded();
      await p.waitForTimeout(100);
      await click("Move to folder QA · Madrid");
      await p.getByRole("option", { name: "Europe", exact: true }).click();
      await p.getByLabel("Find environment").fill("Europe");
      await snap("folders");
      assert.equal(await p.locator(".dirRow:not(.dirLegend)").count(), 1);
      await click("Requests");
      await p
        .locator(".tabList")
        .getByText("Create record", { exact: true })
        .click();
      await click("Authorization");
      for (const name of [
        "Basic Auth",
        "API Key",
        "Bearer Token",
        "AWS Signature",
        "Digest Auth",
        "OAuth 2.0",
        "JWT Bearer",
      ]) {
        await click("Auth type");
        await p.getByRole("option", { name, exact: true }).click();
        await snap(name.split(" ")[0]);
        assert(
          await p
            .locator(".authPanel")
            .evaluate((el) => el.scrollWidth <= el.clientWidth + 1),
          name,
        );
      }
      await click("Algorithm");
      await p.getByRole("option", { name: "RS256", exact: true }).click();
      await snap("rsa");
      await p
        .locator(".request .tabs button")
        .filter({ hasText: "Body" })
        .click();
      await p.locator(".editor .cm-content").first().click();
      await p.keyboard.press("Control+a");
      await p.keyboard.insertText('{\n  "test": true,\n}');
      await p.locator(".jsonIssue").waitFor();
      assert.match(
        await p.locator(".jsonIssue").innerText(),
        /Line 3, column 1/,
      );
      await p.locator(".jsonIssue").click();
      await snap("bad");
      await click("Cookies");
      await click("Clear all");
      await p.locator(".confirmBox .primary").click();
      await p.locator(".emptyJar").waitFor();
      await snap("empty");
      await click("Done");
      await click("Collections");
      await p
        .locator(".tree .node")
        .filter({ hasText: "Get profile" })
        .first()
        .click({ button: "right" });
      await click("Move to trash");
      await p.locator("aside .trash").click();
      await snap("trash");
      await click("Delete all");
      await p.locator(".confirmBox .primary").click();
      await p.getByText("Trash is empty").waitFor();
      console.log("Workspace OK");
    } catch (e) {
      await snap("error");
      throw e;
    }
  },
  ["--demo"],
).catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
