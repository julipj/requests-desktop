const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs/promises"),
  path = require("node:path"),
  os = require("node:os");
const { saveArchive, openArchive } = require("../../archive.cjs");
const { storage } = require("../../storage.cjs");
const { DatabaseSync } = require("node:sqlite");
const pass = "a test password with Ñ";
async function fixture(t) {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), "relay-archive-"));
  const db = new DatabaseSync(":memory:");
  db.exec("CREATE TABLE docs(id TEXT PRIMARY KEY,content BLOB)");
  t.after(async () => {
    db.close();
    await fs.rm(dir, { recursive: true, force: true });
  });
  const cryptoMock = {
    encryptStringAsync: async (s) => Buffer.from(s),
    decryptStringAsync: async (b) => ({ result: b.toString() }),
  };
  return {
    dir,
    file: path.join(dir, "copy.relaybackup"),
    store: storage(db, cryptoMock, dir),
    db,
  };
}
function profile(id) {
  return {
    active: id,
    spaces: [
      {
        id,
        name: id,
        collections: [],
        envs: [],
        globals: [],
        tabs: [],
        history: [],
        runners: [],
      },
    ],
  };
}
test("Multi-record backup authenticates content, length, order and final marker", async (t) => {
  const { file } = await fixture(t);
  const data = [{ one: "secret test value" }, { two: "secret test value" }];
  await saveArchive(file, pass, data);
  const bytes = await fs.readFile(file);
  assert.ok(!bytes.includes(Buffer.from(data[0].one)));
  async function read() {
    const a = [];
    for await (const r of openArchive(file, pass)) a.push(r);
    return a;
  }
  assert.deepEqual(await read(), data);
  const middle = 26 + 20 + bytes.readUInt32BE(26);
  const bad = Buffer.from(bytes);
  bad[30] ^= 1;
  for (const invalid of [
    bad,
    bytes.subarray(0, -20),
    Buffer.concat([bytes, Buffer.from("x")]),
    Buffer.concat([
      bytes.subarray(0, 26),
      bytes.subarray(middle, -20),
      bytes.subarray(26, middle),
      bytes.subarray(-20),
    ]),
  ]) {
    await fs.writeFile(file, invalid);
    await assert.rejects(read);
  }
});
test("Missing history, interrupted export, malformed profile and write failure preserve original data", async (t) => {
  const { file, store, db } = await fixture(t);
  const before = profile("before"),
    after = profile("after");
  await store.checkpoint(before);
  await store.exportAll(file, pass);
  const bytes = await fs.readFile(file);
  async function* fail() {
    yield 1;
    throw Error("disk full");
  }
  await assert.rejects(saveArchive(file, pass, fail()), /disk full/);
  assert.deepEqual(await fs.readFile(file), bytes);
  after.spaces[0].history.push({ key: "x" });
  for (const data of [
    [{ state: after }],
    [{ state: { spaces: [{}] } }],
    [{ state: after }, { key: "y", value: {} }],
  ]) {
    await saveArchive(file, pass, data);
    await assert.rejects(
      store.importAll(file, pass, async () =>
        assert.fail("Unexpected confirm"),
      ),
    );
    assert.deepEqual(await store.load(), before);
  }
  await saveArchive(file, pass, [
    { state: after },
    { key: "x", value: { body: "abc" } },
  ]);
  db.exec(
    "CREATE TRIGGER stop BEFORE INSERT ON docs WHEN NEW.id='result/x' BEGIN SELECT RAISE(ABORT,'disk full'); END",
  );
  await assert.rejects(
    store.importAll(file, pass, () => true),
    /disk full/,
  );
  assert.deepEqual(await store.load(), before);
  db.exec("DROP TRIGGER stop");
  await store.importAll(file, pass, () => true);
  assert.deepEqual(await store.load(), after);
  assert.equal((await store.read("result/x")).body, "abc");
});
test("A failed queued operation does not block the next save", async (t) => {
  const { store } = await fixture(t);
  const first = store.queue(() => {
    throw Error("error");
  });
  const second = store.queue(() => store.checkpoint(profile("B")));
  await assert.rejects(first);
  await second;
  assert.equal((await store.load()).active, "B");
});
