import React, { useState, useRef, useEffect, useMemo } from "react";
import { diffWordsWithSpace } from "diff";
import { urlString } from "./model.mjs";
import { redact, privateName } from "./privacy.mjs";
import { AlertTriangle, ChevronDown, Search, Pin, Check } from "lucide-react";
import { production } from "./execution.mjs";
export function Production({ environment }) {
  return production(environment?.name) ? (
    <span
      className="prodFlag"
      title={"Production environment · " + environment.name}
    >
      <AlertTriangle />
      Production
    </span>
  ) : null;
}
export function TabFinder({ tabs, active, pinned, open, pending }) {
  const [visible, toggle] = useState(false),
    [q, set] = useState(""),
    [index, select] = useState(0);
  const anchor = useRef();
  useEffect(() => {
    if (!visible) return;
    const close = (e) => {
      if (!anchor.current?.contains(e.target)) toggle(false);
    };
    document.addEventListener("pointerdown", close, true);
    return () => document.removeEventListener("pointerdown", close, true);
  }, [visible]);
  const list = tabs.filter((x) =>
    [x.name, x.request.method, urlString(x.request.url)]
      .join(" ")
      .toLowerCase()
      .includes(q.toLowerCase()),
  );
  function choose(item) {
    if (item) {
      toggle(false);
      open(item);
    }
  }
  if (tabs.length < 2) return null;
  return (
    <div
      ref={anchor}
      className="tabFinder"
      onKeyDown={(e) => {
        if (!visible) return;
        e.stopPropagation();
        if (e.key === "Escape") {
          toggle(false);
          anchor.current.firstChild.focus();
        }
        if (e.key === "Enter" && e.target.tagName === "INPUT")
          choose(list[index]);
        if (["ArrowDown", "ArrowUp"].includes(e.key) && list.length) {
          e.preventDefault();
          const n =
            (index + (e.key === "ArrowDown" ? 1 : -1) + list.length) %
            list.length;
          select(n);
          anchor.current
            .querySelectorAll(".tabChoices button")
            [n]?.scrollIntoView({ block: "nearest" });
        }
      }}
    >
      <button
        aria-label="Find open tab"
        title="Find open tab"
        aria-expanded={visible}
        onClick={() => {
          toggle(!visible);
          set("");
          select(0);
        }}
      >
        {tabs.length}
        <ChevronDown />
      </button>
      {visible && (
        <div className="tabChoices popover">
          <label className="bar">
            <Search />
            <input
              autoFocus
              aria-label="Filter open tabs"
              placeholder="Find by name, method or URL"
              value={q}
              onChange={(e) => {
                set(e.target.value);
                select(0);
              }}
            />
          </label>
          {!list.length && <p>No open tabs match.</p>}
          {list.map((x, i) => (
            <button
              className={index === i ? "marked" : ""}
              key={x.id}
              onClick={() => choose(x)}
            >
              <small>{x.request.method}</small>
              <span>
                {x.name}
                <small>{redact(urlString(x.request.url))}</small>
              </span>
              {pending(x.id) && <i className="unsaved" />}
              {pinned?.includes(x.id) && <Pin />}
              {x.id === active && <Check />}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
export function ColumnGrip({ label, onResize }) {
  const drag = useRef();
  return (
    <i
      role="separator"
      aria-orientation="vertical"
      aria-label={"Resize " + label}
      tabIndex={0}
      title="Drag to resize · Double-click to reset"
      className="columnGrip"
      onPointerDown={(e) => {
        e.preventDefault();
        e.stopPropagation();
        e.currentTarget.setPointerCapture(e.pointerId);
        drag.current = e.clientX;
      }}
      onPointerMove={(e) => {
        if (drag.current == null) return;
        onResize(e.clientX - drag.current);
        drag.current = e.clientX;
      }}
      onLostPointerCapture={() => (drag.current = null)}
      onDoubleClick={() => onResize(null)}
      onKeyDown={(e) => {
        if (["ArrowLeft", "ArrowRight", "Home"].includes(e.key)) {
          e.preventDefault();
          e.stopPropagation();
          onResize(e.key === "Home" ? null : e.key === "ArrowRight" ? 12 : -12);
        }
      }}
    />
  );
}
export function useColumns(key, defaults) {
  const read = () => {
    try {
      const a = JSON.parse(localStorage.getItem("layout:" + key));
      if (
        a?.length === defaults.length &&
        a.every((n) => Number.isFinite(n) && n >= 50 && n <= 720)
      )
        return a;
    } catch {}
    return defaults;
  };
  const [sizes, set] = useState(read);
  const current = useRef(sizes);
  return [
    sizes,
    (i, label) => (
      <ColumnGrip
        label={label}
        onResize={(delta) => {
          const next = current.current.slice();
          next[i] =
            delta === null
              ? defaults[i]
              : Math.max(58, Math.min(650, next[i] + delta));
          current.current = next;
          set(next);
          localStorage.setItem("layout:" + key, JSON.stringify(next));
        }}
      />
    ),
  ];
}
function parts(req, url, reveal) {
  const safe = (v) => (reveal ? v : redact(v));
  const headers = (req?.header || [])
    .filter((h) => !h.disabled)
    .map(
      (h) =>
        h.key +
        ": " +
        (!reveal && privateName.test(h.key) ? "••••••" : safe(h.value)),
    )
    .join("\n");
  const body = req?.body;
  return [
    safe(url || urlString(req?.url)),
    headers,
    safe(body?.raw ?? JSON.stringify(body?.[body?.mode] || "", null, 2)),
  ];
}
export function SentDiff({ row, reveal }) {
  const changes = useMemo(() => {
    const a = parts(row.snapshot?.request, "", reveal),
      b = parts(row.sent, row.url, reveal);
    return a.map((v, i) => {
      const actual = b[i];
      if (v === actual) return null;
      if (v.length + actual.length > 64000) return false;
      return (
        diffWordsWithSpace(v, actual, { timeout: 60, maxEditLength: 2000 }) ||
        false
      );
    });
  }, [row, reveal]);
  if (!row.snapshot?.request || !row.sent)
    return (
      <p>
        Both the saved template and the sent request are needed for comparison.
      </p>
    );
  return (
    <div className="sentDiff">
      <small>
        <del>Template</del> <ins>Sent</ins> ·{" "}
        {reveal ? "Sensitive fields visible" : "Sensitive fields masked"}
      </small>
      {changes.every((d) => d === null) && (
        <p>No visible changes to URL, headers or body.</p>
      )}
      {changes.map(
        (d, i) =>
          d !== null && (
            <div key={i}>
              <b>{["URL", "Headers", "Body"][i]}</b>
              {d === false ? (
                <p>
                  Too large for inline comparison. Inspect the captured request
                  directly.
                </p>
              ) : (
                <pre>
                  {d.map((x, j) =>
                    React.createElement(
                      x.added ? "ins" : x.removed ? "del" : "span",
                      { key: j },
                      x.value,
                    ),
                  )}
                </pre>
              )}
            </div>
          ),
      )}
    </div>
  );
}
export function useBodySearch(rows, query, enabled, api) {
  const [result, set] = useState({ keys: new Set(), progress: "" });
  const term = query.trim().toLowerCase();
  useEffect(() => {
    if (!enabled || !term) {
      set({ keys: new Set(), progress: "" });
      return;
    }
    let stopped = false;
    const keys = new Set();
    set({ keys, progress: "Searching…" });
    const timer = setTimeout(async () => {
      try {
        for (let i = 0; i < rows.length && !stopped; i++) {
          const x = rows[i],
            record = await api.detail(x.key);
          const b = record?.sent?.body;
          if (
            b &&
            String(b.raw ?? JSON.stringify(b))
              .toLowerCase()
              .includes(term)
          )
            keys.add(x.key);
          if (!stopped && i % 25 === 0)
            set({ keys, progress: "Reading " + (i + 1) + " / " + rows.length });
        }
        if (!stopped) set({ keys, progress: "" });
      } catch {
        if (!stopped) set({ keys, progress: "Some records could not be read" });
      }
    }, 300);
    return () => {
      stopped = true;
      clearTimeout(timer);
    };
  }, [term, enabled, rows, rows.length, api]);
  return result;
}
