import { load, JSON_SCHEMA } from "js-yaml";

export function parseImportText(raw) {
  try {
    return JSON.parse(raw);
  } catch {
    let doc;
    try {
      doc = load(raw, { schema: JSON_SCHEMA, maxDepth: 80 });
    } catch (e) {
      throw Error(
        "Invalid JSON or YAML" +
          (e.mark ? " at line " + (e.mark.line + 1) : ""),
      );
    }
    if (!doc?.openapi && !doc?.swagger)
      throw Error("Expected Postman JSON or an OpenAPI JSON/YAML document");
    return doc;
  }
}

export function asCollection(doc, warnings = [], reserved = new Set()) {
  if (!doc?.openapi && !doc?.swagger) return doc;
  const old = doc.swagger === "2.0";
  if (!old && !/^3\.[01]\.\d+$/.test(doc.openapi))
    throw Error("Expected OpenAPI 3.0 / 3.1 or Swagger 2.0");
  if (!doc.info?.title || typeof doc.info.title !== "string" || !doc.paths)
    throw Error("Missing API title or paths");
  const notes = new Set(),
    groups = new Map(),
    values = new Map();
  let budget = 150000,
    count = 0,
    characters = 24000000;
  function check(obj, depth = 0) {
    if (typeof obj === "string") characters -= obj.length;
    if (--budget < 0 || depth > 80 || characters < 0)
      throw Error("API definition too large or recursive");
    if (obj && typeof obj === "object")
      for (const v of Object.values(obj)) check(v, depth + 1);
  }
  check(doc);
  function resolve(obj, depth = 0) {
    if (!obj?.$ref) return obj || {};
    const ref = obj.$ref;
    if (depth > 20 || typeof ref !== "string" || !ref.startsWith("#/"))
      throw Error(
        "Bundle external or cyclic references into the API file before importing",
      );
    let target = doc;
    for (const part of decodeURIComponent(ref.slice(2)).split("/")) {
      const key = part.replaceAll("~1", "/").replaceAll("~0", "~");
      if (!target || !Object.hasOwn(target, key))
        throw Error("Unresolved API reference: " + ref);
      target = target[key];
    }
    return resolve(target, depth + 1);
  }
  function sample(input, depth = 0, seen = new Set()) {
    if (--budget < 0) throw Error("Too many expanded schemas");
    const s = resolve(input);
    if (seen.has(s) || depth > 12) {
      notes.add("Recursive samples truncated");
      return undefined;
    }
    const next = (x) => sample(x, depth + 1, new Set([...seen, s]));
    for (const v of [
      s.example,
      s.default,
      s.enum?.[0],
      Object.values(s.examples || {})[0],
    ]) {
      if (v !== undefined) {
        if (
          v &&
          typeof v === "object" &&
          s.examples &&
          v === Object.values(s.examples)[0]
        ) {
          const example = resolve(v);
          if (Object.hasOwn(example, "value")) return example.value;
          if (example.externalValue) {
            notes.add("External examples skipped");
            continue;
          }
        }
        return v;
      }
    }
    if (s.schema) return next(s.schema);
    if (s.oneOf || s.anyOf) return next((s.oneOf || s.anyOf)[0]);
    if (s.allOf || s.properties || s.type === "object")
      return Object.fromEntries([
        ...(s.allOf || []).flatMap((x) => Object.entries(next(x) || {})),
        ...Object.entries(s.properties || {})
          .filter(([, v]) => !resolve(v).readOnly)
          .map(([k, v]) => [k, next(v)]),
      ]);
    if (s.type === "array") return [next(s.items)];
    notes.add("Review generated sample values before sending");
    return s.type === "boolean"
      ? false
      : ["number", "integer"].includes(s.type)
        ? (s.minimum ?? 0)
        : "";
  }
  function variable(key, value) {
    if (
      !key.trim() ||
      /[{}\r\n]/.test(key) ||
      key.startsWith("$") ||
      key.startsWith("vault:")
    )
      throw Error("Invalid variable name in API definition");
    const text = String(value ?? "");
    check(text);
    let name = key,
      n = 2;
    while (
      reserved.has(name) ||
      (values.has(name) && values.get(name) !== text)
    )
      name = key + "_" + n++;
    if (reserved.has(key))
      notes.add(
        "Using " +
          name +
          " to avoid overriding " +
          key +
          " from an environment",
      );
    values.set(name, text);
    return "{{" + name + "}}";
  }
  function auth(list) {
    if (!list) return;
    if (!list.length || !Object.keys(list[0]).length) return { type: "noauth" };
    const names = Object.keys(list[0]);
    if (list.length > 1 || names.length > 1)
      notes.add("Multiple security schemes · review the first scheme selected");
    const key = names[0],
      schemes =
        doc.securityDefinitions || doc.components?.securitySchemes || {};
    const scheme = resolve(Object.hasOwn(schemes, key) ? schemes[key] : null);
    const kind = String(scheme.scheme || scheme.type).toLowerCase();
    notes.add("Configure authorization credentials before sending");
    const type = kind === "oauth2" ? "bearer" : kind;
    if (kind === "oauth2")
      notes.add(
        "OAuth 2.0 uses a bearer placeholder · configure your token flow separately",
      );
    let fields;
    if (type === "basic")
      fields = {
        username: variable(key + "Username", ""),
        password: variable(key + "Password", ""),
      };
    else if (type === "bearer") fields = { token: variable(key + "Token", "") };
    else if (type === "apikey" && ["query", "header"].includes(scheme.in))
      fields = {
        in: scheme.in,
        key: scheme.name,
        value: variable(key + "Value", ""),
      };
    else {
      notes.add("Unsupported security scheme: " + key);
      return { type: "noauth" };
    }
    return {
      type,
      [type]: Object.entries(fields).map(([key, value]) => ({
        key,
        value,
        type: "string",
      })),
    };
  }
  const root = {
    info: {
      name: doc.info.title,
      schema:
        "https://schema.getpostman.com/json/collection/v2.1.0/collection.json",
    },
    item: [],
    auth: auth(doc.security),
  };
  for (const [path, pathSpec] of Object.entries(doc.paths)) {
    if (!path.startsWith("/")) continue;
    const route = resolve(pathSpec);
    for (const [method, operation] of Object.entries(route)) {
      if (!/^(get|post|put|delete|patch|head|options|trace)$/.test(method))
        continue;
      if (++count > 5000) throw Error("Too many operations");
      const servers = operation.servers || route.servers || doc.servers || [],
        server = servers[0];
      if (servers.length > 1)
        notes.add("First server selected · check baseUrl");
      let base = old
        ? (doc.host
            ? ((operation.schemes || doc.schemes || [])[0] || "https") +
              "://" +
              doc.host
            : "") + (doc.basePath || "")
        : (server?.url || "").replace(
            /\{([^{}]+)\}/g,
            (_, k) => server.variables?.[k]?.default ?? "",
          );
      if (!/^https?:\/\//i.test(base))
        notes.add("Set an absolute baseUrl before sending");
      const prefix = variable("baseUrl", base.replace(/\/$/, ""));
      const params = new Map(),
        header = [],
        query = [],
        cookies = [],
        form = [],
        segments = new Map();
      const request = {
        method: method.toUpperCase(),
        header,
        auth: auth(operation.security),
      };
      for (const entry of [
        ...(route.parameters || []),
        ...(operation.parameters || []),
      ]) {
        const p = resolve(entry);
        params.set(p.in + ":" + p.name, p);
      }
      function body(mime, obj) {
        const value = sample(obj);
        check(value);
        if (
          mime === "application/x-www-form-urlencoded" ||
          mime === "multipart/form-data"
        ) {
          const mode = mime.startsWith("multipart") ? "formdata" : "urlencoded";
          request.body = {
            mode,
            [mode]: Object.entries(value || {}).map(([key, x]) => ({
              key,
              value: String(x),
              type: "text",
            })),
          };
        } else {
          const json = mime.includes("json");
          header.push({ key: "Content-Type", value: mime });
          request.body = {
            mode: "raw",
            raw: json ? JSON.stringify(value, null, 2) : String(value ?? ""),
            options: { raw: { language: json ? "json" : "text" } },
          };
        }
      }
      for (const p of params.values()) {
        if (p.in === "body") {
          body(
            (operation.consumes || doc.consumes || [])[0] || "application/json",
            p,
          );
          continue;
        }
        const key = p.name,
          value = String(sample(p) ?? "");
        check(value);
        if (p.in === "path") segments.set(key, value);
        if (p.in === "query")
          query.push(encodeURIComponent(key) + "=" + encodeURIComponent(value));
        if (p.in === "header") header.push({ key, value });
        if (p.in === "cookie")
          cookies.push(key + "=" + encodeURIComponent(value));
        if (p.in === "formData")
          form.push({ key, value, type: p.type === "file" ? "file" : "text" });
      }
      if (cookies.length)
        header.push({ key: "Cookie", value: cookies.join("; ") });
      if (form.length) {
        const mode = (operation.consumes || doc.consumes || []).includes(
          "application/x-www-form-urlencoded",
        )
          ? "urlencoded"
          : "formdata";
        request.body = { mode, [mode]: form };
      }
      const content = resolve(operation.requestBody).content || {};
      const mime =
        Object.keys(content).find((k) => k.includes("json")) ||
        Object.keys(content)[0];
      if (mime) body(mime, content[mime]);
      request.url =
        prefix +
        path.replace(/\{([^{}]+)\}/g, (_, k) => variable(k, segments.get(k))) +
        (query.length ? "?" + query.join("&") : "");
      const tag = operation.tags?.[0];
      if (tag && !groups.has(tag)) {
        const folder = { name: tag, item: [] };
        groups.set(tag, folder);
        root.item.push(folder);
      }
      const item = {
        name:
          operation.summary ||
          operation.operationId ||
          request.method + " " + path,
        request,
      };
      check(item);
      (groups.get(tag) || root).item.push(item);
    }
  }
  if (!count) throw Error("No HTTP operations in API definition");
  warnings.push(...notes);
  root.variable = Array.from(values, ([key, value]) => ({
    key,
    value,
    type: "string",
  }));
  return root;
}
