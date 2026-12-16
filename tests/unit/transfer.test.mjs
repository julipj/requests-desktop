import test from "node:test";
import assert from "node:assert/strict";
import { zipSync, strToU8 } from "fflate";
import { seal, unseal, legacy, zipDocuments, mergeRows } from "../../transfer.mjs";
import { importDoc } from "../../model.mjs";
test("portable workspace detects corruption and incorrect passwords", async () => {
  const data = { name: "東京", history: [{ key: "one", body: "Málaga" }] },
    pass = "local testing passphrase";
  const bytes = await seal(data, pass);
  assert.deepEqual(await unseal(bytes, pass), data);
  await assert.rejects(unseal(bytes, "other testing passphrase"));
  bytes[60] ^= 1;
  await assert.rejects(unseal(bytes, pass));
});
test("ZIP review and conversion from v2.0 preserve Unicode, headers and credentials", () => {
  const legacyDoc = {
    info: {
      name: "Á",
      schema:
        "https://schema.getpostman.com/json/collection/v2.0.0/collection.json",
    },
    item: [
      {
        name: "Get",
        request: {
          url: "http://localhost",
          header: "X-M: a:b",
          auth: {
            type: "basic",
            basic: { username: "test", password: "sample" },
          },
        },
      },
    ],
  };
  const { docs, skipped } = zipDocuments(
    zipSync({
      "collections/demo.json": strToU8(JSON.stringify(legacyDoc)),
      "manifest.json": strToU8("{}"),
      "environments/dev.json": strToU8('{"name":"dev","values":[]}'),
    }),
  );
  assert.equal(docs.length, 2);
  assert.deepEqual(skipped, ["manifest.json"]);
  const r = importDoc(legacy(docs[0]))[0].value.item[0].request;
  assert.equal(r.auth.basic[0].value, "test");
  assert.equal(r.header[0].value, "a:b");
  assert.deepEqual(
    mergeRows(
      [{ key: "token", value: "old" }],
      [{ key: "token", value: "new" }],
    ),
    [{ key: "token", value: "old" }],
  );
});
