import { staticTemplate } from "./template.mjs";
import React, { useState } from "react";
import { CopyText } from "./controls.jsx";
const stamp = (t) => (t ? new Date(t).toISOString() : "Unavailable");
export function details(r, show) {
  const mask = (key, value) =>
    !show &&
    /authorization|token|key|cookie|secret|password|signature/i.test(key)
      ? "••••••"
      : value;
  return {
    started: stamp(r.time),
    received: stamp(r.received),
    completed: stamp(r.completed),
    local: new Date(r.time).toLocaleString(),
    method: r.method,
    protocol: r.hops?.at(-1)?.response?.httpVersion,
    contentType: r.headers?.find((h) => h.key.toLowerCase() === "content-type")
      ?.value,
    transferredBytes: r.hops?.at(-1)?.response?.downloadedBytes,
    status: r.code,
    statusText: r.status,
    bodyBytes: r.bytes,
    elapsedMs: r.ms,
    environment: r.environment,
    iteration: r.iteration,
    hops: r.hops?.map((h) => ({
      ...h,
      request: h.request && {
        ...h.request,
        url: show ? h.request.url : h.request.url?.replace(/\?.*/, "?…"),
        headers: h.request.headers?.map(({ key, value }) => ({
          key,
          value: mask(key, value),
        })),
      },
      response: h.response && {
        ...h.response,
        headers: h.response.headers?.map(({ key, value }) => ({
          key,
          value: mask(key, value),
        })),
      },
    })),
  };
}
export function Timing({ row }) {
  const hops = row.hops?.length
    ? row.hops
    : [{ timings: { offset: row.timings || { end: row.ms } } }];
  return (
    <div className="networkInfo">
      <p>
        {new Date(row.time).toLocaleString()} · {stamp(row.time)} ·{" "}
        {row.bytes ?? "–"} B decoded
      </p>
      {hops.map(({ request, response, timings, connection, reused }, i) => {
        const t = timings?.offset || {},
          phases = [
            ["Preparation", 0, t.request],
            ["Socket", t.request, t.socket],
            ["DNS", t.socket, t.lookup],
            ["TCP", t.lookup ?? t.socket, t.connect],
            ["TLS", t.connect, t.secureConnect],
            [
              "Wait for first byte",
              t.secureConnect ?? t.connect ?? t.socket ?? t.request,
              t.response,
            ],
            ["Download", t.response, t.end],
            ["Total", 0, t.end],
          ];
        return (
          <section key={i}>
            <strong>
              {i + 1} · {request?.method} {response?.status}{" "}
              {response?.httpVersion && "HTTP/" + response.httpVersion} ·{" "}
              {response?.downloadedBytes ?? "–"} B transferred
            </strong>
            <p>
              {stamp(timings?.requestStart)}{" "}
              {connection?.addresses?.remote?.address}{" "}
              {connection?.tls?.protocol} {connection?.tls?.cipher?.name}{" "}
              {reused ? " · Reused socket" : ""}
            </p>
            {phases
              .filter(
                ([, a, b]) =>
                  Number.isFinite(a) && Number.isFinite(b) && b >= a,
              )
              .map(([k, a, b]) => (
                <div className="bar timing" key={k}>
                  <span>{k}</span>
                  <progress max={Math.max(t.end || 0, b, 1)} value={b - a} />
                  {(b - a).toFixed(2)} ms
                </div>
              ))}
          </section>
        );
      })}
    </div>
  );
}
export function parseDocument(text) {
  return JSON.parse(text, (key, v, ctx) =>
    typeof v === "number" && ctx?.source && JSON.rawJSON
      ? JSON.rawJSON(ctx.source)
      : v,
  );
}
export function JsonNode({ value, path = "$", label = "$", select, assign }) {
  const [open, toggle] = useState(path === "$"),
    [count, more] = useState(80);
  const branch =
      value !== null && typeof value === "object" && !JSON.isRawJSON?.(value),
    keys = branch ? Object.keys(value) : [];
  return (
    <div className="jsonNode">
      <div className="bar">
        <button onClick={() => (branch ? toggle(!open) : select(path))}>
          {branch ? (open ? "▾ " : "▸ ") : ""}
          {label}
        </button>
        <code>
          {branch
            ? (Array.isArray(value) ? "Array" : "Object") +
              " (" +
              keys.length +
              ")"
            : JSON.stringify(value)}
        </code>
        <CopyText text={path} label="Copy property path" />
        <CopyText
          text={typeof value === "string" ? value : JSON.stringify(value)}
          label="Copy property value"
        />
        <button onClick={() => select(path)}>Filter</button>
        {assign && label !== "$" && (
          <button onClick={() => assign(label, value)}>Set variable</button>
        )}
      </div>
      {open &&
        keys
          .slice(0, count)
          .map((k) => (
            <JsonNode
              key={k}
              assign={assign}
              value={value[k]}
              path={
                path +
                (Array.isArray(value)
                  ? "[" + k + "]"
                  : /^[a-zA-Z_$][\w$]*$/.test(k)
                    ? "." + k
                    : "[" + JSON.stringify(k) + "]")
              }
              label={k}
              select={select}
            />
          ))}
      {open && keys.length > count && (
        <button onClick={() => more(count + 100)}>Show more</button>
      )}
    </div>
  );
}
export function HeaderList({ row, show, saveValue }) {
  const [query, filter] = useState("");
  const hops = details(row, show).hops || [],
    [index, select] = useState(hops.length - 1);
  const hop = hops[index];
  function section(label, headers) {
    if (!headers) return null;
    const visible = headers.filter((x) =>
      (x.key + " " + x.value).toLowerCase().includes(query.toLowerCase()),
    );
    return (
      <section>
        <div className="bar">
          <strong>
            {label} · {visible.length}/{headers.length}
          </strong>
          <CopyText
            text={visible.map((h) => h.key + ": " + h.value).join("\n")}
            label={"Copy " + label}
          />
        </div>
        <table>
          <tbody>
            {visible.map((h, i) => (
              <tr
                key={i}
                className={
                  label === "Response headers" &&
                  /^(?:location|content-location|id|.*[-_]id)$/i.test(h.key)
                    ? "identifierHeader"
                    : ""
                }
              >
                <th>{h.key}</th>
                <td>
                  <code>{h.value}</code>
                </td>
                <td>
                  {label === "Response headers" &&
                    saveValue &&
                    h.value !== "••••••" && (
                      <button
                        className="storeHeader"
                        title="Save as variable"
                        aria-label={"Save " + h.key + " as variable"}
                        onClick={() => saveValue(h.key, String(h.value))}
                      >
                        Set variable
                      </button>
                    )}
                  <CopyText label={"Copy " + h.key} text={String(h.value)} />
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>
    );
  }
  return (
    <div className="networkInfo headerInfo">
      <div className="bar">
        <input
          aria-label="Filter headers"
          placeholder="Find header or value"
          value={query}
          onChange={(e) => filter(e.target.value)}
        />
        {hops.length > 1 &&
          hops.map((h, i) => (
            <button
              key={i}
              className={index === i ? "active" : ""}
              onClick={() => select(i)}
            >
              Hop {i + 1} · {h.response?.status}
            </button>
          ))}
      </div>
      {section(
        "Response headers",
        hop?.response?.headers ||
          row.headers?.map((h) => ({
            ...h,
            value:
              !show && /token|key|cookie|secret|authorization/i.test(h.key)
                ? "••••••"
                : h.value,
          })),
      )}
      {section("Sent headers", hop?.request?.headers)}
    </div>
  );
}
export function Visualizer({ item }) {
  const rendered = React.useMemo(() => {
    try {
      // Accept only common data bindings. Render inert HTML elements without any template attributes.
      let remaining = 4000;
      const tpl = document.createElement("template");
      tpl.innerHTML = staticTemplate(item.template, item.data);
      const safe = new Set(
        "h1 h2 h3 h4 h5 p br span b strong em i table thead th tbody td tr pre code div ul ol li".split(
          " ",
        ),
      );
      function render(node, i) {
        if (--remaining < 0) throw Error();
        if (node.nodeType === 3) return node.textContent;
        if (!safe.has(node.localName)) return null;
        return React.createElement(
          node.localName,
          { key: i },
          node.localName === "br"
            ? undefined
            : Array.from(node.childNodes, render),
        );
      }
      return Array.from(tpl.content.childNodes, render);
    } catch {
      return <p>Template unavailable. See the visualizer data below.</p>;
    }
  }, [item]);
  return (
    <div className="networkInfo">
      <small>Static preview · scripts and external resources disabled</small>
      {rendered}
      <details>
        <summary>Visualizer data</summary>
        <pre>{JSON.stringify(item.data, null, 2)}</pre>
      </details>
    </div>
  );
}
