const desktop = require("./desktop-check.cjs"),
  assert = require("node:assert/strict");
desktop(
  async (p, click) => {
    p.setDefaultTimeout(7000);
    const errors = [];
    p.on("pageerror", (e) => errors.push(e.message));
    const count = () =>
      p.evaluate(
        async () =>
          ((await window.relay.load()).spaces[0].standalone || []).length,
      );
    const flash = async (key) => {
      await p.evaluate(() => document.activeElement?.blur());
      await p.keyboard.press(key);
      await p.waitForTimeout(140);
    };
    const drop = async (name, body) =>
      p.evaluate(
        ({ name, body }) => {
          const dataTransfer = new DataTransfer();
          dataTransfer.items.add(new File([body], name));
          document.body.dispatchEvent(
            new DragEvent("drop", {
              dataTransfer,
              bubbles: true,
              cancelable: true,
            }),
          );
        },
        { name, body },
      );
    try {
      await click("Requests");
      const n = await count();
      await p.locator("aside .heading strong").click({ button: "right" });
      await p.locator(".context button").first().waitFor();
      await p.keyboard.press("ArrowDown");
      await p.keyboard.press("ArrowUp");
      await p.keyboard.press("Enter");
      assert.equal(await count(), n + 1);
      await flash("Control+z");
      assert.equal(await count(), n);
      await flash("Control+y");
      assert.equal(await count(), n + 1);
      await p.evaluate(() => {
        const clipboardData = new DataTransfer();
        clipboardData.setData(
          "text/plain",
          "curl https://example.invalid/path",
        );
        document.body.dispatchEvent(
          new ClipboardEvent("paste", {
            clipboardData,
            bubbles: true,
            cancelable: true,
          }),
        );
      });
      await p.waitForFunction(() =>
        document
          .querySelector('[aria-label="Request URL"]')
          ?.value?.includes("example.invalid"),
      );
      assert.equal(await count(), n + 2);
      await p
        .getByLabel("Request URL", { exact: true })
        .fill("https://{{missingCandidate}}/v1");
      await p
        .getByText(/1 unresolved/)
        .first()
        .click();
      await p.getByText("Missing missingCandidate", { exact: true }).waitFor();
      await p
        .locator(".tabList")
        .getByText("Get profile", { exact: true })
        .click();
      await p.evaluate(async () => {
        const data = await window.relay.load(),
          w = data.spaces[0];
        function visit(items) {
          for (const x of items) {
            if (x.id === w.active && x.request) {
              x.response = [1, 2].map((n) => ({
                name: "Sample " + n,
                code: 200,
                body: JSON.stringify({ number: n }),
                header: [{ key: "Sample", value: String(n) }],
                originalRequest: x.request,
              }));
            } else if (x.item) visit(x.item);
          }
        }
        visit(w.collections);
        await window.relay.save(data);
      });
      await p.reload();
      await click("Requests");
      await p.locator(".savedExamples").click();
      await click("Compare examples");
      await p.getByText("Sample 1", { exact: true }).waitFor();
      await p.getByText("Sample 2", { exact: true }).waitFor();
      await flash("Escape");
      await click("Runner");
      await p
        .locator("article.Runner input[type=file]")
        .waitFor({ state: "attached" });
      await drop(
        "list.csv",
        "place,token\n" +
          Array.from(
            { length: 302 },
            (_, i) =>
              (i === 301 || i === 0 ? "Madrid" : "Roma") + ",secret" + i,
          ).join("\n"),
      );
      await p.getByLabel("Search data rows").fill("secret10");
      await p.getByText("0–0 of 0").waitFor();
      await p.getByLabel("Search data rows").fill("Madrid");
      await click("Select matches");
      assert.equal(
        await p.getByLabel("Select row 302", { exact: true }).isChecked(),
        true,
      );
      await p.getByLabel("Search data rows").fill("");
      await click("Next rows");
      assert.equal(
        await p.getByLabel("Select row 302", { exact: true }).isChecked(),
        true,
      );
      await click("Clear selection");
      await flash("Escape");
      await drop(
        "staging.json",
        JSON.stringify({
          name: "FromDrop",
          _postman_variable_scope: "environment",
          values: [{ key: "fromDrop", value: "correct", enabled: true }],
        }),
      );
      await click("Import items");
      assert.ok(
        await p.evaluate(async () =>
          (await window.relay.load()).spaces[0].envs.some(
            (x) => x.name === "FromDrop",
          ),
        ),
      );
      assert.deepEqual(errors, []);
      console.log(
        "Keyboard, undo/redo, cURL, unresolved variables, filtered selections and global drops passed",
      );
    } catch (e) {
      console.log(errors, (await p.locator("body").innerText()).slice(-400));
      throw e;
    }
  },
  ["--demo"],
).catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
