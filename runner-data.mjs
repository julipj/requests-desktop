import Papa from "papaparse";
export function parseRows(source, file) {
  let rows;
  if (/\.json$/i.test(file)) {
    rows = JSON.parse(source);
  } else {
    // Choose the first separator outside quoted column names. Do not infer
    // a delimiter from decimal commas or free text in the data rows.
    let delimiter = ",",
      quoted = false;
    for (const char of source.trimStart()) {
      if (char === '"') quoted = !quoted;
      if (quoted) continue;
      if (char === "\n" || char === "\r") break;
      if ([",", ";", "\t"].includes(char)) {
        delimiter = char;
        break;
      }
    }
    const csv = Papa.parse(source, {
      skipEmptyLines: "greedy",
      delimiter,
    });
    if (csv.errors.length) throw Error(csv.errors[0].message);
    const [header = [], ...body] = csv.data;
    if (header.some((k) => !k.trim()))
      throw Error("CSV contains an empty column name.");
    if (new Set(header).size !== header.length)
      throw Error(
        "Duplicate CSV column names. Give each column a unique name.",
      );
    rows = body.map((cells, i) => {
      if (cells.length !== header.length)
        throw Error(
          "CSV data row " +
            (i + 1) +
            " has " +
            cells.length +
            " fields. Expected " +
            header.length +
            ".",
        );
      return Object.fromEntries(header.map((k, j) => [k, cells[j]]));
    });
  }
  if (
    !Array.isArray(rows) ||
    !rows.length ||
    rows.some(
      (x) =>
        !x ||
        typeof x !== "object" ||
        Array.isArray(x) ||
        !Object.keys(x).length ||
        Object.keys(x).some((k) => !k.trim()),
    )
  )
    throw Error(
      "Use a nonempty array of objects with named keys or a CSV with a header and data.",
    );
  return rows;
}
export function asType(v, type) {
  if (type === "Original") return v;
  if (type === "Text")
    return typeof v === "object" ? JSON.stringify(v) : String(v);
  const text = String(v).trim();
  if (type === "Boolean" && /^(true|false)$/i.test(text))
    return text.toLowerCase() === "true";
  if (
    type === "Number" &&
    /^[+-]?(?:\d+\.?\d*|\.\d+)(?:e[+-]?\d+)?$/i.test(text) &&
    Number.isFinite(+text) &&
    (!Number.isInteger(+text) || Number.isSafeInteger(+text))
  )
    return Number(text);
  if (type === "JSON") return typeof v === "string" ? JSON.parse(v) : v;
  throw Error("Invalid " + type.toLowerCase() + " value");
}
export function convertRows(rows, types = {}) {
  return rows?.map((row, i) =>
    Object.fromEntries(
      Object.entries(row).map(([k, v]) => {
        try {
          return [
            k,
            asType(v, Object.hasOwn(types, k) ? types[k] : "Original"),
          ];
        } catch {
          throw Error(
            "Row " +
              (i + 1) +
              " · " +
              k +
              " cannot be converted to " +
              types[k],
          );
        }
      }),
    ),
  );
}
export function stats(rows) {
  const times = rows
    .map((x) => x.ms)
    .filter(Number.isFinite)
    .sort((a, b) => a - b);
  const p = (n) => times[Math.ceil(times.length * n) - 1] ?? "–";
  return {
    min: times[0] ?? "–",
    median: p(0.5),
    p95: p(0.95),
    p99: p(0.99),
    max: p(1),
    bytes: rows.reduce((s, x) => s + (x.bytes || 0), 0),
    errors: rows.filter((x) => x.bad).length,
  };
}
export function runProblem(run) {
  if (!run.name?.trim()) return "Enter a runner name.";
  if (!Number.isSafeInteger(+run.iterations) || +run.iterations < 1)
    return "Iterations must be a positive whole number.";
  if (
    run.delay === "" ||
    !Number.isSafeInteger(+run.delay) ||
    +run.delay < 0 ||
    +run.delay > 2147483647
  )
    return "Enter a whole delay between 0 and 2147483647 ms.";
  if (!run.order.length) return "Select at least one request.";
  return "";
}
