import test from "node:test";
import assert from "node:assert/strict";
import { jsonIssue } from "../../json-diagnostic.mjs";
import { requestPreview, capturedVariables } from "../../execution.mjs";
import { htmlReport } from "../../features.mjs";
test("Raw JSON preserves template offsets and maps CRLF", () => {
  const problem = jsonIssue('{\r\n"n": {{$randomInt}},\r\n}');
  assert.equal(problem.line, 3);
  assert.equal(problem.column, 1);
  assert.match(problem.message, /trailing comma/);
  assert.equal(jsonIssue('{"n": {{$randomInt}}, "user":"{{id}}"}'), null);
  assert.equal(jsonIssue('{\n"a": 1\n"b":2}').line, 3);
  assert.equal(jsonIssue('{"a":1').column, 7);
});
test("Preview resolves data, folder auth, masks secrets and flags missing values", () => {
  const item = {
    request: {
      url: "https://site.test/{{id}}?token={{apiToken}}",
      body: { mode: "raw", raw: '{"test":"{{next}}"}' },
    },
  };
  const path = [
    { variable: [{ key: "id", value: 1 }] },
    { name: "Nested", auth: { type: "basic" } },
  ];
  const p = requestPreview(
    { item, path },
    [],
    [
      { key: "id", value: "2" },
      { key: "apiToken", value: "never-expose", type: "secret" },
    ],
    { id: "003" },
  );
  assert.match(p.url, /003/);
  assert.doesNotMatch(JSON.stringify(p), /never-expose/);
  assert.equal(p.inherited, "Nested");
  assert.equal(p.auth, "basic");
  assert.match(p.issues.join(" "), /Missing next/);
});
test("HTML contains captured values, escapes labels and skips ambiguous substitutions", () => {
  const url = "http://example.test/a?token=redactedValue";
  const variables = capturedVariables(
    {
      url: "http://example.test/{{path}}?token={{token}}",
      body: { raw: '{"id":{{$randomInt}}}' },
    },
    { body: { raw: '{"id":803}' } },
    url,
  );
  const html = htmlReport([{ name: "GET", url, variables }]);
  assert.match(html, /randomInt = 803/);
  assert.match(html, /example.test\/a/);
  assert.doesNotMatch(html, /redactedValue/);
  assert.deepEqual(capturedVariables({ url: "{{a}}{{b}}" }, {}, "foobar"), []);
});
test("A neutral variable name cannot bypass a sensitive destination", () => {
  const variables = capturedVariables(
    {
      url: "https://site.test/?token={{thing}}",
      body: { raw: '{"password":"{{value}}"}' },
    },
    { body: { raw: '{"password":"privateValue"}' } },
    "https://site.test/?token=privateValue",
  );
  assert.equal(variables.length, 2);
  assert.doesNotMatch(JSON.stringify(variables), /privateValue/);
  const url = "http://localhost:3000/orders/0042";
  assert.deepEqual(
    capturedVariables({ url: "{{baseUrl}}/{{service}}/{{id}}" }, {}, url).map(
      (x) => x.value,
    ),
    ["http://localhost:3000", "orders", "0042"],
  );
});

import { sentCurl, production, scriptOutputs } from "../../execution.mjs";
test("Capture builds a quoted POSIX command and strips transport-only headers", () => {
  const cmd = sentCurl({
    method: "POST",
    url: "https://site.test/a",
    sent: {
      header: [
        { key: "Host", value: "test" },
        { key: "Content-Length", value: "9" },
        { key: "X-User", value: "O'Hara" },
      ],
      body: { mode: "raw", raw: "Málaga" },
    },
  });
  assert(cmd.includes("O'\\''Hara"));
  assert.match(cmd, /--data-raw 'Málaga'/);
  assert.doesNotMatch(cmd, /Host|Content-Length/);
  assert.throws(
    () =>
      sentCurl({
        sent: { body: { mode: "formdata", formdata: [{ type: "file" }] } },
      }),
    /Files/,
  );
});
test("Production warnings require a complete name component", () => {
  for (const label of [
    "QA - PROD",
    "Production · Madrid",
    "api_prd",
    "Producción",
  ])
    assert(production(label));
  for (const label of ["Products", "Preproduction", "Dev"])
    assert(!production(label));
});
test("Runner identifies possible upstream writes without executing scripts", () => {
  assert.deepEqual(
    [
      ...scriptOutputs([
        {
          event: [
            {
              script: {
                exec: [
                  'pm.collectionVariables.set("profile", pm.response.json().id)',
                  "pm.environment.set('shop', 3)",
                ],
              },
            },
            { disabled: true, script: { exec: "pm.globals.set('other', 3)" } },
          ],
        },
      ]),
    ],
    ["profile", "shop"],
  );
});
