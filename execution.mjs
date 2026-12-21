import { urlString, explain } from "./model.mjs";
import { redact, privateName } from "./privacy.mjs";
import { jsonIssue } from "./json-diagnostic.mjs";

const tokens = /{{([^{}]+)}}/g;
const hidden = "••••••";
function sensitivePosition(prefix) {
  const field = prefix.match(
    /["']?([\w.-]+)["']?\s*[:=]\s*["']?\s*(?:(?:Bearer|Basic)\s+)?$/i,
  )?.[1];
  return !!field && (privateName.test(field) || /^(auth|code)$/i.test(field));
}
export function requestPreview(
  { item, path },
  globals,
  environment,
  data = {},
  vault = [],
) {
  const req = item.request,
    collection = path[0];
  const dict = new Map(),
    origins = new Map();
  for (const [scope, vars] of [
    ["Globals", globals],
    ["Collection", collection?.variable],
    ["Environment", environment],
    ["Data", Object.entries(data).map(([key, value]) => ({ key, value }))],
    [
      "Vault",
      vault.map((r) => ({ ...r, key: "vault:" + r.key, type: "secret" })),
    ],
  ]) {
    for (const row of vars || [])
      if (row.key && !row.disabled) {
        dict.set(row.key, row);
        origins.set(row.key, scope);
      }
  }
  const owner = [item, ...path.slice().reverse()].find((x) => {
    const t = (x.request || x).auth?.type;
    return t && t !== "inherit";
  });
  const auth = (owner?.request || owner)?.auth;
  const variables = new Map(),
    issues = new Set();
  const resolve = (str) =>
    String(str ?? "").replace(tokens, (m, key, offset, source) => {
      const value = explain(m, dict);
      const dynamic = key.startsWith("$");
      const scope =
        origins.get(key) || (dynamic ? "Generated" : "Not resolved");
      if (value.problem) issues.add(value.problem);
      const text =
        value.problem || dynamic
          ? m
          : value.masked ||
              privateName.test(key) ||
              sensitivePosition(source.slice(Math.max(0, offset - 100), offset))
            ? hidden
            : value.value;
      variables.set(key, { key, scope, value: dynamic ? "On send" : text });
      return text;
    });
  const url = resolve(urlString(req.url));
  const headers = (req.header || [])
    .filter((r) => !r.disabled)
    .map((r) => [
      resolve(r.key),
      privateName.test(r.key) ? hidden : redact(resolve(r.value)),
    ]);
  const body =
    req.body?.mode === "raw"
      ? resolve(req.body.raw)
      : req.body?.mode
        ? JSON.stringify(
            req.body[req.body.mode] || [],
            (k, v) => (typeof v === "string" ? resolve(v) : v),
            2,
          )
        : "";
  resolve(JSON.stringify(auth || {}));
  if (!url) issues.add("Missing URL");
  if (
    body &&
    req.body?.options?.raw?.language === "json" &&
    !body.includes(hidden)
  ) {
    const issue = jsonIssue(body);
    if (issue) issues.add(issue.message);
  }
  const scripted = [item, ...path].some((x) =>
    x.event?.some((e) => !e.disabled),
  );
  return {
    url: redact(url),
    headers,
    body: redact(body),
    variables: [...variables.values()],
    issues: [...issues],
    scripted,
    auth: auth?.type || "noauth",
    inherited: owner && owner !== item ? owner.info?.name || owner.name : "",
  };
}

// Match captured text only where the surrounding literals uniquely delimit a value.
// Ambiguous substitutions are left to the recorded body and URL.
export function capturedVariables(template, sent, url, sanitize = redact) {
  const result = [];
  function extract(raw, actual, location) {
    if (typeof raw !== "string" || typeof actual !== "string") return;
    const parts = raw.split(tokens);
    if (parts.length < 3 || !actual.startsWith(parts[0])) return;
    let start = parts[0].length;
    const found = [];
    for (let i = 1; i < parts.length; i += 2) {
      const endText = parts[i + 1],
        last = i + 2 === parts.length;
      if (!last && !endText) return;
      const searchFrom =
        location === "URL" && start === 0 && endText.startsWith("/")
          ? actual.match(/^https?:\/\/[^/?#]+/i)?.[0].length || 0
          : start;
      const end = last
        ? actual.length - endText.length
        : actual.indexOf(endText, searchFrom);
      if (end < start || !actual.startsWith(endText, end)) return;
      const key = parts[i],
        v = actual.slice(start, end);
      if (location === "URL" && start !== 0 && /[?&#]/.test(v)) return;
      if (v !== "{{" + key + "}}")
        found.push({
          key,
          location,
          value:
            privateName.test(key) ||
            key.startsWith("vault:") ||
            sensitivePosition(parts[i - 1].slice(-100))
              ? hidden
              : sanitize(v).slice(0, 512),
        });
      start = end + endText.length;
    }
    result.push(...found);
  }
  extract(urlString(template?.url), url, "URL");
  extract(template?.body?.raw, sent?.body?.raw, "Body");
  for (const mode of ["urlencoded", "formdata"]) {
    if (template?.body?.mode !== mode) continue;
    const fields = template.body[mode]?.filter((f) => !f.disabled) || [];
    const submitted = sent?.body?.[mode] || [];
    for (const [i, f] of fields.entries()) {
      const actual = submitted[i];
      if (actual?.key !== f.key || privateName.test(f.key) || f.type === "file")
        continue;
      extract(f.value, actual?.value, "Body");
    }
  }
  for (const h of template?.header || []) {
    if (h.disabled || privateName.test(h.key)) continue;
    const value = sent?.header?.find?.(
      (x) => x.key?.toLowerCase() === h.key?.toLowerCase(),
    )?.value;
    extract(h.value, value, "Header");
  }
  return result;
}

export function scriptOutputs(steps) {
  const keys = new Set();
  for (const step of steps) {
    for (const e of step?.event || []) {
      if (e.disabled) continue;
      const lines = e.script?.exec || "";
      for (const match of (Array.isArray(lines)
        ? lines.join("\n")
        : String(lines)
      ).matchAll(
        /\bpm\.(?:variables|collectionVariables|environment|globals)\.set\(\s*["']([^"']+)["']/g,
      ))
        keys.add(match[1]);
    }
  }
  return keys;
}
export function production(name) {
  return /(?:^|[^a-z0-9])(?:prod|production|producción|prd|live)(?=$|[^a-z0-9])/i.test(
    name || "",
  );
}
export function sentCurl(row) {
  const req = row.sent || {},
    body = req.body,
    quote = (value) => "'" + String(value ?? "").replaceAll("'", "'\\''") + "'";
  const headers = row.hops?.[0]?.request?.headers || req.header || [];
  const args = [
    "curl --request",
    quote(row.method || req.method),
    "--url",
    quote(row.url || urlString(req.url)),
  ];
  for (const h of Array.isArray(headers) ? headers : Object.entries(headers)) {
    const [k, v] = Array.isArray(h) ? h : [h.key, h.value];
    if (
      !k ||
      h.disabled ||
      /^(host|content-length|connection|transfer-encoding|accept-encoding)$/i.test(
        k,
      ) ||
      k.startsWith(":") ||
      (body?.mode === "formdata" && /^content-type$/i.test(k))
    )
      continue;
    args.push("--header", quote(k + ": " + v));
  }
  if (body?.mode === "raw") args.push("--data-raw", quote(body.raw));
  else if (["urlencoded", "formdata"].includes(body?.mode)) {
    for (const f of body[body.mode] || [])
      if (!f.disabled) {
        if (f.type === "file")
          throw Error("Files must be attached again. Use Open copy instead.");
        args.push(
          body.mode === "urlencoded" ? "--data-urlencode" : "--form-string",
          quote(f.key + "=" + f.value),
        );
      }
  } else if (body?.mode) throw Error("Open a copy to review this body format.");
  return args.join(" ");
}
