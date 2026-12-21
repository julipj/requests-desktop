import { performance } from "node:perf_hooks";
import assert from "node:assert/strict";
import { parseRows } from "../../runner-data.mjs";
import { importDoc, subset } from "../../model.mjs";
import { validate } from "../../validation.mjs";
function measure(label, action) {
  const start = performance.now();
  const result = action();
  console.log(
    label,
    Math.round(performance.now() - start),
    "ms",
    Math.round(process.memoryUsage().rss / 1048576),
    "MiB RSS",
  );
  return result;
}
const source =
  "id,city,amount\r\n" +
  Array.from(
    { length: 100000 },
    (_, i) => String(i).padStart(6, "0") + ",Málaga 東京,12.00",
  ).join("\r\n");
const rows = measure("100k CSV", () => parseRows(source, "test.csv"));
assert.equal(rows.at(-1).id, "099999");
const collection = JSON.stringify({
  info: { name: "Load" },
  item: Array.from({ length: 5000 }, (_, i) => ({
    name: "Request " + i,
    request: { method: "GET", url: "http://127.0.0.1/items/{{id}}" },
  })),
});
const doc = measure(
  "5k requests",
  () => importDoc(JSON.parse(collection))[0].value,
);
const order = doc.item.map((x) => x.id).reverse();
const sorted = measure("5k reverse order", () => subset(doc, order));
assert.equal(sorted.item[0].name, "Request 4999");
assert.equal(sorted.item.length, 5000);
const warnings = measure("100k preflight (one request)", () =>
  validate(subset(doc, order.slice(0, 1)), [], [], rows, rows.length),
);
assert.equal(warnings.length, 0);
