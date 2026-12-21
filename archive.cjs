// Portable profile v1. A unique derived key per archive, ordered authenticated frames.
// A mandatory final frame distinguishes a complete archive from a truncated prefix.
const fs = require("node:fs/promises");
const {
  randomBytes,
  randomUUID,
  pbkdf2,
  createCipheriv,
  createDecipheriv,
} = require("node:crypto");
const derive = require("node:util").promisify(pbkdf2);
const magic = Buffer.from("RELAYALL01");
const max = 512 * 1024 * 1024;
async function keyFor(pass, header) {
  if (typeof pass !== "string" || pass.length < 12 || pass.length > 1024)
    throw Error("Use a password of 12 to 1,024 characters.");
  return derive(pass, header.subarray(magic.length), 600000, 32, "sha256");
}
function nonce(index) {
  const iv = Buffer.alloc(12);
  iv.writeBigUInt64BE(BigInt(index), 4);
  return iv;
}
async function put(file, part) {
  let pos = 0;
  while (pos < part.length) {
    const { bytesWritten } = await file.write(part, pos, part.length - pos);
    if (!bytesWritten) throw Error("Incomplete write");
    pos += bytesWritten;
  }
}
async function get(file, n) {
  const buf = Buffer.allocUnsafe(n);
  for (let pos = 0; pos < n;) {
    const { bytesRead } = await file.read(buf, pos, n - pos);
    if (!bytesRead) throw Error("Incomplete backup");
    pos += bytesRead;
  }
  return buf;
}
async function saveArchive(path, pass, records) {
  const header = Buffer.concat([magic, randomBytes(16)]);
  const key = await keyFor(pass, header);
  const tmp = path + "." + randomUUID() + ".partial";
  let file,
    owned = false;
  try {
    file = await fs.open(tmp, "wx", 0o600);
    owned = true;
    await put(file, header);
    let index = 0;
    async function frame(data) {
      if (data.length > max) throw Error("A single record exceeds 512 MiB");
      const prefix = Buffer.alloc(4);
      prefix.writeUInt32BE(data.length);
      const c = createCipheriv("aes-256-gcm", key, nonce(index++));
      c.setAAD(Buffer.concat([header, prefix]));
      await put(file, prefix);
      await put(file, c.update(data));
      await put(file, c.final());
      await put(file, c.getAuthTag());
    }
    for await (const row of records)
      await frame(Buffer.from(JSON.stringify(row)));
    await frame(Buffer.alloc(0));
    await file.sync();
    await file.close();
    file = null;
    await fs.rename(tmp, path);
    owned = false;
  } finally {
    key.fill(0);
    if (file) await file.close().catch(() => {});
    if (owned) await fs.unlink(tmp).catch(() => {});
  }
}
async function* openArchive(path, pass) {
  const file = await fs.open(path, "r");
  let key;
  try {
    const header = await get(file, magic.length + 16);
    if (!header.subarray(0, magic.length).equals(magic))
      throw Error("Choose a full .relaybackup file");
    key = await keyFor(pass, header);
    let remaining = (await file.stat()).size - header.length;
    for (let index = 0; ; index++) {
      const prefix = await get(file, 4),
        n = prefix.readUInt32BE();
      remaining -= n + 20;
      if (remaining < 0 || n > max) throw Error("Invalid backup length");
      const c = createDecipheriv("aes-256-gcm", key, nonce(index));
      c.setAAD(Buffer.concat([header, prefix]));
      const data = c.update(await get(file, n));
      c.setAuthTag(await get(file, 16));
      try {
        c.final();
      } catch {
        throw Error("Incorrect password or damaged backup");
      }
      if (!n) {
        if (remaining) throw Error("Unexpected data after backup");
        return;
      }
      yield JSON.parse(data.toString("utf8"));
    }
  } finally {
    key?.fill(0);
    await file.close();
  }
}
module.exports = { openArchive, saveArchive };
