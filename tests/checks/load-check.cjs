const assert = require("node:assert/strict"),
  http = require("node:http"),
  { execute } = require("../../engine.cjs");
let count = 0;
const server = http.createServer((req, res) => {
  count++;
  res.setHeader("Content-Type", "application/json");
  if (req.url.startsWith("/large/"))
    return res.end(
      '{"text":"' +
        "a".repeat(Number(req.url.split("/")[2]) * 1048576 - 11) +
        '"}',
    );
  res.end(JSON.stringify({ seq: count }));
});
async function main() {
  await new Promise((r) => server.listen(0, "127.0.0.1", r));
  try {
    const base = "http://127.0.0.1:" + server.address().port;
    for (const [url, iterations, bytes] of [
      ...[1, 10, 50].map((n) => ["/large/" + n, 1, n * 1048576]),
      ["/", 1000],
      ["/", 10000],
    ]) {
      const start = Date.now(),
        before = count;
      let received = 0,
        errors = 0;
      await execute(
        {
          collection: {
            info: { name: "Load" },
            item: [
              { name: "GET", request: { method: "GET", url: base + url } },
            ],
          },
          iterations,
        },
        (r) => {
          received++;
          if (received % 1000 === 0)
            console.log("Progress", received, "of", iterations);
          if (
            r.code !== 200 ||
            r.error ||
            r.iteration !== received ||
            (bytes
              ? r.bytes !== bytes ||
                JSON.parse(r.body).text.length !== bytes - 11
              : JSON.parse(r.body).seq !== before + received)
          )
            errors++;
        },
      );
      console.log({
        url,
        iterations,
        received,
        errors,
        ms: Date.now() - start,
        peakMiB: Math.round(process.resourceUsage().maxRSS / 1024),
      });
      assert.equal(received, iterations);
      assert.equal(count - before, iterations);
      assert.equal(errors, 0);
    }
  } finally {
    server.close();
  }
}
main();
