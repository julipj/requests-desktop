import { test } from "node:test";
import assert from "node:assert/strict";
import { asCollection, parseImportText } from "../../openapi.mjs";
import { importDoc } from "../../model.mjs";

test("OpenAPI YAML, local references, operation overrides, no auth override and body samples", () => {
  const spec = parseImportText(`openapi: 3.1.0
info: {title: Pets}
servers:
  - url: "https://example.org/{version}/"
    variables: {version: {default: v1}}
security: [{key: []}]
components:
  securitySchemes:
    key: {type: apiKey, in: header, name: X-Key}
  schemas:
    Pet:
      type: object
      properties:
        id: {readOnly: true, type: integer}
        name: {example: Niño}
paths:
  /pets/{id}:
    parameters:
      - {name: id, in: path, example: 7}
      - {name: limit, in: query, example: 10}
    post:
      tags: [Pets]
      parameters:
        - {name: limit, in: query, example: 20}
        - {name: X-Info, in: header, example: hello}
      security: []
      requestBody:
        content:
          application/json:
            schema:
              $ref: '#/components/schemas/Pet'
`);
  const [c] = importDoc(asCollection(spec));
  assert.equal(c.value.auth.type, "apikey");
  const req = c.value.item[0].item[0].request;
  assert.equal(req.auth.type, "noauth");
  assert.equal(req.url, "{{baseUrl}}/pets/{{id}}?limit=20");
  assert.equal(
    c.value.variable.find((x) => x.key === "baseUrl").value,
    "https://example.org/v1",
  );
  assert.deepEqual(JSON.parse(req.body.raw), { name: "Niño" });
  assert.equal(req.header[0].value, "hello");
});
test("Swagger JSON, basic auth, encoded forms", () => {
  const spec = {
    swagger: "2.0",
    info: { title: "Example" },
    host: "example.org",
    basePath: "/api",
    securityDefinitions: { login: { type: "basic" } },
    security: [{ login: [] }],
    consumes: ["application/x-www-form-urlencoded"],
    paths: {
      "/send": {
        post: {
          parameters: [{ in: "formData", name: "text", default: "mañana" }],
        },
      },
    },
  };
  const [c] = importDoc(asCollection(parseImportText(JSON.stringify(spec))));
  assert.equal(c.value.item[0].request.body.urlencoded[0].value, "mañana");
  assert.equal(c.value.auth.type, "basic");
  assert.equal(c.value.variable.at(-1).value, "https://example.org/api");
});
test("Reject unresolved, remote, cyclic and invalid documents; pass Postman JSON through", () => {
  const doc = { openapi: "3.0.3", info: { title: "Test" }, paths: {} };
  assert.throws(() => asCollection(doc), /No HTTP/);
  for (const ref of ["#/missing", "https://example.org/api", "#/paths/~1x"]) {
    doc.paths["/x"] = { $ref: ref };
    assert.throws(() => asCollection(doc), /reference/);
  }
  assert.throws(
    () =>
      asCollection(
        parseImportText("openapi: 3.0.1\ninfo: {title: Test}\npaths: &a [*a]"),
      ),
    /recursive/,
  );
  assert.throws(() => parseImportText("bad: yaml"));
  const collection = { info: { name: "Test" }, item: [] };
  assert.equal(asCollection(collection), collection);
});
