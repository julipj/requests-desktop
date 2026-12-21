// Install reference locally via npm install --prefix .smoke/reference newman@6.2.1 --ignore-scripts --no-save
const newman = require("../../.smoke/reference/node_modules/newman"),
  { execute } = require("../../engine.cjs"),
  http = require("node:http"),
  assert = require("node:assert/strict");
const seen = [];
const server = http.createServer(async (q, s) => {
  let buf = [];
  for await (const chunk of q) buf.push(chunk);
  seen.push({
    method: q.method,
    url: q.url,
    body: Buffer.concat(buf).toString("base64"),
    auth: q.headers.authorization,
    custom: q.headers["x-tenant"],
    cookie: q.headers.cookie,
    type: q.headers["content-type"],
  });
  s.setHeader("Content-Type", "application/json");
  if (q.method === "POST") s.setHeader("Set-Cookie", "demo=ok; Path=/");
  s.end(JSON.stringify({ id: q.url.split("/").pop(), ok: true }));
});
async function check() {
  await new Promise((r) => server.listen(0, "127.0.0.1", r));
  try {
    const auth = {
      type: "basic",
      basic: [
        { key: "username", value: "user" },
        { key: "password", value: "example" },
      ],
    };
    const request = (name, method, path, body) => ({
      name,
      request: {
        method,
        url: "{{host}}/" + path,
        header: [{ key: "X-Tenant", value: "{{region}}" }],
        body,
      },
      event: [
        {
          listen: "test",
          script: {
            type: "text/javascript",
            exec: [
              'pm.test("OK",()=>pm.response.to.have.status(200))',
              'pm.environment.set("last",pm.response.json().id)',
            ],
          },
        },
      ],
    });
    const collection = {
      info: {
        name: "Parity",
        schema:
          "https://schema.getpostman.com/json/collection/v2.1.0/collection.json",
      },
      auth,
      variable: [{ key: "region", value: "default" }],
      item: [
        {
          name: "Workflow",
          item: [
            request("create", "POST", "start/{{id}}", {
              mode: "raw",
              raw: '{"text":"Málaga 東京 👋","id":"{{id}}"}',
              options: { raw: { language: "json" } },
            }),
            request("read", "GET", "next/{{last}}?tag=a&tag=b&subject=niño"),
            request("form", "PUT", "form/{{id}}", {
              mode: "urlencoded",
              urlencoded: [
                { key: "msg", value: "a+b & ñ" },
                { key: "id", value: "{{id}}" },
              ],
            }),
          ],
        },
      ],
    };
    const env = [
        { key: "host", value: "http://127.0.0.1:" + server.address().port },
        { key: "region", value: "es" },
      ],
      data = [{ id: "001" }, { id: "002" }];
    const result = await new Promise((ok, fail) =>
      newman.run(
        {
          collection: structuredClone(collection),
          environment: { values: structuredClone(env) },
          iterationData: data,
          iterationCount: data.length,
          reporters: [],
          timeoutRequest: 5000,
        },
        (e, result) => (e ? fail(e) : ok(result)),
      ),
    );
    assert.equal(result.run.failures.length, 0);
    const reference = seen.splice(0);
    assert.equal(reference.length, 6);
    if (process.argv.includes("--desktop")) {
      await require("./desktop-check.cjs")(async (p, click) => {
        const file = (name, value) => ({
          name,
          mimeType: "application/json",
          buffer: Buffer.from(JSON.stringify(value)),
        });
        await click("Import");
        await p.locator('input[accept*=".zip"]').setInputFiles([
          file("demo.postman_collection.json", collection),
          file("demo.postman_environment.json", {
            name: "Parity QA",
            _postman_variable_scope: "environment",
            values: env,
          }),
        ]);
        await click("Import items");
        await click("Runner");
        await p.locator(".runConfig .drop:visible").last().click();
        await p.getByRole("option", { name: "Parity QA", exact: true }).click();
        await p
          .locator('article.Runner input[type="file"]')
          .setInputFiles(file("data.json", data));
        await p.waitForSelector("td");
        await click("Run collection");
        await p.getByText("Results · 6 requests · 0 failed").waitFor();
        assert.deepEqual(seen.splice(0), reference);
        console.log(
          "Desktop collection and environment import matches Newman for all 6 requests",
        );
      });
    }
    const rows = [];
    const out = await execute(
      { collection, env, data, iterations: data.length },
      (x) => rows.push(x),
    );
    assert.deepEqual(seen, reference);
    assert.equal(
      rows.flatMap((r) => r.tests).filter((t) => t.pass).length,
      result.run.stats.assertions.total,
    );
    assert.equal(
      out.env.find((v) => v.key === "last").value,
      result.environment.get("last"),
    );
    console.log(
      "Newman 6.2.1 and Relay agree on 6 requests, payload bytes, auth, cookies, headers, query, iteration order, assertions and final environment",
    );
  } finally {
    server.closeAllConnections();
    server.close();
  }
}
check().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
