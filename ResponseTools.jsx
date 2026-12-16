import React from "react";
import * as Tooltip from "@radix-ui/react-tooltip";
import { Clock3, Database } from "lucide-react";
const meanings = {
  200: "Request succeeded",
  201: "A resource was created",
  202: "Accepted for processing",
  204: "Succeeded without a response body",
  301: "Resource moved permanently",
  302: "Temporary redirect",
  304: "Cached version is still valid",
  400: "Invalid request",
  401: "Authentication required or invalid",
  403: "Access denied",
  404: "Resource not found",
  405: "Method not allowed",
  408: "Request timed out",
  409: "Conflict with the current resource",
  413: "Request too large",
  415: "Unsupported content type",
  422: "Invalid request data",
  429: "Rate limit exceeded",
  500: "Server encountered an error",
  502: "Invalid upstream response",
  503: "Service unavailable",
  504: "Gateway timed out",
};
function Metric({ children, info, open, className = "" }) {
  return (
    <Tooltip.Root delayDuration={180}>
      <Tooltip.Trigger asChild>
        <button onClick={open} className={"metric " + className}>
          {children}
        </button>
      </Tooltip.Trigger>
      <Tooltip.Portal>
        <Tooltip.Content
          className="tip metricInfo"
          collisionPadding={8}
          sideOffset={6}
        >
          {info}
          <Tooltip.Arrow />
        </Tooltip.Content>
      </Tooltip.Portal>
    </Tooltip.Root>
  );
}
export function StatusMetric({ row, open }) {
  const text =
    meanings[row.code] ||
    [
      "No HTTP status",
      "Information",
      "Success",
      "Redirect",
      "Client error",
      "Server error",
    ][Math.floor((row.code || 0) / 100)] ||
    "HTTP response";
  return (
    <Metric
      open={open}
      info={text}
      className={
        row.code >= 400 || !row.code
          ? "red"
          : row.code >= 300
            ? "yellow"
            : "green"
      }
    >
      {row.code || "Error"} {row.status}
    </Metric>
  );
}
export function NetworkMetrics({ row, open, size }) {
  const hop = row.hops?.at(-1),
    t = hop?.timings?.offset || row.timings || {};
  const info = [
    ["Socket", t.request, t.socket],
    ["DNS", t.socket, t.lookup],
    ["TCP", t.lookup ?? t.socket, t.connect],
    ["TLS", t.connect, t.secureConnect],
    ["Wait", t.secureConnect ?? t.connect ?? t.socket ?? t.request, t.response],
    ["Download", t.response, t.end],
  ]
    .filter(([, a, b]) => Number.isFinite(a) && Number.isFinite(b) && b >= a)
    .map(([k, a, b]) => k + "   " + (b - a).toFixed(1) + " ms");
  const transfer = hop?.response?.downloadedBytes;
  const bytes = [
    "Decoded body   " + (row.bytes ?? "–") + " B",
    Number.isFinite(transfer) && "Transferred   " + transfer + " B",
    row.headers?.length + " response headers",
  ].filter(Boolean);
  return (
    <>
      <Metric
        open={() => open("Timing")}
        info={[
          row.hops?.length > 1 ? "Last hop" : "Timing",
          ...info,
          "Total   " + (row.ms ?? "–") + " ms",
        ].join("\n")}
      >
        <Clock3 />
        {row.ms ?? "–"} ms
      </Metric>
      <Metric open={() => open("Details")} info={bytes.join("\n")}>
        <Database />
        {size(row.bytes)}
      </Metric>
    </>
  );
}
export function TestResults({ tests }) {
  const [filter, set] = React.useState("All");
  const state = (x) => (x.skip ? "Skipped" : x.pass ? "Passed" : "Failed");
  const rows = tests.filter((x) => filter === "All" || state(x) === filter);
  return (
    <div className="testResults">
      <div className="bar">
        {["All", "Passed", "Failed", "Skipped"].map((k) => (
          <button key={k} aria-pressed={k === filter} onClick={() => set(k)}>
            {k} ·{" "}
            {k === "All"
              ? tests.length
              : tests.filter((x) => state(x) === k).length}
          </button>
        ))}
      </div>
      {rows.length ? (
        rows.map((x, i) => (
          <div className="assertion" key={i}>
            <b className={x.skip ? "muted" : x.pass ? "green" : "red"}>
              {x.skip ? "SKIP" : x.pass ? "PASS" : "FAIL"}
            </b>
            <span>
              {x.name}
              {x.error && <pre>{x.error}</pre>}
            </span>
          </div>
        ))
      ) : (
        <p>
          {tests.length
            ? "No matching tests"
            : "No tests ran for this response."}
        </p>
      )}
    </div>
  );
}
