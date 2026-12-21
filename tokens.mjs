export function issued(t, old = {}, now = Date.now()) {
  const ttl = Number(t.expires_in) * 1000;
  return {
    accessToken: t.access_token,
    refreshToken: t.refresh_token || old.refreshToken || "",
    expiresAt: ttl ? now + ttl : "",
    renewAt: ttl ? now + ttl - Math.min(30000, ttl * 0.1) : "",
  };
}
export function updateToken(rows, patch) {
  for (const [key, value] of Object.entries(patch)) {
    const field = rows.find((x) => x.key === key);
    if (field) field.value = value;
    else rows.push({ key, value });
  }
}
export function nextGrant(opts, now = Date.now()) {
  if (
    opts.autoRefresh === "off" ||
    !opts.expiresAt ||
    Number(opts.renewAt || opts.expiresAt) > now
  )
    return;
  if (opts.refreshToken) return "refresh_token";
  if (opts.grant_type === "client_credentials") return "client_credentials";
  throw Error("OAuth token expired. Get a new token in Authorization.");
}

export const clearedToken = {
  relayRevocationPending: "",
  accessToken: "",
  refreshToken: "",
  expiresAt: "",
  renewAt: "",
  relayTokenId: "",
  relayEnvironment: "",
  relayBinding: "",
};
export function syncProfile(space, id, patch, cache, changed = () => {}) {
  if (!id) return;
  const profile = space.oauthTokens?.find((t) => t.id === id);
  if (!patch)
    space.oauthTokens = (space.oauthTokens || []).filter((t) => t.id !== id);
  else if (profile) {
    Object.assign(profile.patch, patch);
    profile.time = Date.now();
  }
  function apply(auth) {
    const rows = auth?.oauth2;
    if (
      !Array.isArray(rows) ||
      rows.find((v) => v.key === "relayTokenId")?.value !== id
    )
      return false;
    updateToken(rows, patch || clearedToken);
    return true;
  }
  function visit(item) {
    const node = item.request || item;
    const draft = space.pending?.["r:" + item.id]?.original;
    const active = apply(node.auth);
    const saved = apply(draft?.request?.auth);
    apply(cache?.get(node)?.get("oauth2"));
    if (item.request && (saved || active)) changed(item, draft || item);
    for (const child of item.item || []) visit(child);
  }
  for (const root of space.collections) visit(root);
  for (const entry of space.trash || []) visit(entry.x);
}
