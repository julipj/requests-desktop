export const privateName =
  /(?:token|secret|password|passwd|authorization|cookie|api[._-]?key|private[._-]?key|signature|credential|session[._-]?id|^pass$|^key$)/i;
const hidden = "••••••";
export function redact(text) {
  if (typeof text !== "string") return text;
  return text
    .replace(/(https?:\/\/)[^\s/@]+@/gi, "$1" + hidden + "@")
    .replace(/\b(Bearer|Basic)\s+[^\s"',;]+/gi, "$1 " + hidden)
    .replace(
      /((?:set-cookie|cookie|authorization|proxy-authorization)\s*:\s*)[^\r\n]*/gi,
      "$1" + hidden,
    )
    .replace(
      /(["']?(?:[\w.-]{0,40}(?:token|password|passwd|secret|signature|credential)|api[_.-]?key|session[_.-]?id|key|auth|code)["']?\s*[:=]\s*)(?:"[^"\r\n]*"|'[^'\r\n]*'|[^&\s,;"'#}]+)/gi,
      "$1" + hidden,
    )
    .replace(
      /-----BEGIN [\w ]*PRIVATE KEY-----[\s\S]*?-----END [\w ]*PRIVATE KEY-----/g,
      hidden,
    );
}
export function scrubber(groups) {
  const known = new Set();
  for (const group of groups)
    for (const row of Array.isArray(group) ? group : []) {
      if (row?.type !== "secret" && !privateName.test(row?.key)) continue;
      const value = String(row.value ?? "");
      if (value && !/^{{[^{}]+}}$/.test(value)) known.add(value);
    }
  const values = [...known].sort((a, b) => b.length - a.length);
  return (text) => {
    if (typeof text !== "string") return text;
    for (const secret of values) text = text.replaceAll(secret, hidden);
    return redact(text);
  };
}
export function scriptSummary(collection) {
  let scripts = 0,
    network = false;
  function visit(node) {
    for (const event of node?.event || []) {
      if (event.disabled || !event.script) continue;
      scripts++;
      if (/\b(?:sendRequest|runRequest)\b/.test(JSON.stringify(event.script)))
        network = true;
    }
    for (const child of node?.item || []) visit(child);
  }
  visit(collection);
  return { scripts, network };
}
