export function optionsFor(globals, collection, environment, dynamic) {
  const found = new Map();
  for (const [scope, rows] of [
    ["Environment", environment],
    ["Collection", collection],
    ["Global", globals],
  ]) {
    for (const row of rows || []) {
      if (row?.key && !row.disabled && !found.has(row.key))
        found.set(row.key, { key: row.key, scope });
    }
  }
  for (const key of dynamic)
    if (!found.has(key)) found.set(key, { key, scope: "Dynamic" });
  return [...found.values()];
}

export function completionRange(text, pos, explicit = false) {
  const before = text.slice(0, pos),
    match = before.match(/\{\{([^{}\r\n]*)$/);
  if (!match && !explicit) return null;
  const rest = text.slice(pos);
  const tail = match
    ? rest.match(/^[^{}\/?#&\r\n]*\}\}|^\}{1,2}/)?.[0] || ""
    : "";
  return {
    start: match ? pos - match[0].length : pos,
    end: pos + tail.length,
    query: match?.[1] || "",
  };
}
export function complete(text, range, key) {
  const before = text.slice(0, range.start) + "{{" + key + "}}";
  return { text: before + text.slice(range.end), pos: before.length };
}

export function savedTree(group, pending) {
  if (!group || !pending) return group;
  return {
    ...group,
    item: group.item.flatMap((x) => {
      if (!x.request) return [savedTree(x, pending)];
      const entry = pending["r:" + x.id];
      return entry
        ? entry.original
          ? [structuredClone(entry.original)]
          : []
        : [x];
    }),
  };
}
export function snapshot(item) {
  const copy = { ...item };
  if (!copy.event?.length) delete copy.event;
  if (!Object.keys(copy.relay || {}).length) delete copy.relay;
  return JSON.stringify(copy);
}
