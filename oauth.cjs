const crypto = require("node:crypto");
const http = require("node:http");
const random = () => crypto.randomBytes(32).toString("base64url");
function endpoint(s) {
  if (!s || /{{|}}/.test(s))
    throw Error("Missing or unresolved OAuth endpoint");
  const url = new URL(s);
  if (url.username || url.password || url.hash)
    throw Error("Invalid OAuth endpoint");
  if (
    url.protocol !== "https:" &&
    !(
      url.protocol === "http:" &&
      ["127.0.0.1", "localhost"].includes(url.hostname)
    )
  )
    throw Error("OAuth requires HTTPS or localhost");
  return url;
}
function authenticate(opts, params) {
  const { clientId, clientSecret, client_authentication } = opts;
  const headers = {};
  if (clientSecret && client_authentication !== "body") {
    headers.Authorization =
      "Basic " +
      Buffer.from(
        [clientId, clientSecret]
          .map((v) => new URLSearchParams({ v }).toString().slice(2))
          .join(":"),
      ).toString("base64");
    params.delete("client_id");
  } else if (clientSecret) params.set("client_secret", clientSecret);
  return headers;
}
async function exchange(url, options, { settings = {}, files = {} } = {}) {
  const { Agent, ProxyAgent, fetch } = require("undici");
  const { proxy, certificates = [], oauthCA } = settings;
  const tls = { rejectUnauthorized: true };
  function read(key) {
    if (!Object.hasOwn(files, key))
      throw Error("Reselect OAuth certificate files in Preferences");
    return require("node:fs").readFileSync(files[key]);
  }
  if (url.protocol === "https:") {
    if (oauthCA)
      tls.ca = [...require("node:tls").rootCertificates, read(oauthCA)];
    const entry = certificates.find(
      (c) =>
        c.enabled !== false &&
        [
          url.host,
          url.hostname,
          url.hostname + ":" + (url.port || 443),
        ].includes(c.host?.toLowerCase()),
    );
    if (entry) {
      if (entry.pfx) tls.pfx = read(entry.pfx);
      else {
        tls.cert = read(entry.cert);
        tls.key = read(entry.key);
      }
      if (entry.passphrase) tls.passphrase = entry.passphrase;
    }
  }
  let dispatcher;
  if (proxy?.enabled && settings.oauthProxy) {
    if (proxy.protocol && proxy.protocol !== "http")
      throw Error("OAuth proxy requires HTTP CONNECT");
    const port = Number(proxy.port);
    if (
      !/^[a-z0-9.-]+$/i.test(proxy.host || "") ||
      !Number.isInteger(port) ||
      port < 1 ||
      port > 65535
    )
      throw Error("Invalid OAuth proxy settings");
    if (url.protocol !== "https:")
      throw Error("OAuth proxy requires an HTTPS destination");
    dispatcher = new ProxyAgent({
      uri: "http://" + proxy.host + ":" + port,
      requestTls: tls,
      token: proxy.username
        ? "Basic " +
          Buffer.from(proxy.username + ":" + (proxy.password || "")).toString(
            "base64",
          )
        : undefined,
    });
  } else dispatcher = new Agent({ connect: tls });
  try {
    const response = await fetch(url, { ...options, dispatcher });
    const raw = await response.text();
    return { response, raw };
  } finally {
    await dispatcher.destroy();
  }
}
function extras(opts, stage, url, body, headers) {
  for (const row of opts.extraParams || []) {
    if (row.stage !== stage || row.disabled) continue;
    const key = row.key?.trim(),
      value = String(row.value ?? "");
    if (!key || /[\r\n]/.test(key + value) || /{{/.test(key + value))
      throw Error("Invalid or unresolved custom OAuth parameter");
    if (
      /^(authorization|host|cookie|content-length|content-type|transfer-encoding|proxy-authorization|client_secret|code|code_verifier|code_challenge|code_challenge_method|grant_type|client_id|refresh_token|redirect_uri|response_type|state)$/i.test(
        key,
      )
    )
      throw Error("Reserved OAuth parameter: " + key);
    if (row.in === "query") url.searchParams.append(key, value);
    else if (row.in === "body" && body) body.append(key, value);
    else if (row.in === "header" && headers && /^[a-z0-9-]+$/i.test(key))
      headers[key] = value;
    else throw Error("Invalid custom OAuth parameter location");
  }
}
module.exports = async function token(
  opts,
  openUrl = (url) => require("electron").shell.openExternal(url),
  signal,
  network,
) {
  const {
    accessTokenUrl,
    clientId,
    clientSecret,
    scope,
    grant_type,
    refreshToken,
    authUrl,
    client_authentication,
  } = opts;
  if (
    !["authorization_code", "client_credentials", "refresh_token"].includes(
      grant_type,
    )
  )
    throw Error("Unsupported OAuth grant");
  if (!clientId?.trim()) throw Error("Enter an OAuth client ID");
  if (grant_type === "refresh_token" && !refreshToken)
    throw Error("Missing refresh token");
  const target = endpoint(
    (grant_type === "refresh_token" && opts.refreshUrl) || accessTokenUrl,
  );
  if (target.username || target.password || target.hash)
    throw Error("Invalid token URL");
  const params = new URLSearchParams({ grant_type, client_id: clientId });
  for (const key of ["audience", "resource"])
    if (opts[key]) params.set(key, opts[key]);
  if (scope) params.set("scope", scope);
  if (grant_type === "refresh_token") params.set("refresh_token", refreshToken);
  if (grant_type === "authorization_code") {
    const url = endpoint(authUrl);
    extras(opts, "authorize", url);
    const state = random(),
      verifier = random(),
      redirect_uri = opts.redirect_uri || "http://127.0.0.1:49173/callback";
    const callback = new URL(redirect_uri);
    if (
      callback.origin !== "http://127.0.0.1:" + callback.port ||
      !callback.port ||
      callback.search ||
      callback.hash ||
      callback.username ||
      callback.password
    )
      throw Error("Use http://127.0.0.1:port/path for the callback");
    for (const key of ["audience", "resource"])
      if (opts[key]) url.searchParams.set(key, opts[key]);
    for (const [k, v] of Object.entries({
      state,
      redirect_uri,
      response_type: "code",
      client_id: clientId,
      scope: scope || "",
      code_challenge_method: "S256",
      code_challenge: crypto
        .createHash("sha256")
        .update(verifier)
        .digest("base64url"),
    }))
      url.searchParams.set(k, v);
    const code = await new Promise((resolve, reject) => {
      const server = http.createServer((req, res) => {
        let u;
        try {
          u = new URL(req.url, redirect_uri);
        } catch {
          res.writeHead(400);
          res.end();
          return;
        }
        if (
          req.method !== "GET" ||
          u.origin !== callback.origin ||
          req.headers.host !== callback.host ||
          u.pathname !== callback.pathname ||
          u.searchParams.get("state") !== state
        ) {
          res.writeHead(400);
          res.end();
          return;
        }
        const c = u.searchParams.get("code");
        res.end(c ? "Return to Requests." : "Authorization denied.");
        close();
        if (c) resolve(c);
        else reject(Error("Authorization denied"));
      });
      const timer = setTimeout(() => {
        close();
        reject(Error("OAuth timed out"));
      }, 180000);
      function cancel() {
        close();
        reject(Error("Authorization cancelled"));
      }
      function close() {
        signal?.removeEventListener("abort", cancel);
        clearTimeout(timer);
        server.close();
      }
      if (signal?.aborted) return cancel();
      signal?.addEventListener("abort", cancel, { once: true });
      server.on("error", (e) => {
        clearTimeout(timer);
        reject(e);
      });
      server.listen(Number(callback.port), "127.0.0.1", () =>
        Promise.resolve()
          .then(() => openUrl(url.href))
          .catch((e) => {
            close();
            reject(e);
          }),
      );
    });
    params.set("code", code);
    params.set("code_verifier", verifier);
    params.set("redirect_uri", redirect_uri);
  }
  const headers = authenticate(opts, params);
  extras(
    opts,
    grant_type === "refresh_token" ? "refresh" : "token",
    target,
    params,
    headers,
  );
  const { response, raw } = await exchange(
    target,
    {
      method: "POST",
      headers,
      body: params,
      redirect: "error",
      signal: signal
        ? AbortSignal.any([signal, AbortSignal.timeout(30000)])
        : AbortSignal.timeout(30000),
    },
    network,
  );
  let result;
  try {
    result = JSON.parse(raw);
  } catch {
    if (response.headers.get("content-type")?.includes("urlencoded"))
      result = Object.fromEntries(new URLSearchParams(raw));
    else
      throw Error(
        "Token endpoint returned HTTP " +
          response.status +
          " without a token response",
      );
  }
  if (
    !response.ok ||
    typeof result?.access_token !== "string" ||
    !result.access_token.trim()
  )
    throw Error(
      "OAuth HTTP " +
        response.status +
        " · " +
        (result?.error || "Missing access token"),
    );
  if (
    result.expires_in != null &&
    (!Number.isFinite(+result.expires_in) || +result.expires_in <= 0)
  )
    throw Error("Invalid token lifetime");
  return result;
};

module.exports.revoke = async function revoke(opts, hint, network) {
  const key =
    hint === "refresh_token"
      ? "refreshToken"
      : hint === "access_token"
        ? "accessToken"
        : null;
  if (!key || !opts[key]?.trim() || !opts.clientId?.trim())
    throw Error("Missing token or OAuth client ID");
  const url = endpoint(opts.revocationUrl);
  const body = new URLSearchParams({
    client_id: opts.clientId,
    token: opts[key],
    token_type_hint: hint,
  });
  const headers = authenticate(opts, body);
  const { response: res, raw: result } = await exchange(
    url,
    {
      method: "POST",
      body,
      headers,
      redirect: "error",
      signal: AbortSignal.timeout(30000),
    },
    network,
  );
  if (
    res.status !== 200 ||
    /text\/html/i.test(res.headers.get("content-type") || "") ||
    /^\s*</.test(result)
  )
    throw Error("Revocation not confirmed · HTTP " + res.status);
  if (result.trim()) {
    let payload;
    try {
      payload = JSON.parse(result);
    } catch {
      throw Error("Unexpected revocation response");
    }
    if (!payload || payload.error || payload.success === false)
      throw Error("Provider rejected revocation");
  }
};
module.exports.logout = async function logout(
  opts,
  openUrl = (url) => require("electron").shell.openExternal(url),
) {
  const url = endpoint(opts.logoutUrl);
  if (url.search)
    throw Error("Use a provider logout URL without query parameters");
  if (!opts.clientId?.trim()) throw Error("Enter an OAuth client ID");
  url.searchParams.set("client_id", opts.clientId);
  await openUrl(url.href);
};

module.exports.discover = async function discover(issuer, network) {
  const url = endpoint(issuer);
  if (url.search) throw Error("Issuer must not include query parameters");
  const base = issuer.replace(/\/$/, "");
  const { response, raw } = await exchange(
    new URL(base + "/.well-known/openid-configuration"),
    { method: "GET", redirect: "error", signal: AbortSignal.timeout(15000) },
    network,
  );
  if (!response.ok) throw Error("Discovery HTTP " + response.status);
  const doc = JSON.parse(raw);
  if (doc.issuer !== issuer)
    throw Error("Issuer mismatch in discovery document");
  const out = { accessTokenUrl: endpoint(doc.token_endpoint).href };
  for (const [key, field] of Object.entries({
    authUrl: "authorization_endpoint",
    logoutUrl: "end_session_endpoint",
    revocationUrl: "revocation_endpoint",
  }))
    out[key] = doc[field] ? endpoint(doc[field]).href : "";
  return out;
};
