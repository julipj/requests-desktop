const desktop = require("./desktop-check.cjs");
const assert = require("node:assert/strict");
const fs = require("node:fs"),
  path = require("node:path");
const dir = fs.mkdtempSync(".smoke/transfer-");
const file = path.resolve(dir, "all.relaybackup");
const pass = "testing only – 東京 123";
const marker = "PRIVATE TEST ñ 你好 " + Date.now();
async function select(app, accept) {
  await app.evaluate(
    ({ dialog }, [file, accept]) => {
      dialog.showOpenDialog = async () => ({ filePaths: [file] });
      dialog.showSaveDialog = async () => ({ filePath: file });
      dialog.showMessageBox = async (_win, options) => {
        if (!options.message.includes("2 workspace(s) and 1 history"))
          throw Error("Invalid preview");
        return { response: accept ? 1 : 0 };
      };
    },
    [file, accept],
  );
}
async function check() {
  await desktop(async (p, click, app) => {
    await select(app, true);
    await p.evaluate(async (marker) => {
      const api = window.relay,
        state = (await api.load()) || { spaces: [] };
      const a = {
        id: "one",
        name: "Madrid",
        globals: [],
        envs: [],
        runners: [{ id: "run", name: "Load" }],
        tabs: [],
        history: [],
        collections: [],
        collapsed: {},
        pending: {},
        vaults: { example: { values: [{ key: "secret", value: marker }] } },
      };
      const b = {
        ...a,
        id: "two",
        name: "España",
        history: [{ key: "history1" }],
        globals: [{ key: "test", value: marker, type: "secret" }],
      };
      state.spaces = [a, b];
      state.active = "two";
      await api.save(state);
      await api.record("history1", {
        workspace: "two",
        body: marker,
        code: 200,
      });
    }, marker);
    await p.reload();
    await click("Full backup");
    await p.getByLabel("Backup password", { exact: true }).fill(pass);
    await p.getByLabel("Confirm password", { exact: true }).fill(pass);
    await p.screenshot({ path: ".smoke/full-backup.png" });
    await click("Save encrypted backup");
    await p.getByText(/Backup saved · 2 workspaces/).waitFor();
    assert.ok(!fs.readFileSync(file).includes(Buffer.from(marker)));
  });
  await desktop(async (p, click, app) => {
    await select(app, false);
    await click("Import");
    await click("Import full backup");
    const pw = p.getByLabel("Backup password", { exact: true });
    await pw.fill(pass + "wrong");
    await click("Choose backup");
    await p.getByText(/Incorrect password or damaged backup/).waitFor();
    await pw.fill(pass);
    await click("Choose backup");
    await p.waitForFunction(
      () => !document.querySelector("fieldset[disabled]"),
    );
    const count = () =>
      p.evaluate(async () => (await window.relay.load()).spaces.length);
    assert.equal(await count(), 1);
    await select(app, true);
    await Promise.all([p.waitForEvent("load"), click("Choose backup")]);
    await p.waitForSelector(".top");
    const [state, result] = await p.evaluate(async () =>
      Promise.all([window.relay.load(), window.relay.detail("history1")]),
    );
    assert.equal(state.spaces.length, 2);
    assert.equal(state.active, "two");
    assert.equal(state.spaces[0].vaults.example.values[0].value, marker);
    assert.equal(state.spaces[1].globals[0].value, marker);
    assert.equal(result.body, marker);
    assert.ok(
      await app.evaluate(({ app }) =>
        process
          .getBuiltinModule("node:fs")
          .existsSync(app.getPath("userData") + "/before-restore.db"),
      ),
    );
    console.log(
      "Two isolated profiles, UTF-8, full backup, secrets, history, wrong password, cancellation and rollback snapshot passed",
    );
  });
}
check().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
