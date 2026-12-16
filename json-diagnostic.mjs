import { jsonLanguage } from "@codemirror/lang-json";

// Keep offsets stable when a template substitutes a number, object or boolean.
function sample(text) {
  let quoted = false;
  return text.replace(/\\.|"|{{[^{}\r\n]+}}/g, (v) => {
    if (v === '"') quoted = !quoted;
    return !quoted && v.startsWith("{{") ? "0".padEnd(v.length) : v;
  });
}
export function jsonIssue(input, template = true) {
  const raw = String(input ?? "").replace(/\r\n?/g, "\n");
  const text = template ? sample(raw) : raw;
  try {
    JSON.parse(text);
    return null;
  } catch (e) {
    const pos = /position (\d+)/i.exec(e.message);
    let index = pos ? Number(pos[1]) : undefined;
    if (index === undefined && /end of JSON/i.test(e.message))
      index = text.length;
    if (index === undefined) {
      jsonLanguage.parser.parse(text).iterate({
        enter(node) {
          if (index !== undefined) return false;
          if (node.type.isError) index = node.from;
        },
      });
    }
    index = Math.max(0, Math.min(text.length, index ?? text.length));
    const before = text.slice(0, index);
    const line = before.split("\n").length,
      column = index - before.lastIndexOf("\n");
    const hint =
      /,\s*$/.test(before) && /[}\]]/.test(text[index] || "")
        ? "Remove the trailing comma"
        : /double-quoted|property name/i.test(e.message)
          ? "Use a double-quoted property name"
          : /after property name/i.test(e.message)
            ? "Expected a colon after the property name"
            : /after property value|after array element/i.test(e.message)
              ? "Expected a comma or closing bracket"
              : index === text.length
                ? "Incomplete JSON. Check closing quotes and brackets"
                : "Check the value and punctuation here";
    return {
      index,
      line,
      column,
      message: "Line " + line + ", column " + column + " · " + hint,
    };
  }
}
