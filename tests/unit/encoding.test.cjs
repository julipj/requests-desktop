const test = require("node:test");
const assert = require("node:assert/strict");
const http = require("node:http");
const { execute } = require("../../engine.cjs");
const sample =
  "España · acción ¡sí! € «東京» 中文 العربية 🌍 👩🏽‍💻 e\u0301 é + & % #\\";
async function capture(
  t,
  {
    body,
    header = [],
    url = "/post",
    method = "POST",
    env = [],
    data = [],
    event = [],
    reply,
  },
) {
  const requests = [],
    rows = [];
  const server = http.createServer(async (req, res) => {
    const chunks = [];
    for await (const part of req) chunks.push(part);
    const bytes = Buffer.concat(chunks);
    requests.push({
      bytes,
      url: req.url,
      headers: req.headers,
      method: req.method,
    });
    if (reply) return reply(res, bytes);
    res.setHeader("content-type", "application/json; charset=utf-8");
    res.end(JSON.stringify({ message: sample, received: bytes.toString() }));
  });
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  t.after(() => server.close());
  const request = {
    url: "http://127.0.0.1:" + server.address().port + url,
    method,
    header,
    body,
  };
  const out = await execute(
    {
      collection: {
        info: { name: "Unicode" },
        item: [{ name: "Echo", request, event }],
      },
      env,
      data,
      iterationCount: data.length || 1,
      iterations: data.length || 1,
    },
    (row) => rows.push(row),
  );
  return { requests, rows, out };
}
const raw = (s, language = "json") => ({
  mode: "raw",
  raw: s,
  options: { raw: { language } },
});
for (const method of ["POST", "PUT", "PATCH"])
  test(
    method + " JSON is byte-for-byte UTF-8, no BOM, no normalization",
    async (t) => {
      const text =
        '{\r\n  "mensaje": ' +
        JSON.stringify(sample) +
        ',\r\n  "unicode": "\\u00f1", "extra": null\r\n}\r\n';
      const {
        requests: [req],
        rows: [row],
      } = await capture(t, { method, body: raw(text) });
      assert.equal(req.method, method);
      assert.deepEqual(req.bytes, Buffer.from(text, "utf8"));
      assert.equal(
        Number(req.headers["content-length"]),
        Buffer.byteLength(text),
      );
      assert.match(req.headers["content-type"], /^application\/json/);
      assert.equal(JSON.parse(row.body).message, sample);
      assert.equal(JSON.parse(row.body).received, text);
    },
  );
for (const language of ["text", "xml", "html"])
  test(language + " preserves UTF-8, tabs and CRLF", async (t) => {
    const text = "<dato>\r\n\t" + sample + "\n</dato> \t";
    const {
      requests: [req],
    } = await capture(t, {
      body: raw(text, language),
      header: [{ key: "Content-Type", value: "text/plain; charset=UTF-8" }],
    });
    assert.deepEqual(req.bytes, Buffer.from(text));
    assert.equal(req.headers["content-type"], "text/plain; charset=UTF-8");
  });
test("environment, data, scripts and UTF-8 response", async (t) => {
  const values = ["Málaga 🍋", "Łódź 🇵🇱", "서울 👍"];
  const { requests, rows, out } = await capture(t, {
    body: raw('{"name":"{{city}}","value":"{{v}}"}'),
    env: [{ key: "v", value: "汉字" }],
    data: values.map((city) => ({ city })),
    event: [
      {
        listen: "test",
        script: {
          type: "text/javascript",
          exec: [
            'pm.environment.set("answer",pm.response.json().message);pm.test("Unicode",()=>pm.expect(pm.response.json().message).to.include("España"))',
          ],
        },
      },
    ],
  });
  assert.equal(requests.length, values.length);
  requests.forEach((req, i) => {
    assert.deepEqual(
      req.bytes,
      Buffer.from(JSON.stringify({ name: values[i], value: "汉字" })),
    );
    assert.ok(rows[i].tests[0].pass);
  });
  assert.equal(out.env.find((v) => v.key === "answer").value, sample);
});
test("URL-encoded form preserves duplicates and accented text", async (t) => {
  const entries = [
    ["clave", sample],
    ["clave", "+&="],
    ["mañana", ""],
    ["path", "a/b?c=d"],
  ];
  const {
    requests: [req],
  } = await capture(t, {
    body: {
      mode: "urlencoded",
      urlencoded: entries
        .map(([key, value]) => ({ key, value }))
        .concat({ key: "disabled", value: "skip", disabled: true }),
    },
  });
  assert.deepEqual([...new URLSearchParams(req.bytes.toString())], entries);
});
test("multipart UTF-8 value and boundary", async (t) => {
  const {
    requests: [req],
  } = await capture(t, {
    body: {
      mode: "formdata",
      formdata: [{ type: "text", key: "message", value: sample }],
    },
  });
  const boundary = req.headers["content-type"].split("boundary=")[1];
  assert.ok(boundary);
  assert.ok(
    req.bytes.includes(Buffer.from("\r\n\r\n" + sample + "\r\n--" + boundary)),
  );
});
test("raw body keeps valid JSON numbers, escapes and repeated keys", async (t) => {
  const text = String.raw`{"number":9223372036854775807,"id":5,"id":6,"zero":-0,"float":1.2300,"quoted":"\\test\""}`;
  const {
    requests: [req],
  } = await capture(t, { body: raw(text) });
  assert.equal(req.bytes.toString(), text);
});
test("response download preserves binary bytes", async (t) => {
  const bytes = Buffer.from([0, 255, 194, 0, 1, 128, 127]);
  const {
    rows: [row],
  } = await capture(t, {
    reply: (res) => {
      res.setHeader("Content-Type", "application/octet-stream");
      res.end(bytes);
    },
  });
  assert.deepEqual(Buffer.from(row.binary, "base64"), bytes);
});
test("wire validation rejects header injection, malformed UTF-16 and incorrect content length", async () => {
  const { validate } = await import("../../validation.mjs");
  const check = (body, header = [], url = "https://example.test") =>
    validate({
      item: [
        { name: "validation", request: { method: "POST", url, body, header } },
      ],
    });
  assert.throws(
    () => check(raw("{}"), [{ key: "A", value: "x\r\nB: 1" }]),
    /control character/,
  );
  assert.throws(() => check(raw("\uD800")), /Unicode/);
  assert.throws(
    () => check(raw('"ñ"'), [{ key: "Content-Length", value: "3" }]),
    /UTF-8 byte count/,
  );
  assert.throws(() => check(raw("{}"), [], "https://[invalid"), /Invalid URL/);
  assert.equal(check(raw('{"bad":}')).length, 1);
  assert.equal(check(raw('{"number":{{id}}}')).length, 0);
  assert.equal(
    check(raw("{}"), [
      { key: "Content-Type", value: "text/plain;charset=ISO-8859-1" },
    ]).length,
    1,
  );
});
test("input files accept UTF-8 BOM, refuse malformed UTF-8 instead of replacement chars", async () => {
  const { readUtf8 } = await import("../../validation.mjs");
  assert.equal(
    await readUtf8(new File(["\uFEFF", sample], "rows.csv")),
    sample,
  );
  await assert.rejects(
    readUtf8(new File([Uint8Array.of(0xe9)], "latin.csv")),
    /UTF-8/,
  );
});
test("pretty printer never rounds integers or changes escapes, duplicates and exponent notation", async () => {
  const { pretty } = await import("../../validation.mjs");
  const original =
    '{"n":9007199254740993,"n":1.2300,"x":1e+15,"quoted":"\\u00F1","v":[{},[]]}';
  assert.equal(pretty(original).replace(/\s/g, ""), original);
  assert.equal(pretty('{"invalid":}'), '{"invalid":}');
  assert.equal(pretty('{"v":"a  b"}'), '{\n  "v": "a  b"\n}');
});
test("query parameters and paths preserve UTF-8 and existing escaping", async (t) => {
  const {
    requests: [req],
  } = await capture(t, {
    url: "/camión/明?nombre=María%20José&literal=%2B&v=🚀",
    method: "GET",
  });
  const u = new URL(req.url, "http://127.0.0.1");
  assert.equal(decodeURIComponent(u.pathname), "/camión/明");
  assert.equal(u.searchParams.get("nombre"), "María José");
  assert.equal(u.searchParams.get("literal"), "+");
  assert.equal(u.searchParams.get("v"), "🚀");
});

test("malformed response encoding is flagged and the original bytes remain downloadable", async (t) => {
  const bytes = Buffer.from([0x61, 0xe9, 0x20, 0xff]);
  const {
    rows: [row],
  } = await capture(t, {
    reply: (res) => {
      res.setHeader("content-type", "text/plain; charset=UTF-8");
      res.end(bytes);
    },
  });
  assert.equal(row.decodingWarning, true);
  assert.deepEqual(Buffer.from(row.binary, "base64"), bytes);
});
test("raw variable and header value delimiters cannot introduce an extra header", async () => {
  const { validate } = await import("../../validation.mjs");
  assert.throws(
    () =>
      validate(
        {
          item: [
            {
              name: "Headers",
              request: {
                method: "POST",
                url: "https://example.test",
                header: [{ key: "X-Test", value: "{{user}}" }],
              },
            },
          ],
        },
        [],
        [{ key: "user", value: "a\nb" }],
      ),
    /control character/,
  );
});
