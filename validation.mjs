import { jsonIssue } from "./json-diagnostic.mjs";
import { urlString, resolve, flatten } from "./model.mjs";

export async function readUtf8(file) {
  try {
    return new TextDecoder("utf-8", { fatal: true }).decode(
      await file.arrayBuffer(),
    );
  } catch {
    throw Error(file.name + " could not be decoded. Export the file as UTF-8.");
  }
}

// Preserve numeric literals, duplicate keys, escape sequences and the original newline convention.
export function pretty(text) {
  if (typeof text !== "string") return "";
  try {
    JSON.parse(text);
  } catch {
    return text;
  }
  const newline = text.includes("\r\n") ? "\r\n" : "\n";
  let output = "",
    depth = 0,
    last = "";
  const indent = () => newline + "  ".repeat(depth);
  for (const [token] of text.matchAll(
    /"(?:\\.|[^"\\])*"|[{}\[\],:]|[^\s{}\[\],:"]+/g,
  )) {
    const close = token === "}" || token === "]",
      opened = last === "{" || last === "[";
    if (close) depth--;
    if ((close && !opened) || (!close && opened) || last === ",")
      output += indent();
    output += token === ":" ? ": " : token;
    if (token === "{" || token === "[") depth++;
    last = token;
  }
  return output;
}

const unresolved = /{{[^{}]+}}/;
export function validate(
  collection,
  globals = [],
  env = [],
  data = [],
  iterations = 1,
) {
  const warnings = new Set();
  const selected = flatten(collection).filter((v) => v.item.request);
  for (const { item, path } of selected) {
    const r = item.request,
      raw = r.body?.mode === "raw" ? (r.body.raw ?? "") : undefined;
    const reason = (m) => item.name + " · " + m;
    const block = (m) => {
      throw Error(reason(m));
    };
    if (!/^[A-Za-z0-9!#$%&'*+.^_|~-]+$/.test(r.method))
      block("Invalid HTTP method.");
    const scripted = [...path, item].some((x) =>
      x.event?.some((v) => v.listen === "prerequest" && !v.disabled),
    );
    const headers = (r.header || []).filter((x) => !x.disabled);
    if (raw !== undefined) {
      if (typeof raw !== "string" || !raw.isWellFormed())
        block("Body contains an invalid Unicode sequence.");
      if (raw.startsWith("\uFEFF"))
        warnings.add(reason("The body starts with a byte order mark."));
      if (raw.includes("\uFFFD"))
        warnings.add(
          reason(
            "Body contains a Unicode replacement character. Check the original text.",
          ),
        );
    }
    const scopes = [globals, collection.variable, env];
    const jsonBody =
      r.body?.options?.raw?.language === "json" ||
      headers.some(
        (h) => /^content-type$/i.test(h.key) && /json/i.test(h.value),
      );
    const count = Math.max(1, Math.min(data?.length || 1, iterations));
    for (let i = 0; i < count; i++) {
      const scope = data?.[i]
        ? scopes.concat([
            Object.entries(data[i]).map(([key, value]) => ({ key, value })),
          ])
        : scopes;
      const fill = (value) => resolve([{ key: "result", value }], scope).result;
      const url = fill(urlString(r.url)).trim();
      if (!url || /[\r\n\0]/.test(url)) block("Enter a valid request URL.");
      if (!unresolved.test(url) && !scripted) {
        if (/^[a-z][\w+.-]*:\/\//i.test(url) && !/^https?:\/\//i.test(url))
          block("Use an HTTP or HTTPS URL.");
        try {
          new URL(/^https?:\/\//i.test(url) ? url : "http://" + url);
        } catch {
          block("Invalid URL or port.");
        }
      }
      for (const h of headers) {
        const key = fill(h.key),
          value = fill(h.value);
        if (!key && !value) continue;
        if (!unresolved.test(key) && !/^[!#$%&'*+.^_\x60|~\w-]+$/.test(key))
          block("Invalid header name.");
        if (/[\0-\x08\x0a-\x1f\x7f]/.test(value))
          block("Invalid control character in " + key + ".");
        if (
          /^content-type$/i.test(key) &&
          raw !== undefined &&
          /charset\s*=/i.test(value) &&
          !/charset\s*=\s*["']?utf-?8/i.test(value)
        )
          warnings.add(
            reason("Raw text is sent as UTF-8. Check the declared charset."),
          );
        if (
          /^content-length$/i.test(key) &&
          raw !== undefined &&
          !unresolved.test(raw) &&
          !scripted &&
          Number(value) !== new TextEncoder().encode(raw).length
        )
          block(
            "Content-Length does not match the UTF-8 byte count. Remove the header to calculate it automatically.",
          );
      }
      if (raw !== undefined && jsonBody) {
        const text = fill(raw);
        const issue = jsonIssue(
          unresolved.test(text) ? raw : text,
          unresolved.test(text),
        );
        if (issue)
          warnings.add(
            reason(
              "Invalid JSON before scripts" +
                (count > 1 ? " in data row " + (i + 1) : "") +
                " · " +
                issue.message,
            ),
          );
      }
      if (!data?.length) break;
    }
  }
  return [...warnings];
}
