const test = require("node:test"),
  assert = require("node:assert/strict"),
  http = require("node:http"),
  crypto = require("node:crypto");
const { execute } = require("../../engine.cjs");
const auth = (type, opts) => ({
  type,
  [type]: Object.entries(opts).map(([key, value]) => ({ key, value })),
});
const item = (url, helper, id = "main") => ({
  name: id,
  id,
  request: { method: "GET", url, auth: helper },
});
const group = (...item) => ({ info: { name: "Relay tests" }, item });
async function server(t, fn) {
  const s = http.createServer(fn);
  await new Promise((resolve) => s.listen(0, "127.0.0.1", resolve));
  t.after(() => s.close());
  return "http://127.0.0.1:" + s.address().port;
}
test("redirects preserve duplicate headers, original bytes and connection", async (t) => {
  const base = await server(t, (q, s) => {
    if (q.url === "/go") {
      s.writeHead(302, { Location: "/end" });
      s.end();
      return;
    }
    s.setHeader("X-repeat", ["a", "b"]);
    s.setHeader("Content-Encoding", "gzip");
    s.end(require("node:zlib").gzipSync("café 東京"));
  });
  const rows = [];
  await execute({ collection: group(item(base + "/go")) }, (x) => rows.push(x));
  const r = rows[0];
  assert.equal(r.body, "café 東京");
  assert.deepEqual(
    r.hops.map((x) => x.response.status),
    [302, 200],
  );
  assert.deepEqual(
    r.headers
      .filter((x) => x.key.toLowerCase() === "x-repeat")
      .map((x) => x.value),
    ["a", "b"],
  );
  assert.equal(r.hops[0].connection.addresses.remote.address, "127.0.0.1");
  assert.ok(r.received <= r.completed);
  assert.ok(r.hops.at(-1).response.downloadedBytes > r.bytes);
});
test("pm.execution.runRequest resolves sibling outside selected steps and overrides variables", async (t) => {
  const base = await server(t, (q, s) => s.end(q.url));
  const a = item(base),
    b = item(base + "/{{key}}", null, "other");
  b.request.url = { raw: base + "/{{key}}" };
  a.event = [
    {
      listen: "test",
      script: {
        exec: [
          'const sub=await pm.execution.runRequest("other",{variables:{key:"nested"}});pm.environment.set("answer",sub.text())',
        ],
      },
    },
  ];
  const rows = [];
  const out = await execute(
    { collection: group(a), library: group(a, b) },
    (x) => rows.push(x),
  );
  assert.equal(rows[0].error, undefined);
  assert.equal(out.env.find((v) => v.key === "answer")?.value, "/nested");
});
test("blocked nested OAuth requests are rejected before reaching the server", async (t) => {
  const seen = [];
  const base = await server(t, (q, s) => {
    seen.push(q.url);
    s.end("ok");
  });
  const a = item(base),
    b = item(base + "/blocked", null, "other");
  a.event = [
    {
      listen: "test",
      script: { exec: ['await pm.execution.runRequest("other")'] },
    },
  ];
  await execute(
    { collection: group(a), library: group(a, b), blockedNested: ["other"] },
    () => {},
  );
  assert.deepEqual(seen, ["/"]);
});
test("per-request OAuth renewal and rotation through inherited collection auth", async (t) => {
  const seen = [];
  const base = await server(t, (q, s) => {
    if (q.url === "/token")
      return s.end(
        JSON.stringify({
          access_token: "new",
          refresh_token: "rotated",
          expires_in: 3600,
        }),
      );
    seen.push(q.headers.authorization);
    s.end("ok");
  });
  for (const grant_type of ["client_credentials", "authorization_code"]) {
    const collection = group(item(base));
    collection.auth = auth("oauth2", { id: "managed", accessToken: "expired" });
    const updates = [];
    await execute(
      {
        collection,
        iterations: 2,
        renewals: {
          managed: {
            clientId: "demo",
            grant_type,
            accessTokenUrl: base + "/token",
            refreshToken: grant_type === "authorization_code" ? "old" : "",
            expiresAt: 1,
          },
        },
      },
      () => {},
      (x) => updates.push(x),
    );
    assert.equal(updates.length, 1);
    assert.equal(updates[0].patch.refreshToken, "rotated");
  }
  assert.deepEqual(seen, Array(4).fill("Bearer new"));
});
test("JWT signatures validated independently on the server", async (t) => {
  const key = crypto.randomBytes(48),
    pair = crypto.generateKeyPairSync("rsa", { modulusLength: 2048 }),
    seen = [];
  const base = await server(t, (q, s) => {
    const [h, b, sig] = q.headers.authorization.slice(7).split(".");
    const input = Buffer.from(h + "." + b),
      algorithm = JSON.parse(Buffer.from(h, "base64url")).alg;
    const signature = Buffer.from(sig, "base64url");
    const valid =
      algorithm === "HS256"
        ? crypto
            .createHmac("sha256", key)
            .update(input)
            .digest()
            .equals(signature)
        : crypto.verify(
            "sha256",
            input,
            {
              key: pair.publicKey,
              padding: crypto.constants.RSA_PKCS1_PSS_PADDING,
            },
            signature,
          );
    if (valid && JSON.parse(Buffer.from(b, "base64url")).sub === "demo")
      seen.push(algorithm);
    s.end();
  });
  for (const algorithm of ["HS256", "PS256"]) {
    const helper = auth("jwt", {
      algorithm,
      payload: '{"sub":"demo"}',
      secret: key.toString("base64"),
      isSecretBase64Encoded: true,
      privateKey: pair.privateKey.export({ format: "pem", type: "pkcs8" }),
    });
    await execute({ collection: group(item(base, helper)) }, (r) =>
      assert.ok(!r.error, r.error),
    );
  }
  assert.deepEqual(seen, ["HS256", "PS256"]);
});
test("vault references and explicitly permitted pm.vault scripts", async (t) => {
  const base = await server(t, (q, s) => s.end(q.headers["x-test"]));
  const a = item(base);
  a.request.header = [{ key: "X-Test", value: "{{vault:demo}}" }];
  a.event = [
    {
      listen: "test",
      script: {
        exec: [
          'const v=await pm.vault.get("demo");await pm.vault.set("saved",v+"!");pm.test("match",()=>pm.expect(pm.response.text()).to.equal(v));pm.visualizer.set("<h1>{{title}}</h1>",{title:"OK"})',
        ],
      },
    },
  ];
  for (const scripts of [true, false]) {
    const rows = [];
    const out = await execute(
      {
        collection: group(a),
        vault: { values: [{ key: "demo", value: "example" }], scripts },
      },
      (r) => rows.push(r),
    );
    assert.equal(rows[0].body, "example");
    if (scripts) {
      assert.equal(rows[0].error, undefined);
      assert.equal(rows[0].tests[0].pass, true);
      assert.equal(
        out.vault.values.find((x) => x.key === "saved")?.value,
        "example!",
      );
      assert.equal(rows[0].visualizer?.data.title, "OK");
    } else assert.ok(!out.vault.values.some((x) => x.key === "saved"));
  }
});
test("OAuth errors stop the protected request, no fallback to expired credentials", async (t) => {
  const routes = [];
  const base = await server(t, (q, s) => {
    routes.push(q.url);
    s.writeHead(400);
    s.end('{"error":"invalid_grant"}');
  });
  const collection = group(
    item(
      base + "/business",
      auth("oauth2", { id: "managed", accessToken: "expired" }),
    ),
  );
  await assert.rejects(
    execute(
      {
        collection,
        renewals: {
          managed: {
            clientId: "test",
            accessTokenUrl: base + "/token",
            refreshToken: "stale",
            expiresAt: 1,
          },
        },
      },
      () => {},
    ),
    /invalid_grant/,
  );
  assert.deepEqual(routes, ["/token"]);
});
test("typed runner data and latency percentiles", async () => {
  const { convertRows, stats } = await import("../../runner-data.mjs");
  assert.deepEqual(
    convertRows(
      [{ id: "0001", valid: "true", amount: "4.50", obj: '{"k":"ñ"}' }],
      { id: "Text", amount: "Number", valid: "Boolean", obj: "JSON" },
    ),
    [{ id: "0001", amount: 4.5, valid: true, obj: { k: "ñ" } }],
  );
  assert.throws(
    () => convertRows([{ id: "9223372036854775807" }], { id: "Number" }),
    /Row 1/,
  );
  assert.throws(() => convertRows([{ ok: "yes" }], { ok: "Boolean" }), /Row 1/);
  assert.equal(
    stats(Array.from({ length: 100 }, (_, ms) => ({ ms: ms + 1 }))).p95,
    95,
  );
});
test("timeouts and token lifetimes are independent", async () => {
  const { issued, nextGrant } = await import("../../tokens.mjs");
  const p = issued(
    { access_token: "new", expires_in: 100 },
    { refreshToken: "retain" },
    1000,
  );
  assert.equal(nextGrant(p, 90000), undefined);
  assert.equal(nextGrant(p, 91000), "refresh_token");
  assert.equal(p.refreshToken, "retain");
  assert.equal(nextGrant({ ...p, autoRefresh: "off" }, 101001), undefined);
  assert.throws(
    () => nextGrant({ expiresAt: 1, grant_type: "authorization_code" }),
    /expired/,
  );
});
test("JWT signing failure prevents sending an unsigned request", async (t) => {
  let sent = 0;
  const base = await server(t, (q, s) => {
    sent++;
    s.end("unexpected");
  });
  for (const params of [
    { algorithm: "HS256", secret: "", payload: "{}" },
    { algorithm: "PS256", privateKey: "invalid", payload: "{}" },
    { algorithm: "HS256", secret: "example", payload: "{" },
  ]) {
    const rows = [];
    await execute(
      { collection: group(item(base, auth("jwt", params))) },
      (row) => rows.push(row),
    ).catch((e) => rows.push({ error: e.message }));
    assert.equal(sent, 0);
    assert.match(rows[0].error, /sign|abort|token/i);
  }
});
test("JWT and OAuth query modes use the selected parameter name", async (t) => {
  const seen = [];
  const base = await server(t, (q, s) => {
    seen.push(q.url);
    s.end("ok");
  });
  await execute(
    {
      collection: group(
        item(
          base,
          auth("jwt", {
            algorithm: "HS256",
            secret: "private".repeat(7),
            payload: "{}",
            addTokenTo: "queryParam",
            queryParamKey: "signed",
          }),
          "jwt",
        ),
        item(
          base,
          auth("oauth2", { accessToken: "example", addTokenTo: "queryParams" }),
          "oauth",
        ),
      ),
    },
    () => {},
  );
  assert.match(seen[0], /^\/\?signed=ey/);
  assert.equal(seen[1], "/?access_token=example");
});
test("retry only failed rows or replay full dependencies with the original input", async (t) => {
  const seen = [];
  const base = await server(t, (q, s) => {
    seen.push(q.url);
    s.end("ok");
  });
  const first = item(base + "/init/{{v}}", null, "init");
  first.event = [
    {
      listen: "test",
      script: {
        exec: ['pm.environment.set("next",pm.iterationData.get("v")+1)'],
      },
    },
  ];
  const last = item(base + "/result/{{next}}", null, "final");
  const collection = group(first, last);
  const rows = [];
  await execute(
    {
      collection,
      retry: [
        { id: "final", iteration: 2, data: { v: 41 }, all: true },
        { id: "final", iteration: 5, data: { v: 75 }, all: true },
      ],
    },
    (r) => rows.push(r),
  );
  assert.deepEqual(seen, ["/init/41", "/result/42", "/init/75", "/result/76"]);
  assert.deepEqual(
    rows.map((x) => x.iteration),
    [2, 2, 5, 5],
  );
  await execute(
    { collection, retry: [{ id: "init", iteration: 6, data: { v: 99 } }] },
    (r) => rows.push(r),
  );
  assert.equal(seen.length, 5);
  assert.equal(seen.at(-1), "/init/99");
});
test("credential fields survive form encoding and a new refresh URL", async (t) => {
  const params = [];
  const base = await server(t, async (q, s) => {
    let data = "";
    for await (const b of q) data += b;
    params.push({
      path: q.url,
      body: Object.fromEntries(new URLSearchParams(data)),
    });
    s.setHeader("Content-type", "application/x-www-form-urlencoded");
    s.end("access_token=test%2B1&expires_in=1800");
  });
  const token = await require("../../oauth.cjs")({
    clientId: "Málaga 日",
    clientSecret: "s&=+ %",
    grant_type: "refresh_token",
    client_authentication: "body",
    refreshToken: "r+1",
    accessTokenUrl: base + "/initial",
    refreshUrl: base + "/renew",
    resource: "api://demo",
  });
  assert.equal(token.access_token, "test+1");
  assert.deepEqual(params, [
    {
      path: "/renew",
      body: {
        client_id: "Málaga 日",
        client_secret: "s&=+ %",
        grant_type: "refresh_token",
        refresh_token: "r+1",
        resource: "api://demo",
      },
    },
  ]);
});
test("pm.sendRequest, local scope, JSON Schema and skipRequest keep the primary result", async (t) => {
  const seen = [];
  const base = await server(t, (q, s) => {
    seen.push(q.url);
    s.setHeader("Content-type", "application/json");
    s.end(JSON.stringify({ name: q.url }));
  });
  const skipped = item(base + "/skip", null, "skipped");
  skipped.event = [
    { listen: "prerequest", script: { exec: ["pm.execution.skipRequest()"] } },
  ];
  const a = item(base + "/main", null, "primary");
  a.event = [
    {
      listen: "prerequest",
      script: {
        exec: [
          'pm.variables.set("local","example");pm.request.headers.upsert({key:"X-Value",value:pm.variables.replaceIn("{{local}}")})',
        ],
      },
    },
    {
      listen: "test",
      script: {
        exec: [
          'pm.test("Schema",()=>pm.response.to.have.jsonSchema({type:"object",required:["name"]}))',
          "const result=await pm.sendRequest(" +
            JSON.stringify(base + "/extra") +
            ")",
          'pm.test("Nested",()=>pm.expect(result.json().name).to.equal("/extra"))',
          'pm.test("Primary",()=>pm.expect(pm.response.json().name).to.equal("/main"))',
          'pm.test("Info",()=>pm.expect(pm.info.requestName).to.equal("primary"))',
          'pm.test.skip("Optional",()=>{})',
        ],
      },
    },
  ];
  const rows = [];
  await execute({ collection: group(skipped, a) }, (r) => rows.push(r));
  assert.deepEqual(seen, ["/main", "/extra"]);
  const row = rows.at(-1);
  assert.equal(row.error, undefined);
  assert.equal(row.tests.filter((x) => x.pass && !x.skip).length, 4);
  assert.equal(row.tests.filter((x) => x.skip).length, 1);
  assert.equal(JSON.parse(row.body).name, "/main");
  assert.equal(JSON.parse(row.scriptRequests[0].body).name, "/extra");
  assert.equal(
    row.hops
      .at(-1)
      .request.headers.find((x) => x.key.toLowerCase() === "x-value")?.value,
    "example",
  );
});

test("revoke uses form encoding and configured OAuth client authentication", async (t) => {
  const oauth = require("../../oauth.cjs"),
    seen = [];
  const revocationUrl = await server(t, async (q, s) => {
    let raw = "";
    for await (const part of q) raw += part;
    seen.push([
      q.method,
      q.headers.authorization,
      Object.fromEntries(new URLSearchParams(raw)),
    ]);
    s.end();
  });
  const opts = {
    revocationUrl,
    clientId: "id",
    clientSecret: "s:e",
    refreshToken: "r+東京",
    accessToken: "á&=",
  };
  await oauth.revoke(opts, "refresh_token");
  await oauth.revoke(
    { ...opts, client_authentication: "body" },
    "access_token",
  );
  assert.deepEqual(seen, [
    [
      "POST",
      "Basic " + Buffer.from("id:s%3Ae").toString("base64"),
      { token: "r+東京", token_type_hint: "refresh_token" },
    ],
    [
      "POST",
      undefined,
      {
        client_id: "id",
        client_secret: "s:e",
        token: "á&=",
        token_type_hint: "access_token",
      },
    ],
  ]);
});
test("reject unconfirmed revocation including a redirect and HTML sign-in", async (t) => {
  const { revoke } = require("../../oauth.cjs");
  let hits = 0;
  const base = await server(t, (q, s) => {
    hits++;
    if (q.url === "/redirect") s.writeHead(307, { Location: "/next" });
    s.end(
      q.url === "/html"
        ? "<html>Login</html>"
        : '{"error":"unauthorized_client"}',
    );
  });
  for (const path of ["/redirect", "/html", "/error"])
    await assert.rejects(
      revoke(
        {
          revocationUrl: base + path,
          clientId: "client",
          accessToken: "access",
        },
        "access_token",
      ),
    );
  assert.equal(hits, 3);
});
test("provider logout sends only client ID to the browser", async () => {
  const { logout } = require("../../oauth.cjs");
  const seen = [],
    open = async (u) => seen.push(u);
  const opts = {
    logoutUrl: "https://example.test/logout",
    clientId: "a +",
    clientSecret: "secret",
    accessToken: "access",
    refreshToken: "refresh",
  };
  await logout(opts, open);
  for (const logoutUrl of [
    "http://example.test/logout",
    "https://example.test/logout?x=1",
    "https://u:p@example.test/",
  ])
    await assert.rejects(logout({ ...opts, logoutUrl }, open));
  assert.deepEqual(seen, ["https://example.test/logout?client_id=a+%2B"]);
});
test("PKCE cancellation releases the callback port", async (t) => {
  const oauth = require("../../oauth.cjs");
  const temp = http.createServer();
  await new Promise((r) => temp.listen(0, "127.0.0.1", r));
  const port = temp.address().port;
  await new Promise((r) => temp.close(r));
  const opts = {
    authUrl: "https://example.test/auth",
    accessTokenUrl: "https://example.test/token",
    clientId: "id",
    grant_type: "authorization_code",
    redirect_uri: "http://127.0.0.1:" + port + "/cb",
  };
  for (let i = 0; i < 2; i++) {
    const c = new AbortController();
    await assert.rejects(
      oauth(opts, async () => c.abort(), c.signal),
      /cancelled/,
    );
  }
});
test("rotate shared profile across drafts, saved requests, folders and cache without changing another profile", async () => {
  const { syncProfile } = await import("../../tokens.mjs");
  const make = (id = "p") =>
    auth("oauth2", { relayTokenId: id, accessToken: "old", refreshToken: "r" });
  const a = item("http://localhost", make()),
    b = item("http://localhost", make("other"), "other");
  const parent = { ...group(a, b), auth: make() };
  const saved = structuredClone(a),
    cache = new WeakMap([[a.request, new Map([["oauth2", make()]])]]);
  const w = {
    collections: [parent],
    pending: { "r:main": { original: saved } },
    oauthTokens: [{ id: "p", patch: {} }],
  };
  const val = (x) => x.oauth2.find((v) => v.key === "accessToken").value;
  const all = [
    parent.auth,
    a.request.auth,
    saved.request.auth,
    cache.get(a.request).get("oauth2"),
  ];
  syncProfile(w, "p", { accessToken: "renewed" }, cache);
  assert.ok(all.every((x) => val(x) === "renewed"));
  syncProfile(w, "p", null, cache);
  assert.ok(all.every((x) => val(x) === ""));
  assert.equal(val(b.request.auth), "old");
  assert.equal(w.oauthTokens.length, 0);
});

test("pm.require resolves enabled collection modules and reports unknown names", async (t) => {
  const base = await server(t, (q, s) => s.end('{"id":42}'));
  const a = item(base);
  a.event = [
    {
      listen: "test",
      script: {
        exec: [
          'const m=pm.require("@local/helpers");pm.test("module",()=>pm.expect(m.readId(pm.response)).to.equal(42))',
          'pm.test("cache",()=>pm.expect(pm.require("@local/helpers")).to.equal(m))',
          'pm.test("disabled",()=>pm.expect(()=>pm.require("off")).to.throw())',
          'pm.test("unknown",()=>pm.expect(()=>pm.require("missing")).to.throw())',
        ],
      },
    },
  ];
  const rows = [];
  const packages = [
    {
      name: "@local/helpers",
      source: "module.exports = { readId: response => response.json().id }",
    },
    { name: "off", source: "module.exports = {}", disabled: true },
  ];
  await execute({ collection: group(a), packages }, (x) => rows.push(x));
  assert.equal(rows[0].error, undefined);
  assert.equal(
    rows[0].tests.filter((t) => t.pass).length,
    4,
    JSON.stringify(rows[0].tests),
  );
  await assert.rejects(
    execute(
      { collection: group(a), packages: [packages[0], packages[0]] },
      () => {},
    ),
    /Duplicate/,
  );
});

test("per-step redirects, method retention, cookie isolation and quiet logs", async (t) => {
  const seen = [];
  const base = await server(t, (q, s) => {
    seen.push([q.method, q.url, q.headers.cookie]);
    if (q.url === "/go")
      s.writeHead(302, { Location: "/next", "Set-Cookie": "id=one; Path=/" });
    s.end("ok");
  });
  const a = item(base + "/go"),
    b = item(base + "/go", null, "b"),
    c = item(base + "/end", null, "c");
  a.relay = { redirect: false };
  b.relay = { redirect: true };
  b.request.method = "POST";
  b.protocolProfileBehavior = { followOriginalHttpMethod: true };
  c.relay = { cookies: false };
  c.event = [{ listen: "test", script: { exec: ["console.log('no logs')"] } }];
  const rows = [];
  await execute({ collection: group(a, b, c), quiet: true }, (r) =>
    rows.push(r),
  );
  assert.deepEqual(
    rows.map((r) => r.code),
    [302, 200, 200],
  );
  assert.equal(seen[2][0], "POST");
  assert.equal(seen[3][2], undefined);
  assert.deepEqual(rows[2].logs, []);
});
test("independent script stop and setNextRequest branching", async (t) => {
  const base = await server(t, (q, s) => s.end("ok"));
  const a = item(base),
    b = item(base, null, "b"),
    c = item(base, null, "c");
  a.event = [
    { listen: "test", script: { exec: ['pm.execution.setNextRequest("c")'] } },
  ];
  let rows = [];
  await execute({ collection: group(a, b, c) }, (r) => rows.push(r));
  assert.deepEqual(
    rows.map((x) => x.id),
    ["main", "c"],
  );
  a.event[0].script.exec = ['throw Error("broken")'];
  rows = [];
  await execute({ collection: group(a, b), stopScripts: true }, (r) =>
    rows.push(r),
  );
  assert.equal(rows.length, 1);
  assert.ok(rows[0].error);
});

test("discovery validates issuer and OAuth extras are specific to their stage", async (t) => {
  const oauth = require("../../oauth.cjs"),
    seen = [];
  const base = await server(t, async (q, s) => {
    if (q.method === "GET")
      return s.end(
        JSON.stringify({
          issuer: base,
          token_endpoint: base + "/token",
          authorization_endpoint: base + "/login",
        }),
      );
    let raw = "";
    for await (const part of q) raw += part;
    seen.push([
      q.url,
      q.headers["x-tenant"],
      new URLSearchParams(raw).get("region"),
    ]);
    s.end(JSON.stringify({ access_token: "test" }));
  });
  const result = await oauth.discover(base);
  assert.equal(result.authUrl, base + "/login");
  await assert.rejects(oauth.discover(base + "/invalid"), /mismatch/);
  const opts = {
    ...result,
    grant_type: "client_credentials",
    clientId: "demo",
    extraParams: [
      { stage: "token", in: "body", key: "region", value: "México" },
      { stage: "token", in: "header", key: "X-Tenant", value: "test" },
      { stage: "refresh", in: "query", key: "custom", value: "a&b" },
    ],
  };
  await oauth(opts);
  await oauth({ ...opts, grant_type: "refresh_token", refreshToken: "r" });
  assert.deepEqual(seen, [
    ["/token", "test", "México"],
    ["/token?custom=a%26b", undefined, null],
  ]);
  await assert.rejects(
    oauth({
      ...opts,
      extraParams: [
        { stage: "token", in: "query", key: "client_secret", value: "x" },
      ],
    }),
    /Reserved/,
  );
});

test("temporary read retry preserves data and never repeats POST or scripted requests", async (t) => {
  const seen = [];
  const base = await server(t, (q, s) => {
    seen.push(q.url);
    s.statusCode = seen.filter((x) => x === q.url).length === 1 ? 503 : 200;
    s.end("body");
  });
  const a = item(base + "/{{id}}"),
    b = item(base + "/post", null, "post"),
    c = item(base + "/script", null, "script");
  b.request.method = "POST";
  c.event = [
    {
      listen: "test",
      script: { exec: ["pm.environment.set('updated',true)"] },
    },
  ];
  const rows = [];
  await execute(
    { collection: group(a, b, c), retryTransient: 2, data: [{ id: "001" }] },
    (x) => rows.push(x),
  );
  assert.deepEqual(seen, ["/001", "/post", "/script", "/001"]);
  assert.equal(rows.at(-1).code, 200);
  assert.equal(rows.at(-1).attempt, 2);
});

test("per-request timeout is reset on the next step", async (t) => {
  const base = await server(t, (q, s) => setTimeout(() => s.end("done"), 170));
  const a = item(base),
    b = item(base, null, "second");
  a.relay = { timeout: 45 };
  const rows = [];
  await execute({ collection: group(a, b), settings: { timeout: 2000 } }, (r) =>
    rows.push(r),
  );
  assert.equal(rows.length, 2);
  assert.ok(rows[0].error);
  assert.equal(rows[1].code, 200);
});
test("manual and disabled system headers preserve intended raw bytes", async (t) => {
  const seen = [];
  const base = await server(t, async (q, s) => {
    let buf = [];
    for await (const c of q) buf.push(c);
    seen.push({ headers: q.headers, body: Buffer.concat(buf) });
    s.end("ok");
  });
  const a = item(base),
    b = item(base, null, "second");
  for (const node of [a, b]) {
    node.request.method = "POST";
    node.request.body = {
      mode: "raw",
      raw: "Málaga 東京 👋",
      options: { raw: { language: "json" } },
    };
    node.protocolProfileBehavior = {
      disabledSystemHeaders: { "content-type": true, "accept-encoding": true },
    };
  }
  b.request.header = [{ key: "Content-Type", value: "text/plain" }];
  await execute({ collection: group(a, b) }, () => {});
  assert.equal(seen[0].headers["content-type"], undefined);
  assert.equal(seen[0].headers["accept-encoding"], undefined);
  assert.equal(seen[1].headers["content-type"], "text/plain");
  for (const x of seen)
    assert.deepEqual(x.body, Buffer.from(a.request.body.raw));
});

test("sandbox API coverage and concurrent pm.sendRequest preserve primary response", async (t) => {
  const base = await server(t, (req, s) => {
    s.setHeader("Content-Type", "application/json");
    s.end(JSON.stringify({ path: req.url }));
  });
  const paths = [
    ...["environment", "collectionVariables", "globals", "variables"].flatMap(
      (scope) =>
        ["set", "get", "has", "unset", "toObject", "replaceIn", "clear"].map(
          (m) => scope + "." + m,
        ),
    ),
    "execution.setNextRequest",
    "execution.runRequest",
    "execution.skipRequest",
    "require",
    "test",
    "test.skip",
    "test.index",
    "expect",
    "sendRequest",
    "visualizer.set",
    "visualizer.clear",
    "vault.get",
    "vault.set",
    "vault.unset",
    "cookies.jar",
    "cookies.get",
    "cookies.has",
    "cookies.toObject",
    "request.headers.upsert",
    "request.headers.remove",
    "request.headers.add",
    "request.url.toString",
    "response.json",
    "response.text",
    "response.headers.get",
    "iterationData.get",
    "iterationData.has",
    "iterationData.toObject",
  ];
  const a = item(base + "/parent");
  a.event = [
    {
      listen: "test",
      script: {
        exec: [
          "const methods=" + JSON.stringify(paths),
          'pm.test("sandbox API",()=>pm.expect(methods.filter(k=>typeof k.split(".").reduce((v,p)=>v?.[p],pm)!=="function")).to.eql([]))',
          'const subs=await Promise.all(["/first","/second"].map(path=>pm.sendRequest(' +
            JSON.stringify(base) +
            "+path)))",
          'pm.test("parallel",()=>pm.expect(subs.map(v=>v.json().path)).to.eql(["/first","/second"]))',
          'pm.test("parent",()=>pm.expect(pm.response.json().path).to.equal("/parent"))',
        ],
      },
    },
  ];
  const rows = [];
  await execute(
    { collection: group(a), vault: { scripts: true, values: [] } },
    (x) => rows.push(x),
  );
  assert.equal(rows[0].error, undefined);
  assert.equal(
    rows[0].tests.filter((t) => t.pass).length,
    3,
    JSON.stringify(rows[0].tests),
  );
  assert.equal(rows[0].scriptRequests.length, 2);
  assert.equal(JSON.parse(rows[0].body).path, "/parent");
});
