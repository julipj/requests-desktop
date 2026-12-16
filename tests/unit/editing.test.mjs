import test from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import {
  completionRange,
  complete,
  optionsFor,
  savedTree,
  snapshot,
} from "../../editing.mjs";
import { workspace, subset } from "../../model.mjs";
import { parseRows, runProblem } from "../../runner-data.mjs";
test("runner preserves UTF-8, padded IDs and quoted multiline CSV", () => {
  assert.deepEqual(parseRows('id,text\r\n001,"Hola, ñ\r\n東京"', "data.csv"), [
    { id: "001", text: "Hola, ñ\r\n東京" },
  ]);
  assert.deepEqual(parseRows('[{"id":true}]', "data.JSON"), [{ id: true }]);
});
test("ambiguous runner files fail before execution", () => {
  for (const csv of ["a,a\nx,y", "a,\nx,y", "a,b\nx", "a,b\nx,y,z", "a,b"])
    assert.throws(() => parseRows(csv, "data.csv"));
  for (const json of ["{}", "[{}]", "[null]", "[]", "[[1]]"])
    assert.throws(() => parseRows(json, "data.json"));
});
test("invalid runner counts and delays cannot silently default", () => {
  const valid = { name: "Test", iterations: "2", delay: "0", order: ["x"] };
  assert.equal(runProblem(valid), "");
  for (const delta of [
    { iterations: 0 },
    { delay: -1 },
    { delay: 1.5 },
    { iterations: 1.5 },
    { order: [] },
    { delay: "" },
  ])
    assert.ok(runProblem({ ...valid, ...delta }));
});
const require = createRequire(import.meta.url);
test("completion covers the installed Postman SDK catalog", () => {
  assert.deepEqual(
    require("../../dynamic.json"),
    Object.keys(require("../../postman-compat.cjs")),
  );
});
test("secret contents are never passed to suggestions, closest scope wins", () => {
  const x = { key: "password", value: "private", type: "secret" };
  assert.deepEqual(
    optionsFor(
      [x],
      [x, { key: "base" }],
      [x, { key: "unused", disabled: true }],
      ["$guid"],
    ),
    [
      { key: "password", scope: "Environment" },
      { key: "base", scope: "Collection" },
      { key: "$guid", scope: "Dynamic" },
    ],
  );
});
test("editing an existing variable preserves suffix and cursor", () => {
  const text = "https://{{host}}/niño?key={{user}}";
  const r = completionRange(text, 12);
  assert.deepEqual(complete(text, r, "server"), {
    text: "https://{{server}}/niño?key={{user}}",
    pos: 18,
  });
  assert.equal(completionRange(text, text.length), null);
  assert.equal(
    complete(text, completionRange(text, 0, true), "root").text,
    "{{root}}" + text,
  );
});
test("partial braces, variable names with spaces and multiple placeholders", () => {
  for (const tail of ["", "}", "}}"]) {
    const s = "{{first}}/{{na";
    assert.equal(
      complete(s + tail, completionRange(s + tail, s.length), "name ñ").text,
      "{{first}}/{{name ñ}}",
    );
  }
});
test("drafts are kept out of nested runner requests and collection exports", () => {
  const w = workspace("Demo"),
    c = w.collections[0],
    x = c.item[0];
  assert.equal(savedTree(c, w.pending).item.length, 0);
  const original = structuredClone(x);
  w.pending["r:" + x.id] = { original };
  c.item = [{ name: "Folder", item: [x] }];
  x.request.url = "http://localhost/modified";
  const saved = savedTree(c, w.pending);
  assert.equal(subset(saved, [x.id]).item[0].item[0].request.url, "");
  assert.equal(subset(c, [x.id]).item[0].item[0].request.url, x.request.url);
  assert.equal(
    snapshot({ ...original, relay: {}, event: [] }),
    snapshot(original),
  );
  assert.notEqual(snapshot(x), snapshot(original));
});

test("runner detects spreadsheet separators outside quoted names", () => {
  assert.deepEqual(
    parseRows('"full,name";amount\r\n"Málaga; 東京";1,50', "test.csv"),
    [{ "full,name": "Málaga; 東京", amount: "1,50" }],
  );
  assert.deepEqual(parseRows("a\tb\n001\t2", "test.csv"), [
    { a: "001", b: "2" },
  ]);
  assert.deepEqual(parseRows("value\nhello;world", "test.csv"), [
    { value: "hello;world" },
  ]);
});

test("each Postman dynamic generator produces a value with the updated Faker API", () => {
  for (const [key, { generator }] of Object.entries(
    require("../../postman-compat.cjs"),
  )) {
    assert.equal(typeof generator, "function", key);
    assert.notEqual(generator(), undefined, key);
  }
});
