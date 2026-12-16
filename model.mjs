export const uid = () => crypto.randomUUID();
export function newRequest(name = "New request") {
  return { id: uid(), name, request: { method: "GET", url: "", header: [] } };
}
export function collection(name) {
  return {
    info: {
      name,
      schema:
        "https://schema.getpostman.com/json/collection/v2.1.0/collection.json",
    },
    item: [],
    id: uid(),
  };
}
export function workspace(name) {
  const c = collection("My collection"),
    r = newRequest();
  c.item.push(r);
  return {
    id: uid(),
    name,
    collections: [c],
    envs: [],
    globals: [],
    active: r.id,
    tabs: [r.id],
    pending: { ["r:" + r.id]: { fresh: true } },
    history: [],
    runners: [],
    collapsed: {},
  };
}
export function flatten(c, path = []) {
  return (c.item || []).flatMap((item) => [
    { item, path: [...path, c] },
    ...flatten(item, [...path, c]),
  ]);
}
export function urlString(u) {
  if (typeof u === "string") return u;
  if (typeof u?.raw === "string") return u.raw;
  if (!u) return "";
  return (
    (u?.protocol ? u.protocol + "://" : "") +
    [u?.host].flat().join(".") +
    (u?.port ? ":" + u.port : "") +
    "/" +
    [u?.path].flat().join("/") +
    (u?.query?.length
      ? "?" +
        u.query
          .filter((x) => !x.disabled)
          .map((x) => x.key + "=" + x.value)
          .join("&")
      : "")
  );
}
function validateCollection(c) {
  const ids = new Set();
  function ensure(ok, message) {
    if (!ok) throw Error("Invalid Postman JSON. " + message);
  }
  function object(x) {
    return x && typeof x === "object" && !Array.isArray(x);
  }
  function pairs(values, label) {
    if (values != null)
      ensure(
        Array.isArray(values) &&
          values.every((v) => object(v) && typeof v.key === "string"),
        label + " requires key/value entries.",
      );
  }
  function auth(a) {
    if (a) {
      ensure(typeof a.type === "string", "Missing authentication type.");
      pairs(a[a.type], "Authentication");
    }
  }
  function visit(node, depth) {
    ensure(depth < 100, "Too many nested folders.");
    ensure(object(node), "Expected an item.");
    ensure(
      node.name == null || typeof node.name === "string",
      "Expected a text name.",
    );
    if (node.id) {
      ensure(
        typeof node.id === "string" && !ids.has(node.id),
        "Duplicate or invalid item ID.",
      );
      ids.add(node.id);
    }
    pairs(node.variable, "Variables");
    auth(node.auth);
    if (node.event != null)
      ensure(
        Array.isArray(node.event) &&
          node.event.every((e) => object(e) && (!e.script || object(e.script))),
        "Invalid scripts.",
      );
    if (node.item != null) {
      ensure(
        Array.isArray(node.item) && !node.request,
        "Check the folder structure.",
      );
      node.item.forEach((x) => visit(x, depth + 1));
      return;
    }
    const r = node.request;
    if (typeof r === "string") return;
    ensure(object(r), "Missing request.");
    ensure(!r.method || typeof r.method === "string", "Invalid method.");
    auth(r.auth);
    if (typeof r.header === "string")
      r.header = r.header
        .split(/\r?\n/)
        .filter(Boolean)
        .map((line) => {
          const [key, ...v] = line.split(":");
          return { key: key.trim(), value: v.join(":").trim() };
        });
    pairs(r.header, "Headers");
    if (r.url != null && typeof r.url !== "string") {
      ensure(object(r.url), "Invalid URL.");
      pairs(r.url.query, "Query");
      pairs(r.url.variable, "Path variables");
    }
    if (r.body) {
      ensure(object(r.body), "Invalid body.");
      pairs(r.body.formdata, "Form");
      pairs(r.body.urlencoded, "URL encoded form");
      ensure(
        r.body.raw == null || typeof r.body.raw === "string",
        "Raw body must be text.",
      );
    }
    if (node.response != null)
      ensure(
        Array.isArray(node.response) &&
          node.response.every(
            (v) => object(v) && (!v.header || Array.isArray(v.header)),
          ),
        "Invalid response examples.",
      );
  }
  ensure(typeof c.info.name === "string", "Invalid collection name.");
  visit(c, 0);
}
export function importDoc(d) {
  if (Array.isArray(d)) return d.flatMap(importDoc);
  if (d?.collection || d?.environment)
    return importDoc(d.collection || d.environment);
  if (d?.info?.name && Array.isArray(d.item)) {
    validateCollection(d);
    d.id = uid();
    for (const { item } of flatten(d)) {
      item.id ||= uid();
      if (typeof item.request === "string")
        item.request = { method: "GET", url: item.request };
      if (!item.request && !Array.isArray(item.item))
        throw Error("Invalid collection item");
      if (item.request) {
        item.request.method ||= "GET";
        item.request.url ||= "";
        if (!Array.isArray(item.request.header)) item.request.header = [];
      }
    }
    return [{ kind: "collections", value: d }];
  }
  if (
    Array.isArray(d?.values) &&
    (!d.values.every((v) => v && typeof v.key === "string") ||
      (d.name && typeof d.name !== "string"))
  )
    throw Error(
      "Invalid environment or global variables. Check each variable key.",
    );
  if (Array.isArray(d?.values))
    return [
      {
        kind: d._postman_variable_scope === "globals" ? "globals" : "envs",
        value: {
          ...d,
          id: uid(),
          name: d.name || "Imported environment",
          values: d.values.map((x) => ({
            ...x,
            disabled: x.disabled ?? x.enabled === false,
          })),
        },
      },
    ];
  throw Error("Expected Postman collection v2.1, environment or globals JSON");
}
export function subset(c, order) {
  const list = new Map(
    flatten(c)
      .filter((t) => t.item.request)
      .map((t) => [t.item.id, t]),
  );
  const one = (id) => {
    const hit = list.get(id);
    if (!hit) throw Error("A runner step is missing. Update the selection.");
    return hit.path
      .slice(1)
      .reverse()
      .reduce((child, parent) => ({ ...parent, item: [child] }), hit.item);
  };
  return { ...c, item: order.map(one) };
}
export const failed = (r) =>
  r.error || r.code >= 400 || r.tests?.some((t) => !t.pass && !t.skip);
export function resolve(values, scopes) {
  const dict = new Map(
    scopes
      .flat()
      .filter((x) => x && !x.disabled)
      .map((x) => [x.key, x]),
  );
  return Object.fromEntries(
    values.map((x) => [x.key, explain(x.value, dict).value]),
  );
}

export function explain(text, dict) {
  let masked = false,
    problem = "",
    ops = 0,
    length = 0;
  function fill(value, seen) {
    if (seen.length > 32 || ops > 2000 || length > 2000000) {
      problem = "Expansion limit";
      return "";
    }
    return String(value ?? "").replace(/{{([^{}]+)}}/g, (m, k) => {
      ops++;
      if (!dict.has(k)) {
        if (!k.startsWith("$")) problem ||= "Missing " + k;
        return m;
      }
      if (seen.includes(k)) {
        problem = "Cycle: " + seen.concat(k).join(" → ");
        return m;
      }
      const row = dict.get(k);
      if (row.type === "secret" || /pass|token|key|secret|auth|cookie/i.test(k))
        masked = true;
      const expanded = fill(row.value, seen.concat(k));
      length += expanded.length;
      return expanded;
    });
  }
  const result = fill(text, []);
  return {
    value: problem === "Expansion limit" ? String(text) : result,
    masked,
    problem,
  };
}
export function usages(root, key, replacement) {
  const pattern = "{{" + key + "}}",
    hits = [];
  function visit(node, path) {
    if (!node || typeof node !== "object") return;
    for (const [k, v] of Object.entries(node)) {
      if (["response", "id", "relayBinding", "relayTokenId"].includes(k))
        continue;
      if (typeof v === "string" && v.includes(pattern)) {
        hits.push(path + "." + k);
        if (replacement)
          node[k] = v.replaceAll(pattern, () => "{{" + replacement + "}}");
      } else if (v && typeof v === "object") visit(v, path + "." + k);
    }
  }
  visit(root, "");
  return hits;
}
