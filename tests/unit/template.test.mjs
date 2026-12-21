import test from "node:test";
import assert from "node:assert/strict";
import { staticTemplate } from "../../template.mjs";
test("nested groups, parent and root lookups, conditional branches and metadata", () => {
  assert.equal(
    staticTemplate(
      "{{#each groups}}{{#each rows}}{{#if visible}}{{@index}} {{../title}} {{@root.city}} {{value}}{{else}}hidden{{/if}}{{else}}empty{{/each}}{{/each}}",
      {
        city: "Málaga",
        groups: [
          {
            title: "A",
            rows: [{ visible: true, value: "東京" }, { visible: false }],
          },
          { rows: [] },
        ],
      },
    ),
    "0 A Málaga 東京hiddenempty",
  );
  assert.equal(
    staticTemplate(
      "{{#with obj}}{{#each this}}{{@key}}={{this}}{{#unless @last}},{{/unless}}{{/each}}{{/with}}",
      { obj: { a: 1, b: 2 } },
    ),
    "a=1,b=2",
  );
});
test("values are escaped once and never interpreted as a second template", () => {
  assert.equal(
    staticTemplate("{{#each rows}}{{this}}{{/each}}", {
      rows: ["<img>", "{{secret}}"],
      secret: "no",
    }),
    "&lt;img&gt;{{secret}}",
  );
  assert.equal(staticTemplate("{{constructor}}", {}), "");
  assert.throws(() =>
    staticTemplate("{{#each rows}}{{this}}{{/each}}", {
      rows: Array(1001).fill("a"),
    }),
  );
  assert.throws(() => staticTemplate("{{#if ok}}{{/each}}", {}));
});
