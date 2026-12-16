// Deliberately data-only. Never compile a response template as JavaScript.
export function staticTemplate(source, data) {
  if (typeof source !== "string" || source.length > 500000)
    throw Error("Template too large");
  const root = [],
    stack = [];
  let list = root,
    start = 0;
  for (const match of source.matchAll(/{{\s*([^{}]+?)\s*}}/g)) {
    list.push({ text: source.slice(start, match.index) });
    start = match.index + match[0].length;
    const key = match[1].trim();
    if (key.startsWith("#")) {
      const [, kind, path] =
        /^#(each|if|unless|with)\s+([^\s]+)$/.exec(key) || [];
      if (!kind || stack.length >= 32)
        throw Error("Unsupported template block");
      const node = { kind, path, yes: [], no: [] };
      list.push(node);
      stack.push({ node, list });
      list = node.yes;
    } else if (key === "else") {
      list = stack.at(-1).node.no;
    } else if (key.startsWith("/")) {
      const frame = stack.pop();
      if (!frame || frame.node.kind !== key.slice(1))
        throw Error("Unbalanced template");
      list = frame.list;
    } else if (!key.startsWith("!")) list.push({ path: key });
  }
  if (stack.length) throw Error("Unclosed template");
  list.push({ text: source.slice(start) });
  function read(ctx, path) {
    while (path.startsWith("../")) {
      ctx = ctx?.parent;
      path = path.slice(3);
    }
    if (!ctx) return;
    if (["@key", "@index", "@first", "@last"].includes(path))
      return ctx[path.slice(1)];
    let value = ctx.data;
    const keys = path.split(".");
    if (keys[0] === "@root") {
      value = data;
      keys.shift();
    }
    if (keys[0] === "this") keys.shift();
    for (const k of keys) {
      if (!k) continue;
      if (value == null || !Object.hasOwn(value, k)) return;
      value = value[k];
    }
    return value;
  }
  let budget = 25000,
    output = "";
  function render(nodes, ctx) {
    for (const node of nodes) {
      if (--budget < 0) throw Error("Too many template operations");
      if (node.text !== undefined) output += node.text;
      else {
        const value = read(ctx, node.path);
        const ok = Array.isArray(value) ? value.length > 0 : !!value;
        if (node.kind === "each") {
          const keys =
            value && typeof value === "object" ? Object.keys(value) : [];
          if (keys.length > 1000) throw Error("Too many rows");
          if (!keys.length) render(node.no, ctx);
          keys.forEach((key, index) =>
            render(node.yes, {
              data: value[key],
              key,
              index,
              first: index === 0,
              last: index === keys.length - 1,
              parent: ctx,
            }),
          );
        } else if (node.kind === "with") {
          if (ok) render(node.yes, { data: value, parent: ctx });
          else render(node.no, ctx);
        } else if (node.kind)
          render((node.kind === "unless" ? !ok : ok) ? node.yes : node.no, ctx);
        else {
          const str = String(value ?? "");
          if (str.length > 10000) throw Error("Value too large");
          output += str
            .replaceAll("&", "&amp;")
            .replaceAll("<", "&lt;")
            .replaceAll(">", "&gt;")
            .replaceAll('"', "&quot;")
            .replaceAll("'", "&#39;");
        }
      }
      if (output.length > 500000) throw Error("Output too large");
    }
  }
  render(root, { data });
  return output;
}
