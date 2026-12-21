// Opt-in integration checks. No workspace, cookies or credentials are loaded.
const { execute } = require("../../engine.cjs");
const assert = require("node:assert/strict");
const payload = { city: "Málaga", text: "東京 👋", id: "001" };
const cases = [
  [
    "Echo",
    "https://postman-echo.com/post",
    (r) => assert.deepEqual(JSON.parse(r.body).json, payload),
  ],
  [
    "HTTPBin",
    "https://httpbin.org/redirect/1",
    (r) => assert.ok(r.hops.length >= 2),
  ],
  [
    "PokéAPI",
    "https://pokeapi.co/api/v2/pokemon/25/",
    (r) => assert.equal(JSON.parse(r.body).name, "pikachu"),
  ],
  [
    "JSONPlaceholder",
    "https://jsonplaceholder.typicode.com/posts/1",
    (r) => assert.equal(JSON.parse(r.body).id, 1),
  ],
];
async function main() {
  for (const [name, url, check] of cases) {
    const request =
      name === "Echo"
        ? {
            url,
            method: "POST",
            header: [{ key: "Content-Type", value: "application/json" }],
            body: { mode: "raw", raw: JSON.stringify(payload) },
          }
        : { url, method: "GET" };
    const rows = [];
    try {
      await execute(
        {
          collection: { info: { name }, item: [{ name, request }] },
          settings: { timeout: 12000 },
        },
        (r) => rows.push(r),
      );
      const r = rows[0];
      if (r.error) throw Error(r.error);
      assert.equal(r.code, 200);
      check(r);
      console.log(
        "PASS",
        name,
        r.code,
        r.bytes,
        "B",
        r.ms,
        "ms",
        r.hops.length,
        "hop(s)",
        r.hops.at(-1)?.connection?.tls?.protocol,
      );
    } catch (e) {
      console.error("FAIL", name, e.message.slice(0, 120));
      process.exitCode = 1;
    }
  }
}
main();
