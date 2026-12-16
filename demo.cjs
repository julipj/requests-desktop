// Only started by Requests --demo. No remote dependencies or filesystem routes.
const http = require("node:http");
module.exports = async function startDemo() {
  const server = http.createServer(async (req, res) => {
    const reply = (status, data) => {
      res.writeHead(status, {
        "Content-Type": "application/json; charset=utf-8",
        "Cache-Control": "no-store",
      });
      res.end(JSON.stringify(data));
    };
    try {
      let bytes = 0;
      const chunks = [];
      for await (const chunk of req) {
        bytes += chunk.length;
        if (bytes > 2 * 1024 * 1024)
          return reply(413, { error: "Demo limit is 2 MiB" });
        chunks.push(chunk);
      }
      const raw = Buffer.concat(chunks).toString("utf8");
      const url = new URL(req.url, "http://127.0.0.1");
      const [, service, entity, id] = url.pathname.split("/");
      if (
        service === "chain" &&
        req.headers.authorization !== "Bearer relay-demo-only"
      )
        return reply(401, { error: "Missing inherited bearer" });
      const region = url.searchParams.get("region") || "ES";
      if (service === "oauth" && entity === "token")
        return reply(200, {
          access_token: "relay-demo-only",
          token_type: "Bearer",
          expires_in: 3600,
        });
      if (entity === "error")
        return reply(422, {
          error: "Sample validation error",
          field: "region",
        });
      if (entity === "empty") {
        res.writeHead(204);
        return res.end();
      }
      if (entity === "session")
        res.setHeader(
          "Set-Cookie",
          "workspace=demo; Path=/; HttpOnly; SameSite=Lax",
        );
      const data = {
        service,
        entity,
        region,
        id: id || "0042",
        name: "Málaga · 東京",
        method: req.method,
        contentType: req.headers["content-type"],
        bytes,
      };
      if (raw)
        data.body = req.headers["content-type"]?.includes("json")
          ? JSON.parse(raw)
          : raw;
      if (entity === "list")
        data.items = Array.from({ length: 75 }, (_, n) => ({
          id: n + 1,
          name: service + " " + (n + 1),
          active: n % 4 !== 0,
        }));
      if (req.method === "POST") {
        res.setHeader(
          "Location",
          "/" +
            encodeURIComponent(service) +
            "/records/" +
            encodeURIComponent(data.id),
        );
        res.setHeader("X-Resource-Id", encodeURIComponent(data.id));
      }
      reply(req.method === "POST" ? 201 : 200, data);
    } catch {
      reply(400, { error: "Invalid demo request" });
    }
  });
  await new Promise((ok, fail) => {
    server.once("error", fail);
    server.listen(0, "127.0.0.1", ok);
  });
  server.unref();
  return "http://127.0.0.1:" + server.address().port;
};
