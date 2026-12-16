import test from "node:test";
import assert from "node:assert/strict";
import { scrubber, redact, scriptSummary } from "../../privacy.mjs";
test("mask sensitive URL, console, headers, body fields and known values", () => {
  const scrub = scrubber([
    [{ key: "custom", type: "secret", value: "private!" }],
    [{ key: "password", value: "abc_123" }],
  ]);
  for (const sample of [
    "https://alice:private!@example.org/path?key=private!&page=12",
    "custom private! abc_123",
    "Bearer example-token",
    "Cookie: one=notpublic; two=notpublic",
    "x-api-key: notpublic",
    '{"client_secret":"notpublic"}',
    "http://example.test/a?access_token=notpublic&x=3",
    "Authorization: Basic notpublic",
    "?code=notpublic",
  ]) {
    assert.doesNotMatch(
      scrub(sample),
      /private!|abc_123|notpublic|example-token/,
    );
  }
  assert.equal(
    redact("https://example.test/a?region=ES&limit=3"),
    "https://example.test/a?region=ES&limit=3",
  );
});
test("script review counts nested events and extra request calls", () => {
  assert.deepEqual(
    scriptSummary({
      item: [
        {
          event: [
            { script: { exec: ["pm.sendRequest(url)"] } },
            { disabled: true, script: { exec: [] } },
          ],
        },
      ],
    }),
    { scripts: 1, network: true },
  );
});
