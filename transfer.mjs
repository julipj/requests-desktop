import { Unzip, UnzipInflate } from "fflate";
export function zipDocuments(bytes) {
  const docs = [],
    skipped = [];
  let count = 0,
    total = 0;
  const zip = new Unzip((file) => {
    if (++count > 2500) throw Error("Too many files in ZIP");
    if (!/\.json$/i.test(file.name) || /(^|\/)__MACOSX\//.test(file.name))
      return;
    const parts = [];
    file.ondata = (err, chunk, final) => {
      if (err) throw err;
      total += chunk.length;
      if (total > 64 * 1024 * 1024)
        throw Error("Uncompressed JSON exceeds 64 MiB");
      parts.push(chunk.slice());
      if (final) {
        try {
          const raw = new Uint8Array(parts.reduce((s, p) => s + p.length, 0));
          let offset = 0;
          for (const part of parts) {
            raw.set(part, offset);
            offset += part.length;
          }
          const obj = JSON.parse(
            new TextDecoder("utf-8", { fatal: true }).decode(raw),
          );
          if (
            obj?.collection ||
            obj?.environment ||
            (obj?.info?.name && Array.isArray(obj.item)) ||
            Array.isArray(obj?.values)
          ) {
            if (
              !obj._postman_variable_scope &&
              /(^|\/)globals?([./]|$)/i.test(file.name)
            )
              obj._postman_variable_scope = "globals";
            docs.push(obj);
          } else skipped.push(file.name);
        } catch {
          skipped.push(file.name);
        }
      }
    };
    if (file.originalSize > 64 * 1024 * 1024 - total)
      throw Error("ZIP entry is too large");
    file.start();
  });
  zip.register(UnzipInflate);
  for (let i = 0; i < bytes.length; i += 8192)
    zip.push(bytes.subarray(i, i + 8192), i + 8192 >= bytes.length);
  if (!docs.length) throw Error("No supported Postman JSON files in archive");
  return { docs, skipped };
}
export function legacy(doc) {
  if (!doc?.info?.schema?.includes("/v2.0.")) return doc;
  function convert(node) {
    const a = (node.request || node).auth;
    if (
      a?.type &&
      a[a.type] &&
      typeof a[a.type] === "object" &&
      !Array.isArray(a[a.type])
    )
      a[a.type] = Object.entries(a[a.type]).map(([key, value]) => ({
        key,
        value,
        type: typeof value,
      }));
    if (typeof node.request?.header === "string")
      node.request.header = node.request.header
        .split(/\r?\n/)
        .filter(Boolean)
        .map((s) => {
          const i = s.indexOf(":");
          if (i < 1) throw Error("Invalid legacy header");
          return { key: s.slice(0, i), value: s.slice(i + 1).trim() };
        });
    for (const child of node.item || []) convert(child);
  }
  convert(doc);
  doc.info.schema =
    "https://schema.getpostman.com/json/collection/v2.1.0/collection.json";
  return doc;
}
export function secret(v) {
  return (
    v.type === "secret" ||
    /password|secret|token|key|authorization|cookie|credential/i.test(v.key)
  );
}
export function mergeRows(old, incoming) {
  const keys = new Set(incoming.map((x) => x.key));
  return old
    .filter((x) => !keys.has(x.key))
    .concat(
      incoming.map((v) => {
        const prior = old.find((x) => x.key === v.key);
        return prior &&
          (secret(prior) || secret(v) || (!v.value && prior.value))
          ? prior
          : v;
      }),
    );
}
const enc = new TextEncoder(),
  magic = enc.encode("RELAY01");
async function keyFor(password, salt) {
  if (password.length < 12) throw Error("Use at least 12 characters.");
  const base = await crypto.subtle.importKey(
    "raw",
    enc.encode(password),
    "PBKDF2",
    false,
    ["deriveKey"],
  );
  return crypto.subtle.deriveKey(
    { name: "PBKDF2", hash: "SHA-256", iterations: 600000, salt },
    base,
    { name: "AES-GCM", length: 256 },
    false,
    ["encrypt", "decrypt"],
  );
}
export async function seal(data, password) {
  const salt = crypto.getRandomValues(new Uint8Array(16)),
    iv = crypto.getRandomValues(new Uint8Array(12));
  const raw = enc.encode(JSON.stringify(data));
  if (raw.length > 256 * 1024 * 1024)
    throw Error(
      "Portable archive exceeds 256 MiB. Use a local database backup instead.",
    );
  const cipher = new Uint8Array(
    await crypto.subtle.encrypt(
      { name: "AES-GCM", iv },
      await keyFor(password, salt),
      raw,
    ),
  );
  const result = new Uint8Array(35 + cipher.length);
  result.set(magic);
  result.set(salt, 7);
  result.set(iv, 23);
  result.set(cipher, 35);
  return result;
}
export async function unseal(bytes, password) {
  if (!magic.every((x, i) => bytes[i] === x))
    throw Error("Invalid Requests workspace");
  try {
    const raw = await crypto.subtle.decrypt(
      { name: "AES-GCM", iv: bytes.slice(23, 35) },
      await keyFor(password, bytes.slice(7, 23)),
      bytes.slice(35),
    );
    return JSON.parse(new TextDecoder().decode(raw));
  } catch {
    throw Error("Incorrect password or damaged workspace");
  }
}
