const { _electron } = require("playwright-core");
const { zipSync, strToU8 } = require("fflate");
const assert = require("node:assert/strict"),
  fs = require("node:fs"),
  http = require("node:http");
const calls = [];
function pdf() {
  const parts = ["%PDF-1.4\n"],
    offsets = [];
  const stream = "BT /F1 14 Tf 50 130 Td (Relay test) Tj ET";
  [
    "<< /Type /Catalog /Pages 2 0 R >>",
    "<< /Type /Pages /Kids [3 0 R] /Count 1 >>",
    "<< /Type /Page /Parent 2 0 R /MediaBox [0 0 250 250] /Resources << /Font << /F1 5 0 R >> >> /Contents 4 0 R >>",
    "<< /Length " + stream.length + " >>\nstream\n" + stream + "\nendstream",
    "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>",
  ].forEach((value, i) => {
    offsets.push(parts.join("").length);
    parts.push(i + 1 + " 0 obj\n" + value + "\nendobj\n");
  });
  const end = parts.join("").length;
  return (
    parts.join("") +
    "xref\n0 6\n0000000000 65535 f \n" +
    offsets.map((n) => String(n).padStart(10, "0") + " 00000 n \n").join("") +
    "trailer\n<< /Size 6 /Root 1 0 R >>\nstartxref\n" +
    end +
    "\n%%EOF"
  );
}
const server = http.createServer((q, s) => {
  calls.push(q.url);
  s.setHeader("Set-Cookie", "demo=yes; Path=/; HttpOnly");
  if (q.url === "/pdf") {
    s.setHeader("Content-Type", "application/pdf");
    return s.end(pdf());
  }
  if (q.url === "/html") {
    s.setHeader("Content-Type", "text/html");
    return s.end(
      '<strong>inert</strong><img src="/leak"><script>document.body.textContent="bad"</script>',
    );
  }
  if (q.url === "/xml") {
    s.setHeader("Content-Type", "application/xml");
    return s.end("<root><a>東京</a><a>two</a></root>");
  }
  s.setHeader("Content-Type", "application/json");
  s.end(JSON.stringify({ name: "Málaga", id: q.url }));
});
async function check() {
  fs.mkdirSync(".smoke", { recursive: true });
  const folder = fs.mkdtempSync(".smoke/extended");
  await new Promise((r) => server.listen(0, "127.0.0.1", r));
  let app, p;
  try {
    app = await _electron.launch({
      ...(process.env.RELAY_BINARY
        ? {
            executablePath: require("node:path").resolve(
              process.env.RELAY_BINARY,
            ),
            args: [],
          }
        : { args: ["."] }),
      env: { ...process.env, RELAY_SMOKE: folder },
    });
    p = await app.firstWindow();
    p.setDefaultTimeout(9500);
    const errors = [];
    p.on("pageerror", (e) => errors.push(e.message));
    const base = "http://127.0.0.1:" + server.address().port;
    const click = (name) =>
      p.getByRole("button", { name, exact: true }).first().click();
    await p.waitForSelector(".top", { timeout: 25000 });
    const collection = {
      info: {
        name: "Extended",
        schema:
          "https://schema.getpostman.com/json/collection/v2.0.0/collection.json",
      },
      item: [
        {
          name: "Data",
          request: {
            url: base + "/{{row}}",
            method: "GET",
            header: "X-Relay: local",
          },
        },
      ],
    };
    await click("Import");
    await p.locator('input[accept*=".zip"]').setInputFiles({
      name: "demo.zip",
      mimeType: "application/zip",
      buffer: Buffer.from(
        zipSync({
          "collections/demo.json": strToU8(JSON.stringify(collection)),
        }),
      ),
    });
    await click("Import items");
    await p
      .getByRole("button", { name: /^Headers/ })
      .first()
      .click();
    await p.getByText("Automatic headers · before sending").click();
    await p.getByText("Preview generated values").click();
    await p
      .getByText(/PostmanRuntime\//)
      .first()
      .waitFor();
    assert.equal(calls.length, 0);
    await click("Runner");
    await p.locator('article.Runner input[type="file"]').setInputFiles({
      name: "data.csv",
      mimeType: "text/csv",
      buffer: Buffer.from("row\nA\nB\nC"),
    });
    await p.waitForSelector("td");
    await p.getByText("Run options", { exact: true }).click();
    await p.getByLabel("Selected rows", { exact: true }).fill("3,1");
    await p.getByLabel("Discard cookie changes after run").check();
    await click("Run collection");
    await p.getByText("Results · 2 requests · 0 failed").waitFor();
    assert.deepEqual(calls, ["/C", "/A"]);
    await p.keyboard.press("Escape");
    assert.equal(
      (await p.evaluate(
        async () =>
          (await window.relay.load()).spaces[0].cookies?.cookies?.length,
      )) || 0,
      0,
    );
    console.log("ZIP v2.0, selection order and cookie isolation passed");
    for (const format of ["xml", "html", "pdf"]) {
      await p.keyboard.press("Control+t");
      await p
        .getByLabel("Request URL", { exact: true })
        .fill(base + "/" + format);
      await click("Send");
      await p.getByLabel("Response view").waitFor();
      if (format === "xml") {
        await p.getByPlaceholder(/Filter with XPath/).fill("//a[1]/text()");
        await p
          .locator(".output .cm-content")
          .filter({ hasText: "東京" })
          .waitFor();
      } else {
        await click("Response view");
        await p.getByRole("option", { name: "Preview", exact: true }).click();
        if (format === "html")
          await p.frameLocator("iframe").getByText("inert").waitFor();
        else await p.waitForSelector("canvas[width]");
      }
    }
    assert(!calls.includes("/leak"));
    console.log("XPath, isolated HTML and PDF passed");
    await click("Cookies");
    await click("Edit");
    await p
      .getByLabel("Cookie", { exact: true })
      .fill("demo=changed; Path=/; SameSite=Lax");
    await click("Save cookie");
    await p.getByText(/SameSite lax/i).waitFor();
    await click("Close");
    const state = await p.evaluate(() => window.relay.load());
    const space = state.spaces[0];
    const out = await p.evaluate(async (space) => {
      const rows = await Promise.all(
        space.history.map((r) => window.relay.detail(r.key)),
      );
      return window.relay.portableRestore(space, rows);
    }, space);
    assert.equal(out.spaces.length, 2);
    assert.notEqual(out.spaces[1].history[0].key, space.history[0].key);
    assert.deepEqual(errors, []);
    console.log("Cookie and portable workspace restore passed");
  } catch (e) {
    console.error(e);
    console.log(
      (await p?.locator("body").innerText({ timeout: 1500 }))?.slice(-950),
    );
    throw e;
  } finally {
    await app?.close();
    server.close();
  }
}
check().catch(() => (process.exitCode = 1));
