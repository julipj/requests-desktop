import { workspace, collection, newRequest, uid } from "./model.mjs";
const stages = [
  "Development",
  "Integration",
  "QA",
  "Staging",
  "Preproduction",
  "Production",
];
const regions = [
  "Madrid",
  "Frankfurt",
  "London",
  "São Paulo",
  "Tokyo",
  "Montréal",
];
const item = (key, value, type = "default") => ({
  key,
  value,
  type,
  enabled: true,
});
export function demoWorkspace(base) {
  const space = workspace("Requests · Demo");
  space.demoOrigin = base;
  space.globals = [
    item("company", "Northwind Demo"),
    item("trace", "{{$guid}}"),
    item("locale", "es-ES"),
  ];
  space.envs = regions.flatMap((city, i) =>
    stages.map((stage, j) => {
      const region = ["ES", "DE", "GB", "BR", "JP", "CA"][i];
      return {
        id: uid(),
        name: stage + " · " + city,
        values: [
          item("baseUrl", base),
          item("region", region),
          item("stage", stage),
          item("city", city),
          item("customerId", "00" + (10 * i + j + 1)),
          item("tenant", region.toLowerCase() + "-" + stage.toLowerCase()),
          item("username", "demo-" + region),
          item("password", "fake-" + i + j, "secret"),
          item("apiToken", "sample-" + j + i, "secret"),
          item(
            "locale",
            ["es-ES", "de-DE", "en-GB", "pt-BR", "ja-JP", "fr-CA"][i],
          ),
          item("tokenUrl", "{{baseUrl}}/oauth/token"),
          item("note", ""),
          { ...item("legacy", "v1"), disabled: true, enabled: false },
        ],
      };
    }),
  );
  space.env = space.envs[0].id;
  space.cookies = {
    version: "tough-cookie@4.1.4",
    storeType: "MemoryCookieStore",
    rejectPublicSuffixes: true,
    cookies: Array.from({ length: 24 }, (_, n) => ({
      key: ["session_id", "language", "consent", "feature_flag"][n % 4],
      value: "demo-" + n,
      domain:
        n < 4 ? "127.0.0.1" : "service-" + Math.floor(n / 4) + ".example.test",
      path: "/",
      hostOnly: true,
      httpOnly: n % 4 === 0,
      secure: n > 4,
      sameSite: "lax",
      creation: new Date().toISOString(),
      ...(n % 5 === 3
        ? {
            expires: new Date(
              Date.now() + (n === 3 ? -1 : 30) * 86400000,
            ).toISOString(),
          }
        : {}),
    })),
  };
  space.pending = {};
  space.tabs = [];
  space.collections = [
    "Customers",
    "Orders",
    "Billing",
    "Products",
    "Fulfillment",
    "Support",
  ].map((name, i) => {
    const c = collection(name);
    c.variable = [
      item("service", name.toLowerCase()),
      item("region", "global"),
    ];
    const make = (title, path, method = "GET") => {
      const x = newRequest(title),
        r = x.request;
      r.url = "{{baseUrl}}/{{service}}/" + path + "?region={{region}}";
      r.method = method;
      r.header = [
        { key: "X-Tenant", value: "{{tenant}}" },
        { key: "X-Trace", value: "{{$guid}}" },
      ];
      if (["POST", "PUT", "PATCH"].includes(method))
        r.body = {
          mode: "raw",
          raw: '{\n  "city": "{{city}}",\n  "message": "¡Hola, 東京!"\n}',
          options: { raw: { language: "json", relayAuto: true } },
        };
      x.event = [
        {
          listen: "test",
          script: {
            type: "text/javascript",
            exec: [
              'pm.test("HTTP success", () => pm.expect(pm.response.code).to.be.below(400))',
              ...(path.startsWith("profile")
                ? ['pm.environment.set("lastId",pm.response.json().id)']
                : []),
            ],
          },
        },
      ];
      return x;
    };
    c.item = [
      make("Get profile", "profile/{{customerId}}"),
      make("Create record", "create", "POST"),
      make("List records", "list"),
      {
        id: uid(),
        name: "Updates",
        item: [
          make("Update", "update/{{customerId}}", "PUT"),
          make("Patch", "update/{{customerId}}", "PATCH"),
          make("Delete", "delete/{{customerId}}", "DELETE"),
        ],
      },
      {
        id: uid(),
        name: "Examples",
        item: [
          make("Set session cookie", "session"),
          make("Empty response", "empty"),
          make("Validation error", "error"),
          make("OAuth profile", "private"),
        ],
      },
    ];
    c.item[4].item[3].request.auth = {
      type: "oauth2",
      oauth2: [
        item("accessTokenUrl", "{{tokenUrl}}"),
        item("clientId", "demo"),
        item("clientSecret", "fake"),
        item("grant_type", "client_credentials"),
      ],
    };
    const data = regions.map((city, n) => ({
      city,
      customerId: String(n + 1).padStart(4, "0"),
    }));
    space.runners.push({
      id: uid(),
      name: name + " · Regional checks",
      collection: c.id,
      env: space.envs[i].id,
      order: c.item.slice(0, 3).map((x) => x.id),
      iterations: data.length,
      data,
      file: "regions.json",
      delay: 0,
      types: {},
      persist: true,
      stop: false,
    });
    return c;
  });
  space.tabs = space.collections[0].item.slice(0, 3).map((x) => x.id);
  space.active = space.tabs[0];
  return space;
}
export function reconnectDemo(space, base) {
  if (!space.demoOrigin) return;
  if (!space.chainDemo) {
    const c = collection("Script lab"),
      get = newRequest("Read profile"),
      post = newRequest("Send transformed ID");
    c.auth = { type: "bearer", bearer: [item("token", "relay-demo-only")] };
    c.variable = [item("demoServer", base)];
    get.request.url =
      "{{demoServer}}/chain/profile/{{sampleId}}?region={{sampleRegion}}";
    get.event = [
      {
        listen: "test",
        script: {
          type: "text/javascript",
          exec: [
            'pm.test("Inherited bearer accepted", () => pm.response.to.have.status(200))',
            'pm.collectionVariables.set("processedId", "processed-" + pm.response.json().id)',
          ],
        },
      },
    ];
    Object.assign(post.request, {
      url: "{{demoServer}}/chain/create?region={{sampleRegion}}",
      method: "POST",
      header: [item("Content-Type", "application/json")],
      body: {
        mode: "raw",
        raw: '{\n  "profile": "{{processedId}}",\n  "random": {{$randomInt}}\n}',
        options: { raw: { language: "json" } },
      },
    });
    post.event = [
      {
        listen: "test",
        script: {
          type: "text/javascript",
          exec: [
            'pm.test("Inherited bearer accepted", () => pm.response.to.have.status(201))',
            'pm.test("GET value transformed and sent", () => pm.expect(pm.response.json().body.profile).to.equal("processed-" + pm.iterationData.get("sampleId")))',
            'pm.test("Generated number", () => pm.expect(pm.response.json().body.random).to.be.a("number"))',
          ],
        },
      },
    ];
    c.item = [{ id: uid(), name: "Inherited bearer", item: [get, post] }];
    space.collections.push(c);
    space.runners.push({
      id: uid(),
      name: "GET → POST · Inherited auth",
      collection: c.id,
      env: "",
      order: [get.id, post.id],
      iterations: 1,
      data: [{ sampleId: "0042", sampleRegion: "ES" }],
      file: "profile.json",
      delay: 0,
      types: {},
      persist: true,
      stop: false,
    });
    space.chainDemo = c.id;
  }
  for (const row of space.collections.find((c) => c.id === space.chainDemo)
    ?.variable || [])
    if (row.key === "demoServer" && row.value === space.demoOrigin)
      row.value = base;
  if (space.demoOrigin === base) return;
  for (const env of space.envs)
    for (const row of env.values)
      if (row.key === "baseUrl" && row.value === space.demoOrigin)
        row.value = base;
  space.demoOrigin = base;
}
