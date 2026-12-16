const { _electron } = require("playwright-core"),
  fs = require("fs"),
  assert = require("node:assert/strict");
async function check() {
  fs.mkdirSync(".smoke", { recursive: true });
  const profile = fs.mkdtempSync(".smoke/volume");
  const app = await _electron.launch({
    args: ["."],
    env: { ...process.env, RELAY_SMOKE: profile },
  });
  try {
    const page = await app.firstWindow();
    await page.waitForSelector(".top");
    const { workspace, newRequest } = await import("../../model.mjs");
    const space = workspace("Volume");
    for (let i = 1; i < 50; i++) {
      const req = newRequest("Load " + i);
      space.collections[0].item.push(req);
      space.tabs.push(req.id);
    }
    await page.evaluate(
      async (w) => window.relay.save({ spaces: [w], active: w.id }),
      space,
    );
    await page.reload();
    await page.waitForSelector(".tab.current");
    assert.equal(await page.locator(".tab").count(), 50);
    await page.locator(".tab").last().locator("button").first().click();
    const start = Date.now();
    for (let i = 0; i < 100; i++) {
      await page.keyboard.press("Control+w");
      await page.waitForFunction(
        () => document.querySelectorAll(".tab").length === 49,
      );
      await page.keyboard.press("Control+Shift+t");
      await page.waitForFunction(
        () => document.querySelectorAll(".tab").length === 50,
      );
    }
    console.log(
      "50 tabs and 100 close/reopen cycles",
      Date.now() - start,
      "ms",
    );
    await page.evaluate(async () => {
      const state = await window.relay.load(),
        w = state.spaces[0];
      w.history = Array.from({ length: 50000 }, (_, i) => ({
        key: String(i),
        time: Date.now() - i * 1000,
        method: "GET",
        code: 200,
        url: "http://127.0.0.1/test/" + i,
        name: "Example " + i,
        ms: 10,
        bytes: 12,
      }));
      await window.relay.save(state);
    });
    await page.evaluate(async () => {
      const state = await window.relay.load(),
        workspace = state.spaces[0].id;
      const entry = {
        key: "interrupted",
        method: "GET",
        code: 200,
        url: "http://127.0.0.1/demo",
        name: "Uncheckpointed result",
        time: Date.now(),
        ms: 42,
      };
      await window.relay.record(entry.key, { workspace, body: "test" }, entry);
    });
    const time = Date.now();
    await page.reload();
    await page.getByRole("button", { name: "History", exact: true }).click();
    await page.waitForSelector(".record");
    assert.equal(await page.locator(".record").count(), 100);
    await page.getByText("Uncheckpointed result").waitFor();
    const counts = await page.evaluate(async () => {
      const state = await window.relay.load();
      await window.relay.save(state);
      const reloaded = await window.relay.load();
      return [
        reloaded.spaces[0].history.length,
        (await window.relay.detail("interrupted")).body,
      ];
    });
    assert.deepEqual(counts, [50001, "test"]);
    console.log(
      "50k summary entries reload and first history page",
      Date.now() - time,
      "ms",
    );
  } finally {
    await app.close();
  }
}
check();
