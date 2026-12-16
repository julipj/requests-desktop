const { randomUUID } = require("node:crypto");
const { DatabaseSync, backup } = require("node:sqlite");
const fs = require("node:fs/promises");
const path = require("node:path");
const { saveArchive, openArchive } = require("./archive.cjs");

function validate(state) {
  const ids = new Set(),
    rows = new Map();
  if (!Array.isArray(state?.spaces) || !state.spaces.length)
    throw Error("No workspaces in backup");
  for (const w of state.spaces) {
    if (
      typeof w?.id !== "string" ||
      !w.id ||
      ids.has(w.id) ||
      typeof w.name !== "string" ||
      !["collections", "envs", "globals", "tabs", "history", "runners"].every(
        (k) => Array.isArray(w[k]),
      ) ||
      !w.collections.every((c) => c?.info && Array.isArray(c.item))
    )
      throw Error("Invalid workspace");
    ids.add(w.id);
    for (const entry of w.history) {
      if (typeof entry?.key !== "string" || !entry.key || rows.has(entry.key))
        throw Error("Invalid history index");
      rows.set(entry.key, w.id);
    }
  }
  if (!ids.has(state.active)) throw Error("Invalid active workspace");
  return rows;
}
function storage(db, safeStorage, dir) {
  let tail = Promise.resolve();
  function queue(fn) {
    const task = tail.then(fn);
    tail = task.catch(() => {});
    return task;
  }
  const pending = new Set(
    db
      .prepare("SELECT id FROM docs WHERE id GLOB 'pending/*'")
      .all()
      .map((row) => row.id.slice(8)),
  );
  const insert = db.prepare("INSERT OR REPLACE INTO docs VALUES (?,?)");
  const remove = db.prepare("DELETE FROM docs WHERE id=?");
  const encode = (data) => safeStorage.encryptStringAsync(JSON.stringify(data));
  async function decode(data) {
    return JSON.parse(
      (await safeStorage.decryptStringAsync(Buffer.from(data))).result,
    );
  }
  async function read(id, source = db) {
    const row = source.prepare("SELECT content FROM docs WHERE id=?").get(id);
    return row ? decode(row.content) : null;
  }
  function atomic(fn) {
    db.exec("BEGIN IMMEDIATE");
    try {
      fn();
      db.exec("COMMIT");
    } catch (e) {
      db.exec("ROLLBACK");
      throw e;
    }
  }
  async function load(source = db) {
    const state = await read("state", source);
    if (!state || (!pending.size && source === db)) return state;
    const seen = new Set(
      state.spaces.flatMap((s) => s.history.map((r) => r.key)),
    );
    const groups = new Map();
    for (const row of source
      .prepare(
        "SELECT content FROM docs WHERE id GLOB 'pending/*' ORDER BY rowid",
      )
      .iterate()) {
      const { workspace, entry } = await decode(row.content);
      if (seen.has(entry.key)) continue;
      seen.add(entry.key);
      if (!groups.has(workspace)) groups.set(workspace, []);
      groups.get(workspace).push(entry);
    }
    for (const w of state.spaces)
      if (groups.has(w.id))
        w.history = groups.get(w.id).reverse().concat(w.history);
    return state;
  }
  async function checkpoint(data) {
    const acknowledged = pending.size
      ? data.spaces.flatMap((w) =>
          w.history.filter((r) => pending.has(r.key)).map((r) => r.key),
        )
      : [];
    const content = await encode(data);
    atomic(() => {
      insert.run("state", content);
      for (const key of acknowledged) remove.run("pending/" + key);
    });
    for (const key of acknowledged) pending.delete(key);
  }
  async function record(id, row, entry) {
    const result = await encode(row);
    const marker = entry && (await encode({ workspace: row.workspace, entry }));
    atomic(() => {
      insert.run("result/" + id, result);
      if (marker) insert.run("pending/" + id, marker);
    });
    if (marker) pending.add(id);
  }
  function discard(ids) {
    atomic(() => {
      for (const id of ids) {
        remove.run("result/" + id);
        remove.run("pending/" + id);
      }
    });
    for (const id of ids) pending.delete(id);
  }
  async function portableRestore(space, rows) {
    const state = await load();
    if (
      !Array.isArray(space.collections) ||
      !Array.isArray(space.history) ||
      space.history.length !== rows.length
    )
      throw Error("Invalid workspace");
    space.id = randomUUID();
    space.name += " (imported)";
    const results = [];
    for (const [i, entry] of space.history.entries()) {
      entry.key = randomUUID();
      results.push([
        "result/" + entry.key,
        await encode({ ...rows[i], workspace: space.id }),
      ]);
    }
    state.spaces.push(space);
    state.active = space.id;
    const content = await encode(state);
    atomic(() => {
      for (const row of results) insert.run(...row);
      insert.run("state", content);
    });
    return state;
  }
  async function* records(state, source, progress) {
    const keys = validate(state);
    yield { state, created: Date.now() };
    let i = 0;
    for (const [key, workspace] of keys) {
      const value = await read("result/" + key, source);
      if (!value || (value.workspace && value.workspace !== workspace))
        throw Error(
          "History entry missing or inconsistent. Backup was not saved.",
        );
      yield { key, value };
      progress(++i, keys.size);
    }
  }
  async function snapshot(file) {
    const tmp = file + "." + randomUUID() + ".partial";
    try {
      await backup(db, tmp);
      await fs.rename(tmp, file);
    } catch (e) {
      await fs.unlink(tmp).catch(() => {});
      throw e;
    }
  }
  async function replace(
    iter,
    confirm,
    progress,
    rollback = "before-restore.db",
  ) {
    // Stage only Windows-encrypted rows. The live profile changes in one transaction.
    db.exec(
      "CREATE TEMP TABLE staged(id TEXT PRIMARY KEY,content BLOB NOT NULL)",
    );
    try {
      const stage = db.prepare("INSERT INTO staged VALUES (?,?)");
      let state,
        keys,
        count = 0,
        created;
      for await (const item of iter) {
        if (!state) {
          state = item.state;
          created = item.created;
          keys = validate(state);
          stage.run("state", await encode(state));
          continue;
        }
        const { key, value } = item,
          owner = keys.get(key);
        if (
          !owner ||
          !value ||
          typeof value !== "object" ||
          Array.isArray(value) ||
          (value.workspace && value.workspace !== owner)
        )
          throw Error("Invalid history entry");
        keys.delete(key);
        stage.run(
          "result/" + key,
          await encode({ ...value, workspace: owner }),
        );
        count++;
        progress(count, count + keys.size);
      }
      if (!state || keys.size) throw Error("Backup is incomplete");
      if (!(await confirm({ spaces: state.spaces.length, count, created })))
        return null;
      await snapshot(path.join(dir, rollback));
      atomic(() => {
        db.exec(
          "DELETE FROM docs WHERE id='state' OR id GLOB 'result/*' OR id GLOB 'pending/*'; INSERT INTO docs SELECT id,content FROM staged",
        );
      });
      pending.clear();
      return state;
    } finally {
      db.exec("DROP TABLE IF EXISTS temp.staged");
    }
  }
  return {
    queue,
    read,
    checkpoint,
    record,
    discard,
    load,
    portableRestore,
    snapshot,
    async layout(bounds) {
      insert.run("window", await encode(bounds));
    },
    async exportAll(file, password, progress = () => {}) {
      const state = await load();
      await saveArchive(file, password, records(state, db, progress));
      return {
        spaces: state.spaces.length,
        count: state.spaces.reduce((n, w) => n + w.history.length, 0),
      };
    },
    importAll: (file, password, confirm, progress = () => {}) =>
      replace(openArchive(file, password), confirm, progress),
    async restore(file) {
      const other = new DatabaseSync(file, {
        readOnly: true,
        allowExtension: false,
      });
      try {
        if (other.prepare("PRAGMA quick_check").get().quick_check !== "ok")
          throw Error("Invalid backup");
        const dest =
          path.resolve(file).toLowerCase() ===
          path.join(dir, "before-restore.db").toLowerCase()
            ? "before-rollback.db"
            : "before-restore.db";
        return await replace(
          records(await load(other), other, () => {}),
          () => true,
          () => {},
          dest,
        );
      } finally {
        other.close();
      }
    },
  };
}
module.exports = { storage, validate };
