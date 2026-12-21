import { redact } from "./privacy.mjs";
import { stats } from "./runner-data.mjs";
export function rangeRows(data, range) {
  if (!range?.trim()) return data;
  if (!data?.length) throw Error("Choose a data file before selecting rows.");
  const indexes = new Set();
  for (const part of range.split(",")) {
    const match = /^\s*(\d+)\s*(?:-\s*(\d+))?\s*$/.exec(part);
    if (!match) throw Error("Use row numbers or ranges, for example 1, 4-7.");
    const from = Number(match[1]),
      to = Number(match[2] || from);
    if (!from || to < from || to > data.length)
      throw Error("Row selection is outside the data file.");
    for (let i = from; i <= to; i++) indexes.add(i - 1);
  }
  return [...indexes].map((i) => data[i]);
}
export function htmlReport(rows, total = rows.length) {
  const esc = (x) =>
    String(x ?? "")
      .replaceAll("&", "&amp;")
      .replaceAll("<", "&lt;")
      .replaceAll(">", "&gt;")
      .replaceAll('"', "&quot;")
      .replaceAll("'", "&#39;");
  const first = rows[0] || {},
    s = stats(rows),
    n = rows.length;
  const stamp = (t) =>
    Number.isFinite(t) && Number.isFinite(new Date(t).getTime())
      ? new Date(t).toISOString()
      : "–";
  const values = rows.filter((x) => Number.isFinite(x.ms));
  const avg = values.length
    ? (values.reduce((a, x) => a + x.ms, 0) / values.length).toFixed(1)
    : "–";
  const times = rows.map((x) => x.time).filter(Number.isFinite);
  const start = times.reduce((a, t) => Math.min(a, t), Infinity);
  const end = rows.reduce(
    (a, r) =>
      Number.isFinite(r.time) ? Math.max(a, r.time + (Number(r.ms) || 0)) : a,
    -Infinity,
  );
  const tests = rows.flatMap((r) => r.testOutcomes || []);
  const groups = (data, key) => Object.entries(Object.groupBy(data, key));
  const table = (head, body) =>
    '<div class="scroll"><table><thead><tr>' +
    head.map((v) => "<th>" + esc(v) + "</th>").join("") +
    "</tr></thead><tbody>" +
    body
      .map(
        (row) =>
          "<tr>" + row.map((v) => "<td>" + esc(v) + "</td>").join("") + "</tr>",
      )
      .join("") +
    "</tbody></table></div>";
  const metric = (k, v) =>
    "<div><small>" + esc(k) + "</small><b>" + esc(v) + "</b></div>";
  const batch = Math.max(1, Math.ceil(n / 100)),
    peak = Number(s.max) || 1;
  const chart = Array.from({ length: Math.ceil(n / batch) }, (_, i) => {
    const part = stats(rows.slice(i * batch, (i + 1) * batch));
    return (
      '<i class="' +
      (part.errors ? "bad" : "") +
      '" title="Requests ' +
      (i * batch + 1) +
      "–" +
      Math.min(n, (i + 1) * batch) +
      " · " +
      part.max +
      " ms · " +
      part.errors +
      ' failed" style="height:' +
      Math.max(3, (100 * (Number(part.max) || 0)) / peak) +
      '%"></i>'
    );
  }).join("");
  const execution = (r) => [
    stamp(r.time),
    r.iteration,
    r.attempt || 1,
    r.method,
    r.name,
    redact(r.url || ""),
    (r.variables || [])
      .map((x) => x.key + " = " + redact(x.value) + " · " + x.location)
      .join("\n"),
    r.code || "Error",
    r.bad ? "Failed" : "Passed",
    r.ms,
    r.bytes,
    r.tests,
    r.failures,
    (r.testOutcomes || [])
      .map(([name, outcome]) => outcome + " · " + name)
      .join("\n"),
  ];
  const headers = [
    "UTC",
    "Iteration",
    "Attempt",
    "Method",
    "Request",
    "URL",
    "Variables used",
    "Status",
    "Outcome",
    "ms",
    "Bytes",
    "Tests",
    "Failed tests",
    "Assertions",
  ];
  return `<!doctype html><html lang="en"><meta charset="UTF-8"><meta name="viewport" content="width=device-width, initial-scale=1"><meta http-equiv="Content-Security-Policy" content="default-src 'none';style-src 'unsafe-inline'"><title>Requests · ${esc(first.label || "Run report")}</title>
  <style>html{background:white;color-scheme:light}body{font:14px/1.5 system-ui;color:#202936;background:white;margin:auto;max-width:1400px;padding:3vw 4vw}body>small{font-weight:600;color:#245baa}nav a{text-underline-offset:4px}nav a:hover{color:#102c51}h1{font-size:30px;margin:6px 0}h2,summary{font-size:18px;font-weight:600;margin:28px 0 10px}summary{cursor:pointer}p,small{color:#516175}small{font-size:12px}a{color:#245baa}nav,.metrics{display:flex;flex-wrap:wrap;gap:12px 30px}.metrics{justify-content:space-between;font-variant-numeric:tabular-nums;border-block:1px solid #d7dfe9;padding:16px 0;margin-top:24px}.metrics b{display:block;font-size:21px}.scroll{overflow:auto;max-height:70vh}table{border-collapse:collapse;width:100%;font-size:13px;font-variant-numeric:tabular-nums}th,td{text-align:left;padding:9px;border-bottom:1px solid #dee5ee;vertical-align:top;white-space:pre-line;overflow-wrap:anywhere;min-width:55px}th{position:sticky;top:0;background:#eff3f9}td:first-child{min-width:170px}#log~.scroll td:is(:nth-child(6),:nth-child(7)){min-width:210px}tr:hover{background:#f4f7fb}.plot{margin-top:16px;background:repeating-linear-gradient(#e9eef5 0 1px,transparent 1px 25%);height:110px;display:flex;align-items:end;gap:2px;border-bottom:1px solid #93a2b9}.plot i{background:#4279c7;flex:1}.plot .bad{background:#bb4036}progress{width:55%;margin:0 12px;accent-color:#4279c7}@media print{body{padding:0}.scroll{overflow:visible;max-height:none}nav{display:none}table{font-size:8px}td,th,td:first-child{min-width:0;padding:3px}tr{break-inside:avoid} .plot{print-color-adjust:exact}}</style>
  <body><small>Requests / Collection runner</small><h1>${esc(first.label || "Run report")}</h1>
  <strong>${esc(first.collection)} · ${esc(first.environment)}</strong><p>${stamp(start)} – ${stamp(end)} · ${Number.isFinite(start) ? end - start : 0} ms elapsed · ${n} of ${total} results</p>
  <nav><a href="#performance">Performance</a><a href="#requests">Requests</a><a href="#tests">Tests</a><a href="#failed">Failures</a><a href="#log">Execution log</a></nav>
  <div class="metrics">${[
    ["Requests", n],
    ["Iterations", new Set(rows.map((r) => r.iteration)).size],
    ["Passed", n - s.errors],
    ["Failed", s.errors],
    ["Success", n ? (((n - s.errors) * 100) / n).toFixed(1) + "%" : "–"],
    ["Retries", rows.filter((r) => r.attempt > 1).length],
    ["Failed assertions", rows.reduce((a, r) => a + (r.failures || 0), 0)],
    ["Bytes", s.bytes],
  ]
    .map((pair) => metric(...pair))
    .join("")}</div>
  <h2 id="performance">Latency · ms</h2>Min ${s.min} · Mean ${avg} · Median ${s.median} · P95 ${s.p95} · P99 ${s.p99} · Max ${s.max}
  <div class="plot">${chart}</div><p>Peak per ${batch} request(s) in execution order. Red marks groups with failures. Each attempt counts separately.</p>
  ${groups(rows, (r) => r.code || "Network error")
    .map(
      ([k, v]) =>
        "<div>" +
        esc(k) +
        '<progress value="' +
        v.length +
        '" max="' +
        n +
        '"></progress>' +
        v.length +
        "</div>",
    )
    .join("")}
  <h2 id="requests">Requests</h2>${table(
    [
      "Request",
      "Method",
      "Runs",
      "Failures",
      "Median ms",
      "P95 ms",
      "Max ms",
      "Bytes",
    ],
    groups(rows, (r) => r.id || r.name).map(([, g]) => {
      const x = stats(g);
      return [
        g[0].name,
        g[0].method,
        g.length,
        x.errors,
        x.median,
        x.p95,
        x.max,
        x.bytes,
      ];
    }),
  )}
  <h2 id="tests">Tests</h2>${
    tests.length
      ? table(
          ["Assertion", "Passed", "Failed", "Skipped"],
          groups(tests, (t) => t[0]).map(([k, g]) => [
            k,
            ...["passed", "failed", "skipped"].map(
              (outcome) => g.filter((t) => t[1] === outcome).length,
            ),
          ]),
        )
      : "No recorded assertions."
  }
  <h2 id="failed">Failures</h2>${s.errors ? table(headers, rows.filter((r) => r.bad).map(execution)) : "No failed requests."}
  <h2 id="log">Execution log</h2><p>URLs and identifiable substitutions are included. Review values before sharing. Request bodies, raw headers and raw error messages are omitted.</p>${table(headers, rows.map(execution))}</body></html>`;
}
export function canonical(text, ignore = "") {
  const omitted = new Set(
    ignore
      .split(",")
      .map((x) => x.trim())
      .filter(Boolean),
  );
  const obj = JSON.parse(text, (_, v, ctx) =>
    typeof v === "number" && ctx?.source && JSON.rawJSON
      ? JSON.rawJSON(ctx.source)
      : v,
  );
  function sort(v) {
    if (Array.isArray(v)) return v.map(sort);
    if (!v || typeof v !== "object" || JSON.isRawJSON?.(v)) return v;
    return Object.fromEntries(
      Object.keys(v)
        .sort()
        .filter((k) => !omitted.has(k))
        .map((k) => [k, sort(v[k])]),
    );
  }
  return JSON.stringify(sort(obj), null, 2);
}
export function trimHistory(rows, limit) {
  const extra = rows.slice(limit).filter((r) => !r.favorite);
  return {
    keep: rows
      .slice(0, limit)
      .concat(rows.slice(limit).filter((r) => r.favorite)),
    extra,
  };
}
export function hex(bytes) {
  const lines = [];
  for (let i = 0; i < bytes.length; i += 16) {
    const slice = bytes.subarray(i, i + 16);
    lines.push(
      i.toString(16).padStart(8, "0") +
        "  " +
        Array.from(slice, (x) => x.toString(16).padStart(2, "0"))
          .join(" ")
          .padEnd(47) +
        "  " +
        Array.from(slice, (x) =>
          x >= 32 && x < 127 ? String.fromCharCode(x) : ".",
        ).join(""),
    );
  }
  return lines.join("\n");
}
export function markup(text, type, path) {
  const doc = new DOMParser().parseFromString(
    text,
    type === "html" ? "text/html" : "application/xml",
  );
  if (doc.querySelector("parsererror")) throw Error("Invalid XML");
  if (path) {
    const q = doc.evaluate(path, doc, null, XPathResult.ANY_TYPE, null);
    if (q.resultType === 1) return String(q.numberValue);
    if (q.resultType === 2) return q.stringValue;
    if (q.resultType === 3) return String(q.booleanValue);
    const out = [];
    let node;
    while ((node = q.iterateNext()))
      out.push(node.outerHTML ?? node.nodeValue ?? node.textContent);
    return out.join("\n") || "No matching nodes";
  }
  const root = doc.documentElement;
  function indent(el, level) {
    if (
      level > 80 ||
      !el.children.length ||
      ["pre", "script", "style", "textarea"].includes(el.localName) ||
      Array.from(el.childNodes).some(
        (n) => (n.nodeType === 3 && n.data.trim()) || n.nodeType === 4,
      )
    )
      return;
    for (const n of [...el.childNodes]) {
      if (n.nodeType === 3) {
        n.remove();
        continue;
      }
      el.insertBefore(doc.createTextNode("\n" + "  ".repeat(level + 1)), n);
      if (n.nodeType === 1) indent(n, level + 1);
    }
    el.append(doc.createTextNode("\n" + "  ".repeat(level)));
  }
  indent(root, 0);
  return root.outerHTML;
}
export function stripped(rows) {
  return rows.map(
    ({
      name,
      method,
      code,
      time,
      ms,
      bytes,
      iteration,
      tests,
      failures,
      bad,
    }) => ({
      name,
      method,
      code,
      time,
      ms,
      bytes,
      iteration,
      tests,
      failures,
      bad,
    }),
  );
}
