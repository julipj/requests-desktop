import test from "node:test";
import assert from "node:assert/strict";
import {
  rangeRows,
  canonical,
  trimHistory,
  htmlReport,
  stripped,
  hex,
} from "../../features.mjs";
test("runner rows preserve input types and explicit order", () => {
  const data = ["001", "02", "3", "4"];
  assert.deepEqual(rangeRows(data, "4, 1-2, 1"), ["4", "001", "02"]);
  for (const s of ["0", "-1", "1-0", "3-2", "1,5", "1,"])
    assert.throws(() => rangeRows(data, s));
});
test("report escapes imported names and removes response and URL secrets", () => {
  const row = {
    name: "<script>alert(1)</script>",
    url: "?token=secret",
    body: "secret",
  };
  assert.doesNotMatch(htmlReport([row]), /<script>|secret/);
  assert.doesNotMatch(JSON.stringify(stripped([row])), /secret/);
});
test("JSON comparisons and protected history", () => {
  assert.equal(
    canonical('{"b":2,"a":{"time":1,"d":3}}', "time"),
    canonical('{"a":{"d":3},"b":2}'),
  );
  assert.notEqual(canonical("[1,2]"), canonical("[2,1]"));
  const [a, b, c] = [{}, { favorite: true }, {}];
  assert.deepEqual(trimHistory([a, b, c], 1), { keep: [a, b], extra: [c] });
  assert.match(hex(Uint8Array.from([0, 127, 255])), /00 7f ff/);
});

import { resolve, explain, usages } from "../../model.mjs";
test("nested scopes track hidden sources, overridden names, cycles and literal renames", () => {
  const globals = [
      { key: "base", value: "https://{{host}}" },
      { key: "host", value: "old" },
    ],
    env = [{ key: "host", type: "secret", value: "example.test" }];
  assert.equal(
    resolve([{ key: "url", value: "{{base}}/path" }], [globals, env]).url,
    "https://example.test/path",
  );
  const dict = new Map([...globals, ...env].map((r) => [r.key, r]));
  assert.equal(explain("{{base}}", dict).masked, true);
  env[0].value = "{{base}}";
  assert.match(explain("{{host}}", dict).problem, /Cycle/);
  const item = {
    request: { url: "{{base}}/{{base}}" },
    response: [{ body: "{{base}}" }],
  };
  assert.equal(usages(item, "base", "new").length, 1);
  assert.equal(item.request.url, "{{new}}/{{new}}");
  assert.equal(item.response[0].body, "{{base}}");
});

test("runner report includes every attempt and escapes imported labels", () => {
  const rows = Array.from({ length: 127 }, (_, i) => ({
    name: "Record " + i,
    code: i ? 201 : 503,
    method: "POST",
    time: 1700000000000 + i,
    iteration: i + 1,
    attempt: i ? 1 : 2,
    ms: i + 1,
    bytes: 120,
    tests: 1,
    failures: i ? 0 : 1,
    bad: !i,
    url: "?token=SENSITIVE",
    reason: "SENSITIVE",
    testOutcomes: [["<script>test</script>", i ? "passed" : "failed"]],
  }));
  const report = htmlReport(rows, 140);
  assert.match(report, /127 of 140 results/);
  assert.match(report, /Record 126/);
  assert.match(report, /P95 121/);
  assert.match(report, /&lt;script&gt;/);
  assert.doesNotMatch(report, /SENSITIVE|<script>/);
});
