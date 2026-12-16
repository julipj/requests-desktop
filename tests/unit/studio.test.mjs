import { test } from "node:test";
import assert from "node:assert/strict";
import { detectRaw, rawOptions } from "../../raw-language.mjs";
import { demoWorkspace, reconnectDemo } from "../../demo.mjs";
import { flatten } from "../../model.mjs";
test("Raw begins in JSON and accepts unfinished objects and arrays", () => {
  for (const value of [
    "",
    "{}",
    "  {",
    "[",
    "{{record}}",
    '{"id": {{id}}}',
    "true",
    "0",
  ])
    assert.equal(detectRaw(value), "json");
  for (const [text, kind] of [
    ["Málaga", "text"],
    ["<order/>", "xml"],
    ["<!DOCTYPE html>", "html"],
  ])
    assert.equal(detectRaw(text), kind);
});
test("Explicit language preserves raw bytes and other options", () => {
  const body = {
    raw: '{"text":"¡Hola, 東京!"}\r\n',
    options: { raw: { flag: true } },
  };
  assert.deepEqual(rawOptions(body, "text").raw, {
    flag: true,
    language: "text",
  });
  assert.equal(rawOptions(body).raw.language, "json");
  assert.equal(body.raw, '{"text":"¡Hola, 東京!"}\r\n');
});
test("Demo reconnect updates only generated origins and keeps edits", () => {
  const s = demoWorkspace("http://127.0.0.1:8000");
  s.envs[0].values[0].value = "http://example.test";
  reconnectDemo(s, "http://127.0.0.1:8001");
  assert.equal(s.envs[0].values[0].value, "http://example.test");
  assert.equal(s.envs[1].values[0].value, "http://127.0.0.1:8001");
  reconnectDemo(s, "http://127.0.0.1:8002");
  assert.equal(s.runners.filter((r) => r.collection === s.chainDemo).length, 1);
  assert.equal(
    s.collections.find((c) => c.id === s.chainDemo).variable[0].value,
    "http://127.0.0.1:8002",
  );
  assert.equal(s.envs.length, 36);
  assert.equal(s.cookies.cookies.length, 24);
  assert.equal(
    s.collections.flatMap((c) => flatten(c)).filter((t) => t.item.request)
      .length,
    62,
  );
});
