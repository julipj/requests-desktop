const test = require("node:test");
const assert = require("node:assert/strict");
const http = require("node:http");
const { execute } = require("../../engine.cjs");
test("CSV rows, inherited auth, cookies, pm.test and environment chaining", async (t) => {
  const server = http.createServer((req, res) => {
    if (req.url.startsWith("/start/"))
      res.setHeader("Set-Cookie", "session=demo; Path=/");
    res.end(
      JSON.stringify({
        id: req.url.split("/").pop(),
        cookie: req.headers.cookie,
        auth: req.headers.authorization,
      }),
    );
  });
  await new Promise((r) => server.listen(0, "127.0.0.1", r));
  t.after(() => server.close());
  const base = "http://127.0.0.1:" + server.address().port;
  const collection = {
    info: { name: "Example" },
    auth: { type: "bearer", bearer: [{ key: "token", value: "demo" }] },
    item: [
      {
        name: "Start",
        request: { method: "GET", url: base + "/start/{{input}}" },
        event: [
          {
            listen: "test",
            script: {
              type: "text/javascript",
              exec: [
                'pm.environment.set("id",pm.response.json().id);pm.test("ok",()=>pm.response.to.have.status(200))',
              ],
            },
          },
        ],
      },
      { name: "Next", request: { method: "GET", url: base + "/next/{{id}}" } },
    ],
  };
  const rows = [];
  const out = await execute(
    { collection, data: [{ input: "42" }, { input: "76" }], iterations: 2 },
    (r) => rows.push(r),
  );
  assert.equal(rows.length, 4);
  assert.equal(rows[0].tests[0].pass, true);
  assert.deepEqual(JSON.parse(rows[1].body), {
    id: "42",
    cookie: "session=demo",
    auth: "Bearer demo",
  });
  assert.equal(JSON.parse(rows[3].body).id, "76");
  assert.equal(out.env.find((v) => v.key === "id").value, "76");
  assert.equal(out.cookies.cookies.length, 1);
});
test("script updates retain secret labels in their own scopes", async (t) => {
  const server = http.createServer((req, res) => res.end("ok"));
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  t.after(() => server.close());
  const secret = (key) => ({ key, value: "synthetic", type: "secret" });
  const out = await execute(
    {
      env: [secret("local")],
      globals: [secret("global"), { key: "local", value: "plain" }],
      collection: {
        info: { name: "Masking" },
        variable: [secret("shared")],
        item: [
          {
            name: "Update",
            request: {
              method: "GET",
              url: "http://127.0.0.1:" + server.address().port,
            },
            event: [
              {
                listen: "test",
                script: {
                  type: "text/javascript",
                  exec: [
                    'pm.environment.set("local","new");',
                    'pm.globals.set("global","new");',
                    'pm.collectionVariables.set("shared","new");',
                  ],
                },
              },
            ],
          },
        ],
      },
    },
    () => {},
  );
  for (const rows of [out.env, out.globals, out.variable]) {
    assert.equal(rows[0].value, "new");
    assert.equal(rows[0].type, "secret");
  }
  assert.notEqual(out.globals[1].type, "secret");
});
test("authorization handlers, OAuth token exchange and refresh against loopback", async (t) => {
  const token = require("../../oauth.cjs");
  const server = http.createServer((req, res) => {
    if (req.url === "/token") {
      let s = "";
      req.on("data", (d) => (s += d));
      req.on("end", () =>
        res.end(
          JSON.stringify({
            access_token: new URLSearchParams(s).get("grant_type"),
          }),
        ),
      );
      return;
    }
    if (req.url === "/digest" && !req.headers.authorization) {
      res.writeHead(401, {
        "WWW-Authenticate":
          'Digest realm="example", nonce="123", qop="auth", algorithm=MD5',
      });
      res.end();
      return;
    }
    res.end(req.headers.authorization || req.headers["x-key"] || "");
  });
  await new Promise((r) => server.listen(0, "127.0.0.1", r));
  t.after(() => server.close());
  const base = "http://127.0.0.1:" + server.address().port;
  for (const grant_type of ["client_credentials", "refresh_token"]) {
    const result = await token({
      accessTokenUrl: base + "/token",
      grant_type,
      clientId: "test",
      clientSecret: "demo",
      refreshToken: "fake",
    });
    assert.equal(result.access_token, grant_type);
  }
  const cases = {
    basic: [{ username: "user", password: "pass" }, /^Basic /],
    apikey: [{ key: "X-Key", value: "demo", in: "header" }, /^demo$/],
    oauth2: [{ accessToken: "test" }, /^Bearer test$/],
    digest: [{ username: "user", password: "pass" }, /^Digest /],
    jwt: [
      {
        algorithm: "HS256",
        secret: "demo".repeat(10),
        payload: "{}",
        header: "",
        addTokenTo: "header",
        headerPrefix: "Bearer",
      },
      /^Bearer ey/,
    ],
    awsv4: [
      {
        accessKey: "demo",
        secretKey: "demo",
        service: "execute-api",
        region: "us-east-1",
      },
      /^AWS4-HMAC-SHA256/,
    ],
  };
  for (const [type, [config, pattern]] of Object.entries(cases))
    await t.test(type, async () => {
      const auth = {
        type,
        [type]: Object.entries(config).map(([key, value]) => ({ key, value })),
      };
      const rows = [];
      await execute(
        {
          collection: {
            info: { name: "Example" },
            item: [
              {
                name: type,
                request: { method: "GET", url: base + "/" + type, auth },
              },
            ],
          },
        },
        (r) => rows.push(r),
      );
      assert.match(rows[0].body || "", pattern, rows[0].error);
    });
});
test("folder order and Postman import", async () => {
  const { subset, flatten, importDoc } = await import("../../model.mjs");
  const [{ value: c }, { value: env }] = importDoc([
    {
      info: { name: "Demo" },
      item: [
        {
          name: "Folder",
          auth: { type: "noauth" },
          item: [
            { name: "a", request: "https://example.test/a" },
            { name: "b", request: "https://example.test/b" },
          ],
        },
      ],
    },
    { name: "Env", values: [{ key: "id", value: "test", enabled: false }] },
  ]);
  const chosen = subset(
    c,
    flatten(c)
      .filter((x) => x.item.request)
      .map((x) => x.item.id)
      .reverse(),
  );
  assert.equal(chosen.item[0].item[0].name, "b");
  assert.equal(chosen.item[0].auth.type, "noauth");
  assert.equal(env.values[0].disabled, true);
});
async function local(t, server) {
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  t.after(() => server.close());
  return "127.0.0.1:" + server.address().port;
}
async function request(t, url, opts = {}, extra = {}) {
  const rows = [];
  await execute(
    {
      ...opts,
      collection: {
        info: { name: "Example" },
        item: [
          { name: "Network test", request: { method: "GET", url, ...extra } },
        ],
      },
    },
    (r) => rows.push(r),
  );
  return rows[0];
}
test("OAuth PKCE callback and challenge use the same verifier", async (t) => {
  const hash = (s) =>
    require("node:crypto").createHash("sha256").update(s).digest("base64url");
  let challenge;
  const host = await local(
    t,
    http.createServer((req, res) => {
      let raw = "";
      req.on("data", (d) => (raw += d));
      req.on("end", () => {
        const fields = new URLSearchParams(raw);
        if (
          fields.get("code") === "auth-code" &&
          hash(fields.get("code_verifier")) === challenge
        )
          res.end(JSON.stringify({ access_token: "ok" }));
        else res.end("{}");
      });
    }),
  );
  const result = await require("../../oauth.cjs")(
    {
      accessTokenUrl: "http://" + host + "/token",
      authUrl: "http://" + host + "/auth",
      clientId: "local",
      grant_type: "authorization_code",
    },
    async (link) => {
      const params = new URL(link).searchParams;
      challenge = params.get("code_challenge");
      const response = await fetch(
        params.get("redirect_uri") +
          "?state=" +
          params.get("state") +
          "&code=auth-code",
      );
      assert.equal(response.status, 200);
    },
  );
  assert.equal(result.access_token, "ok");
});
test("HTTP proxy applies the selected host and port", async (t) => {
  const host = await local(
    t,
    http.createServer((req, res) => res.end("proxy " + req.url)),
  );
  const row = await request(t, "http://127.0.0.1:1/path", {
    settings: {
      proxy: { enabled: true, host: "127.0.0.1", port: host.split(":")[1] },
    },
  });
  assert.match(row.body || "", /^proxy http:\/\/127.0.0.1:1\/path/, row.error);
});
test("local client certificate", async (t) => {
  const fs = require("node:fs"),
    path = require("node:path");
  const openssl =
    process.platform === "win32"
      ? "C:/Program Files/Git/usr/bin/openssl.exe"
      : "openssl";
  if (process.platform === "win32" && !fs.existsSync(openssl))
    return t.skip("OpenSSL not found");
  const folder = fs.mkdtempSync(
    path.join(require("node:os").tmpdir(), "relay-"),
  );
  const crt = path.join(folder, "local.crt"),
    key = path.join(folder, "local.key"),
    pfx = path.join(folder, "local.pfx");
  t.after(() => {
    for (const f of [crt, key, pfx]) if (fs.existsSync(f)) fs.unlinkSync(f);
    fs.rmdirSync(folder);
  });
  require("node:child_process").execFileSync(
    openssl,
    [
      "req",
      "-new",
      "-newkey",
      "rsa:2048",
      "-x509",
      "-days",
      "1",
      "-nodes",
      "-subj",
      "/CN=localhost",
      "-addext",
      "subjectAltName=IP:127.0.0.1",
      "-keyout",
      key,
      "-out",
      crt,
    ],
    { stdio: "pipe" },
  );
  const host = await local(
    t,
    require("node:https").createServer(
      {
        cert: fs.readFileSync(crt),
        key: fs.readFileSync(key),
        ca: fs.readFileSync(crt),
        requestCert: true,
        rejectUnauthorized: true,
      },
      (req, res) => {
        if (req.url === "/token" || req.url === "/revoke") {
          assert.equal(req.socket.getPeerCertificate().subject.CN, "localhost");
          assert.equal(req.headers["proxy-authorization"], undefined);
          req.resume();
          return res.end(
            req.url === "/token"
              ? JSON.stringify({ access_token: "verified", expires_in: 3600 })
              : "",
          );
        }
        res.end(req.socket.getPeerCertificate().subject.CN);
      },
    ),
  );
  const row = await request(t, "https://" + host + "/api", {
    files: { cert: crt, key },
    settings: {
      verify: false,
      certificates: [{ host, cert: "cert", key: "key" }],
    },
  });
  assert.equal(row.body, "localhost", row.error);
  await t.test("PFX client certificate", async () => {
    require("node:child_process").execFileSync(
      openssl,
      [
        "pkcs12",
        "-export",
        "-in",
        crt,
        "-inkey",
        key,
        "-out",
        pfx,
        "-passout",
        "pass:local-test",
      ],
      { stdio: "pipe" },
    );
    const r = await request(t, "https://" + host + "/pfx", {
      files: { bundle: pfx },
      settings: {
        verify: false,
        certificates: [{ host, pfx: "bundle", passphrase: "local-test" }],
      },
    });
    assert.equal(r.body, "localhost", r.error);
    assert.ok(r.hops.at(-1).connection?.tls?.protocol);
  });
  await t.test(
    "OAuth with verified TLS, CA, client PFX and CONNECT proxy",
    async (child) => {
      const oauth = require("../../oauth.cjs");
      const opts = {
        grant_type: "client_credentials",
        clientId: "client",
        accessTokenUrl: "https://" + host + "/token",
        revocationUrl: "https://" + host + "/revoke",
        accessToken: "verified",
      };
      const network = {
        settings: {
          oauthCA: "ca",
          certificates: [{ host, pfx: "bundle", passphrase: "local-test" }],
        },
        files: { ca: crt, bundle: pfx },
      };
      assert.equal(
        (await oauth(opts, undefined, undefined, network)).access_token,
        "verified",
      );
      await assert.rejects(
        oauth(opts, undefined, undefined, {
          settings: { ...network.settings, oauthCA: undefined, verify: false },
          files: network.files,
        }),
      );
      const proxy = http.createServer();
      let connections = 0;
      proxy.on("connect", (req, socket, head) => {
        assert.equal(req.url, host);
        assert.equal(
          req.headers["proxy-authorization"],
          "Basic " + Buffer.from("relay:password").toString("base64"),
        );
        connections++;
        const target = require("node:net").connect(
          Number(host.split(":")[1]),
          "127.0.0.1",
          () => {
            socket.write("HTTP/1.1 200 Connection Established\r\n\r\n");
            if (head.length) target.write(head);
            socket.pipe(target).pipe(socket);
          },
        );
        socket.on("error", () => target.destroy());
        target.on("error", () => socket.destroy());
      });
      const address = await local(child, proxy);
      network.settings.proxy = {
        enabled: true,
        host: "127.0.0.1",
        port: address.split(":")[1],
        username: "relay",
        password: "password",
      };
      network.settings.oauthProxy = true;
      assert.equal(
        (
          await oauth(
            { ...opts, grant_type: "refresh_token", refreshToken: "refresh" },
            undefined,
            undefined,
            network,
          )
        ).access_token,
        "verified",
      );
      await oauth.revoke(opts, "access_token", network);
      assert.equal(connections, 2);
    },
  );
  await t.test("local HTTP/2 negotiation, TLS and fallback", async (child) => {
    const sessions = new Set();
    const server = require("node:http2").createSecureServer(
      {
        cert: fs.readFileSync(crt),
        key: fs.readFileSync(key),
        allowHTTP1: true,
      },
      (req, res) => {
        res.setHeader("content-type", "text/plain");
        res.end(req.httpVersion);
      },
    );
    server.on("session", (s) => sessions.add(s));
    const address = await local(child, server);
    child.after(() => {
      for (const session of sessions) session.destroy();
      server.closeAllConnections?.();
    });
    for (const protocol of ["http2", "auto", "http1"]) {
      const r = await request(child, "https://" + address + "/test", {
        settings: { verify: false, protocol, timeout: 4000 },
      });
      assert.equal(
        r.body,
        protocol === "http1" ? "1.1" : "2.0",
        r.error || protocol,
      );
      assert.equal(r.hops.at(-1).response.httpVersion, r.body);
    }
  });
});
test("attachments and settings", async (t) => {
  const host = await local(
    t,
    http.createServer((req, res) => {
      if (req.url === "/redirect") {
        res.writeHead(302, { Location: "/" });
        res.end();
        return;
      }
      let raw = "";
      req.on("data", (d) => (raw += d));
      req.on("end", () => res.end(raw));
    }),
  );
  const url = "http://" + host;
  const row = await request(
    t,
    url,
    { files: { fixture: __filename } },
    { method: "POST", body: { mode: "file", file: { src: "fixture" } } },
  );
  assert.match(row.body || "", /attachments and settings/, row.error);
  const redirect = await request(t, url + "/redirect", {
    settings: { redirect: false },
  });
  assert.equal(redirect.code, 302);
});

test("multiple scopes, folder auth, pm.execution.setNextRequest and failing assertion", async (t) => {
  const calls = [];
  const host = await local(
    t,
    http.createServer((req, res) => {
      calls.push([req.url, req.headers.authorization]);
      res.end("ok");
    }),
  );
  const make = (name, line) => ({
    name,
    request: {
      url: "http://" + host + "/" + name + "/{{value}}",
      method: "GET",
    },
    event: line
      ? [{ listen: "test", script: { type: "text/javascript", exec: [line] } }]
      : [],
  });
  const collection = {
    info: { name: "Flow" },
    variable: [{ key: "value", value: "collection" }],
    auth: { type: "basic", basic: [] },
    item: [
      {
        name: "Folder",
        auth: { type: "bearer", bearer: [{ key: "token", value: "token" }] },
        item: [
          make(
            "Start",
            'pm.execution.setNextRequest("Final");pm.collectionVariables.set("key","madrid")',
          ),
          make("Skip"),
          make(
            "Final",
            'pm.test("deliberate failure",()=>pm.expect(1).to.equal(2))',
          ),
        ],
      },
    ],
  };
  const { importDoc, flatten, subset } = await import("../../model.mjs");
  const c = importDoc(collection)[0].value;
  const rows = [];
  const out = await execute(
    {
      collection: subset(
        c,
        flatten(c)
          .filter((x) => x.item.request)
          .map((x) => x.item.id),
      ),
      data: [{ value: "data" }],
      env: [{ key: "value", value: "environment" }],
      globals: [{ key: "value", value: "global" }],
    },
    (r) => rows.push(r),
  );
  assert.deepEqual(calls, [
    ["/Start/data", "Bearer token"],
    ["/Final/data", "Bearer token"],
  ]);
  assert.equal(rows[1].tests[0].pass, false);
  assert.equal(out.variable.find((x) => x.key === "key").value, "madrid");
});
test("cookies survive serialization and can be disabled", async (t) => {
  const host = await local(
    t,
    http.createServer((req, res) => {
      res.setHeader("Set-Cookie", "a=1; Path=/");
      res.end(req.headers.cookie || "none");
    }),
  );
  const url = "http://" + host;
  const { cookies } = await execute(
    {
      collection: {
        item: [{ name: "cookie", request: { method: "GET", url } }],
      },
    },
    () => {},
  );
  assert.equal((await request(t, url, { cookies })).body, "a=1");
  assert.equal(
    (await request(t, url, { cookies, settings: { cookies: false } })).body,
    "none",
  );
});
test("network timeout yields a result and stops before the next request", async (t) => {
  let count = 0;
  const host = await local(
    t,
    http.createServer((req, res) => {
      count++;
      setTimeout(() => res.end("late"), 400);
    }),
  );
  const url = "http://" + host;
  const rows = [];
  await execute(
    {
      collection: {
        item: ["a", "b"].map((name) => ({
          name,
          request: { method: "GET", url },
        })),
      },
      stop: true,
      settings: { timeout: 120 },
    },
    (row) => rows.push(row),
  ).catch((e) => assert.match(e.message, /TIME|timeout/i));
  assert.equal(count, 1);
  assert.equal(rows.length, 1);
  assert.ok(rows[0].error);
});

test("malformed imports fail before modifying the workspace", async () => {
  const { importDoc } = await import("../../model.mjs");
  for (const d of [
    { values: [null] },
    { info: { name: "bad" }, item: [{ name: "bad", request: { url: 42 } }] },
    { info: { name: "bad" }, item: [{ item: "bad" }] },
    {
      info: { name: "bad" },
      item: [
        { id: "one", request: "x" },
        { id: "one", request: "x" },
      ],
    },
  ])
    assert.throws(() => importDoc(d));
  const { value } = importDoc({
    info: { name: "headers" },
    item: [{ request: { url: "https://example.test", header: "X-Text: a:b" } }],
  })[0];
  assert.deepEqual(value.item[0].request.header, [
    { key: "X-Text", value: "a:b" },
  ]);
});
