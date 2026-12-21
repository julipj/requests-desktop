require("./postman-compat.cjs");
const { Runner } = require("postman-runtime");
const sdk = require("postman-collection");
const { jar } = require("postman-request");
const { inspect } = require("node:util");

async function execute(options, emit, onToken) {
  if (!options.retry?.length && options.retryTransient) {
    const eligible = new Set();
    function visit(node) {
      if (node.event?.some((x) => !x.disabled)) return;
      if (node.request && ["GET", "HEAD"].includes(node.request.method))
        eligible.add(node.id);
      for (const child of node.item || []) visit(child);
    }
    visit(options.collection);
    let queue = [];
    function collect(row) {
      if (
        !eligible.has(row.id) ||
        ![502, 503, 504].includes(row.code) ||
        row.error
      )
        return;
      const wait = row.headers?.find(
        (h) => h.key.toLowerCase() === "retry-after",
      )?.value;
      const ms = wait
        ? Number.isFinite(+wait)
          ? +wait * 1000
          : Date.parse(wait) - Date.now()
        : 0;
      if (!Number.isFinite(ms) || ms > 30000) return;
      queue.push({
        id: row.id,
        iteration: row.iteration,
        data: options.data?.[row.iteration - 1] ?? options.data?.at(-1) ?? {},
        wait: ms,
      });
    }
    let previous = await executeOne(
      options,
      (row) => {
        collect(row);
        emit(row);
      },
      onToken,
    );
    for (
      let i = 1;
      i <= Math.min(3, Number(options.retryTransient)) && queue.length;
      i++
    ) {
      const retry = queue;
      queue = [];
      for (const step of retry) {
        await new Promise((resolve) =>
          setTimeout(resolve, Math.max(step.wait, 500 * 2 ** (i - 1))),
        );
        const collection = {
          ...options.collection,
          variable: previous.variable || options.collection.variable,
        };
        previous = await execute(
          {
            ...options,
            ...previous,
            collection,
            retry: [step],
            retryTransient: 0,
          },
          (row) => {
            collect(row);
            emit({ ...row, attempt: i + 1 });
          },
          onToken,
        );
      }
    }
    return previous;
  }
  if (!options.retry?.length) return executeOne(options, emit, onToken);
  let previous = {};
  const select = (group, id) => ({
    ...group,
    item: group.item.flatMap((x) => {
      if (x.request) return x.id === id ? [x] : [];
      const child = select(x, id);
      return child.item.length ? [child] : [];
    }),
  });
  for (const step of options.retry) {
    const collection = step.all
      ? structuredClone(options.collection)
      : select(options.collection, step.id);
    if (!collection.item.length) throw Error("Retry target is missing");
    if (previous.variable) collection.variable = previous.variable;
    previous = await executeOne(
      {
        ...options,
        ...previous,
        collection,
        iterations: 1,
        data: [step.data],
        single: !step.all,
        stop: false,
      },
      (row) => emit({ ...row, iteration: step.iteration }),
      onToken,
    );
  }
  return previous;
}
function executeOne(
  {
    collection,
    library = collection,
    blockedNested = [],
    packages = [],
    vault,
    renewals = {},
    env = [],
    globals = [],
    cookies,
    data = [],
    iterations = 1,
    delay = 0,
    stop = false,
    stopTests = stop,
    stopNetwork = stop,
    stopScripts = stop,
    quiet = false,
    single = false,
    files = {},
    settings = {},
  },
  emit,
  onToken = () => {},
) {
  const modules = Object.create(null);
  for (const entry of packages) {
    const key = entry.name.trim();
    if (!key || entry.disabled) continue;
    if (Object.hasOwn(modules, key) || Object.hasOwn(Object.prototype, key))
      throw Error("Duplicate or reserved script package: " + key);
    modules[key] = { data: entry.source };
  }
  const vaultSecrets = vault
    ? new sdk.VariableScope({
        prefix: "vault:",
        values: vault.values
          .filter((v) => v.key && !v.disabled)
          .map((x) => ({ ...x, key: "vault:" + x.key, type: "string" })),
      })
    : undefined;
  if (vaultSecrets)
    vaultSecrets._ = { allowScriptAccess: () => vault.scripts === true };
  // The runtime treats Postman's secret display type as a string.
  // Apply the original scope's masking metadata to the values returned by scripts.
  function preserveSecrets(rows) {
    const masked = new Set(
      (rows || []).filter((x) => x.type === "secret").map((x) => x.key),
    );
    return (values) =>
      values
        .toJSON()
        .map((row) => (masked.has(row.key) ? { ...row, type: "secret" } : row));
  }
  const savedEnv = preserveSecrets(env);
  const savedGlobals = preserveSecrets(globals);
  const savedCollection = preserveSecrets(collection.variable);
  const environment = new sdk.VariableScope({ values: env });
  const globalVars = new sdk.VariableScope({ values: globals });
  const cookieJar = cookies
    ? jar().constructor.deserializeSync(cookies)
    : jar();
  const perRequestTimeout = new Map();
  const defaultTimeout = Math.max(1, Number(settings.timeout) || 60000);
  function normalize(group) {
    for (const x of group.item || []) {
      if (x.item) normalize(x);
      if (x.request && x.relay) {
        const p = (x.protocolProfileBehavior ??= {});
        const o = x.relay;
        if (o.timeout !== "" && o.timeout != null) {
          const ms = Number(o.timeout);
          if (!Number.isSafeInteger(ms) || ms < 1 || ms > 2147483647)
            throw Error(
              "Request timeout must be a positive whole number of milliseconds",
            );
          perRequestTimeout.set(x.id, ms);
        }
        if (
          o.maxRedirects !== "" &&
          o.maxRedirects != null &&
          (!Number.isSafeInteger(+o.maxRedirects) || +o.maxRedirects < 0)
        )
          throw Error("Invalid redirect limit");
        for (const [k, v] of Object.entries({
          verify: "strictSSL",
          redirect: "followRedirects",
          protocol: "protocolVersion",
          maxRedirects: "maxRedirects",
        })) {
          if (o[k] != null && o[k] !== "")
            p[v] = k === "maxRedirects" ? Number(o[k]) : o[k];
        }
        if (o.cookies !== undefined) p.disableCookies = !o.cookies;
      }
      const b = x.request?.body;
      const sources =
        b?.mode === "file"
          ? [b.file?.src]
          : b?.mode === "formdata"
            ? b.formdata
                .filter((p) => p.type === "file" && !p.disabled)
                .flatMap((p) => p.src)
            : [];
      for (const src of sources)
        if (!Object.hasOwn(files, src))
          throw Error("Select the attachment again in Body before sending");
      const u = x.request?.url;
      if (u?.raw && !u.host) {
        const parsed = new sdk.Url(u.raw).toJSON();
        x.request.url = { ...parsed, ...u };
      }
    }
  }
  normalize(collection);
  const { proxy, certificates = [] } = settings;
  const certs = certificates
    .filter((x) => x.enabled !== false)
    .map(({ host, cert, key, pfx, passphrase }) => {
      if (!/^[a-z0-9.-]+(:\d+)?$/i.test(host) || !(pfx || (cert && key)))
        throw Error("Complete the client certificate details in Preferences");
      const row = { matches: ["https://" + host + "/*"], passphrase };
      for (const [k, src] of Object.entries({ cert, key, pfx }))
        if (src) {
          if (!Object.hasOwn(files, src))
            throw Error("Reselect certificate files in Preferences");
          row[k] = { src };
        }
      return row;
    });
  if (proxy?.enabled && (!proxy.host || !Number(proxy.port)))
    throw Error("Enter a proxy host and port in Preferences");
  let row;
  const fail = (e) => {
    if (e && row && !row.error) {
      row.error = e.message || String(e);
      if (e.stack)
        row.scriptStack = String(e.stack).split("\n").slice(0, 10).join("\n");
      if (e.lineNumber)
        row.error +=
          " · line " +
          e.lineNumber +
          (e.columnNumber ? " column " + e.columnNumber : "");
    }
  };
  return new Promise((resolve, reject) => {
    let currentRun;
    async function refreshOAuth2Token(id, callback) {
      const opts = Object.hasOwn(renewals, id) && renewals[id];
      if (!opts) return callback(null, null);
      try {
        const { issued, nextGrant } = await import("./tokens.mjs");
        const grant_type = nextGrant(opts);
        if (grant_type) {
          const t = await require("./oauth.cjs")(
            { ...opts, grant_type },
            undefined,
            undefined,
            { settings, files },
          );
          const patch = issued(t, opts);
          Object.assign(opts, patch);
          onToken({ id, patch });
        }
        callback(null, opts.accessToken);
      } catch (error) {
        reject(error);
        currentRun?.abort();
        currentRun?.host?.dispose();
      }
    }
    new Runner().run(
      new sdk.Collection(collection),
      {
        certificates: new sdk.CertificateList(null, certs),
        proxies: new sdk.ProxyConfigList(
          null,
          proxy?.enabled
            ? [
                {
                  ...proxy,
                  match: "http+https://*:*/*",
                  port: Number(proxy.port),
                  authenticate: !!proxy.username,
                },
              ]
            : [],
        ),
        fileResolver: {
          readFile(src, cb) {
            if (!Object.hasOwn(files, src))
              return cb(Error("Choose file first"));
            require("fs").readFile(files[src], cb);
          },
          stat(src, cb) {
            if (!Object.hasOwn(files, src))
              return cb(Error("Choose file first"));
            require("fs").stat(files[src], cb);
          },
          createReadStream(src) {
            if (!Object.hasOwn(files, src)) throw Error("Choose file first");
            return require("fs").createReadStream(files[src]);
          },
        },
        script: {
          packageResolver(_, done) {
            done(null, modules);
          },
          requestResolver(id, context, done) {
            function find(group) {
              for (const x of group.item || []) {
                if (x.request && x.id === id) return x;
                if (x.item) {
                  const hit = find(x);
                  if (hit) return hit;
                }
              }
            }
            const target = id && find(library);
            if (!target)
              return done(Error("Unknown request in this collection"));
            if (blockedNested.includes(id))
              return done(
                Error(
                  "OAuth environment or configuration changed. Get a new token before sending.",
                ),
              );
            try {
              normalize({ item: [target] });
            } catch (error) {
              return done(error);
            }
            done(null, library);
          },
        },
        environment,
        vaultSecrets,
        globals: globalVars,
        data,
        iterationCount: iterations,
        timeout: {
          // A collection may legitimately run longer than the runtime's three-minute default.
          global: 0,
          request: Math.max(1, Number(settings.timeout) || 60000),
          script: 10000,
        },
        delay: { item: delay },
        stopOnError: stopNetwork && stopScripts,
        stopOnFailure: stopTests,
        disableSNR: single,
        requester: {
          cookieJar,
          timings: true,
          verbose: true,
          authorizer: { refreshOAuth2Token },
          useWhatWGUrlParser: true,
          protocolVersion: settings.protocol || "auto",
          maxRedirects: Number(settings.maxRedirects) || 10,
          strictSSL: settings.verify !== false,
          followRedirects: settings.redirect !== false,
          disableCookies: settings.cookies === false,
        },
      },
      (err, run) => {
        if (err) return reject(err);
        currentRun = run;
        const control = ({ data }) => {
          if (data.command === "pause") run.pause();
          else if (data.command === "resume") run.resume();
        };
        process.parentPort?.on("message", control);
        process.parentPort?.postMessage({ playback: "ready" });
        run.start({
          pause() {
            process.parentPort?.postMessage({ playback: "paused" });
          },
          resume() {
            process.parentPort?.postMessage({ playback: "running" });
          },
          beforeItem(e, c, item) {
            row = {
              time: Date.now(),
              iteration: c.iteration + 1,
              id: item.id,
              name: item.name,
              method: item.request.method,
              url: item.request.url.toString(),
              tests: [],
              logs: [],
            };
            fail(e);
          },
          beforeRequest(e, c, req, item, control) {
            // Runtime constructs the HTTP requester from this pool immediately after beforeRequest.
            if (run.requester?.options)
              run.requester.options.timeout =
                perRequestTimeout.get(item?.id) || defaultTimeout;
            // Runtime reports signing failures as warnings. Never dispatch an unsigned JWT request.
            if (row?.signingFailed) {
              control.abort();
              return;
            }
            const auth = req.auth;
            if (auth?.type === "jwt" || auth?.type === "oauth2") {
              const query =
                auth.parameters().get("addTokenTo") ===
                (auth.type === "jwt" ? "queryParam" : "queryParams");
              const key =
                auth.type === "jwt"
                  ? auth.parameters().get("queryParamKey") || "token"
                  : "access_token";
              const value = query
                ? req.url.query.get(key)
                : req.headers.get("Authorization");
              if (!value || String(value).includes("{{")) {
                fail(Error("Missing or unresolved " + auth.type + " token"));
                control.abort();
              }
            }
          },
          request(e, c, res, req, item, cookies, history) {
            const execution = history?.execution;
            const hops = (execution?.data || []).map(
              ({ request, response, timings, session }) => ({
                request: request && {
                  method: request.method,
                  url: request.href,
                  headers: request.headers,
                  httpVersion: request.httpVersion,
                },
                response: response && {
                  status: response.statusCode,
                  headers: response.headers,
                  httpVersion: response.httpVersion,
                  downloadedBytes: response.downloadedBytes,
                },
                timings,
                reused: session?.reused,
                connection: execution.sessions?.[session?.id],
              }),
            );
            // pm.sendRequest also fires request. It must not replace the parent exchange.
            const exchange = c.scriptId
              ? {
                  method: req?.method,
                  time: hops[0]?.timings?.start || Date.now(),
                  iteration: row.iteration,
                  tests: [],
                  logs: [],
                  completed: Date.now(),
                }
              : row;
            if (c.scriptId) (row.scriptRequests ??= []).push(exchange);
            exchange.hops = (exchange.hops || []).concat(hops);
            exchange.received = Date.now();
            exchange.timings = hops.at(-1)?.timings?.offset;
            exchange.cookies = cookies;
            if (e && !c.scriptId) row.networkError = true;
            if (e && !exchange.error) exchange.error = e.message || String(e);
            if (req) {
              exchange.url = req.url.toString();
              exchange.sent = req.toJSON();
            }
            if (res) {
              const decoded = res.text();
              const changed =
                res.stream &&
                !Buffer.from(decoded || "", "utf8").equals(res.stream);
              Object.assign(exchange, {
                code: res.code,
                status: res.status,
                ms: res.responseTime,
                headers: hops.at(-1)?.response?.headers || res.headers.toJSON(),
                binary:
                  changed ||
                  !/^(text\/|application\/(.*json|.*xml|javascript))/i.test(
                    res.headers.get("Content-Type") || "",
                  )
                    ? res.stream?.toString("base64")
                    : undefined,
                decodingWarning:
                  changed &&
                  decoded?.includes("\uFFFD") &&
                  /^(text\/|application\/(.*json|.*xml|javascript))/i.test(
                    res.headers.get("Content-Type") || "",
                  ),
                body: decoded,
                bytes: res.stream?.length,
              });
            }
          },
          assertion(c, list) {
            for (const a of list)
              row.tests.push({
                name: a.name,
                pass: !!a.passed,
                skip: !!a.skipped,
                error: a.error?.message,
              });
          },
          console(c, level, ...args) {
            if (
              row &&
              level === "warn" &&
              /^runtime~(jwt|awsv4|oauth2)\.auth: could not sign/i.test(args[0])
            ) {
              row.signingFailed = true;
              fail(Error(String(args[0])));
            }
            if (quiet || !row) return;
            row.logs.push(
              level +
                " " +
                args
                  .map((x) => (typeof x === "string" ? x : inspect(x)))
                  .join(" "),
            );
          },
          exception(c, e) {
            fail(e);
          },
          script(e, c, r) {
            if (r?.return?.visualizer && row)
              row.visualizer = r.return.visualizer;
            if ((e || r?.error) && row) row.scriptError = true;
            fail(e || r?.error);
          },
          item(e) {
            fail(e);
            row.completed = Date.now();
            emit(row);
            if (
              (row.networkError && stopNetwork) ||
              (row.scriptError && stopScripts)
            )
              run.abort();
          },
          done(e) {
            process.parentPort?.off("message", control);
            if (e) return reject(e);
            resolve({
              vault: vaultSecrets && {
                scripts: vault.scripts,
                values: vaultSecrets.values
                  .toJSON()
                  .map((v) => ({
                    ...v,
                    key: v.key.replace(/^vault:/, ""),
                    type: "secret",
                  }))
                  .concat(vault.values.filter((v) => v.disabled || !v.key)),
              },
              env: savedEnv(environment.values),
              globals: savedGlobals(globalVars.values),
              variable: savedCollection(run.state.collectionVariables.values),
              cookies: cookieJar.serializeSync(),
            });
          },
        });
      },
    );
  });
}
module.exports = { execute };
if (process.parentPort) {
  process.parentPort.once("message", async ({ data }) => {
    const send = (m) =>
      process.parentPort.postMessage(JSON.parse(JSON.stringify(m)));
    try {
      send({
        result: await execute(
          data,
          (row) => send({ row }),
          (token) => send({ token }),
        ),
      });
    } catch (e) {
      send({ error: e.message });
    }
  });
}
