const test = require("node:test");
const assert = require("node:assert/strict");
const { config } = require("../../distribution.cjs");
const env = {
  RELAY_UPDATE_URL: "https://updates.example.org/relay",
  RELAY_PUBLISHER: "Relay Example",
  RELAY_CERT_SHA1: "a".repeat(40),
};
test("signed distribution rejects missing signing material and private URLs", () => {
  assert.throws(() => config({}));
  assert.throws(() => config({ ...env, RELAY_CERT_SHA1: "" }));
  assert.throws(() => config({ ...env, RELAY_CERT_SHA1: "123" }));
  for (const url of [
    "https://user@updates.test/",
    "http://updates.test/",
    "https://updates.test/?token=demo",
  ])
    assert.throws(() => config({ ...env, RELAY_UPDATE_URL: url }));
  const c = config(env);
  assert.equal(c.forceCodeSigning, true);
  assert.equal(c.win.verifyUpdateCodeSignature, true);
  assert.equal(c.win.signtoolOptions.publisherName, env.RELAY_PUBLISHER);
  assert.equal(c.publish[0].url, env.RELAY_UPDATE_URL + "/");
});
test("no updates in demo or developer builds", () => {
  const updates = require("../../updates.cjs");
  for (const demo of [true, false]) {
    const check = updates(
      { getVersion: () => "0", isPackaged: demo },
      null,
      demo,
    );
    assert.equal(check(true).enabled, false);
  }
});

test("packaging rejects brace expansion in the project path", () => {
  const { verifyPaths } = require("../../build-guard.cjs");
  assert.throws(() => verifyPaths(["a/{work}/release"]), /braces/);
  verifyPaths(["release"]);
});
