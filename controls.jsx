import React, { useState, useMemo, useRef } from "react";
import CodeMirror from "@uiw/react-codemirror";
import { syntaxHighlighting, HighlightStyle } from "@codemirror/language";
import { tags } from "@lezer/highlight";
import { oneDark } from "@codemirror/theme-one-dark";
import { EditorView, Decoration, ViewPlugin } from "@codemirror/view";
import { jsonIssue } from "./json-diagnostic.mjs";
import { json } from "@codemirror/lang-json";
import { linter, lintGutter } from "@codemirror/lint";
import { javascript } from "@codemirror/lang-javascript";
import { html } from "@codemirror/lang-html";
import { xml } from "@codemirror/lang-xml";
import { autocompletion } from "@codemirror/autocomplete";
import { Eye, EyeOff, Clipboard, Check, Expand } from "lucide-react";
import { completionRange, complete } from "./editing.mjs";
function tone(options, key) {
  const x = options?.inspect?.(key, true);
  return (
    x?.state ||
    (x?.scope === "Dynamic"
      ? "dynamic"
      : x?.scope === "Vault"
        ? "resolved"
        : "missing")
  );
}
function variableMarks(options) {
  return ViewPlugin.fromClass(
    class {
      constructor(view) {
        this.refresh(view);
      }
      update(u) {
        if (u.docChanged || u.viewportChanged) this.refresh(u.view);
      }
      refresh(view) {
        const ranges = [];
        for (const { from, to } of view.visibleRanges) {
          const text = view.state.sliceDoc(from, to);
          for (const m of text.matchAll(/\{\{([^{}\n]+)\}\}/g)) {
            const info = options.inspect(m[1], true);
            ranges.push(
              Decoration.mark({
                class: "refToken " + tone(options, m[1]),
                attributes: { title: info.scope + " · " + m[1] },
              }).range(from + m.index, from + m.index + m[0].length),
            );
          }
        }
        this.decorations = Decoration.set(ranges, true);
      }
    },
    { decorations: (v) => v.decorations },
  );
}
const jsonColors = syntaxHighlighting(
  HighlightStyle.define([
    { tag: tags.propertyName, class: "jsonKey" },
    { tag: tags.string, class: "jsonString" },
    { tag: [tags.number, tags.bool, tags.null], class: "jsonLiteral" },
  ]),
);
const languages = { json, javascript, html, xml };
const methods = [
  ...["environment", "globals", "variables", "collectionVariables"]
    .flatMap((scope) =>
      ["clear", "replaceIn", "toObject"].map(
        (method) => "pm." + scope + "." + method,
      ),
    )
    .filter(
      (v) =>
        ![
          "pm.variables.replaceIn",
          "pm.environment.toObject",
          "pm.variables.toObject",
        ].includes(v),
    ),
  "pm.iterationData.has",
  "pm.request.headers.add",
  "pm.cookies.has",
  "pm.cookies.toObject",
  "pm.test.index",
  "pm.request.url.toString",
  "pm.environment.set",
  "pm.environment.get",
  "pm.environment.unset",
  "pm.environment.has",
  "pm.variables.replaceIn",
  "pm.globals.set",
  "pm.globals.unset",
  "pm.collectionVariables.unset",
  "pm.iterationData.toObject",
  "pm.execution.skipRequest",
  "pm.execution.runRequest",
  "pm.require",
  "pm.vault.get",
  "pm.vault.set",
  "pm.vault.unset",
  "pm.visualizer.set",
  "pm.visualizer.clear",
  "pm.collectionVariables.has",
  "pm.environment.toObject",
  "pm.variables.toObject",
  "pm.request.headers.remove",
  "pm.response.to.have.header",
  "pm.response.to.have.jsonSchema",
  "pm.cookies.jar",
  "pm.test.skip",
  "pm.variables.has",
  "pm.request.headers.upsert",
  "pm.response.headers.get",
  "pm.cookies.get",
  "pm.variables.get",
  "pm.variables.set",
  "pm.collectionVariables.get",
  "pm.collectionVariables.set",
  "pm.globals.get",
  "pm.iterationData.get",
  "pm.response.json",
  "pm.response.text",
  "pm.response.to.have.status",
  "pm.expect",
  "pm.test",
  "pm.sendRequest",
  "pm.execution.setNextRequest",
  "pm.request.headers.add",
  "console.log",
];
export function Code({
  value = "",
  change,
  language = "json",
  viewRef,
  height = "100%",
  variables = [],
  hint = "",
}) {
  const extensions = useMemo(() => {
    const plugins = [
      EditorView.lineWrapping,
      EditorView.theme({
        "&": { fontSize: "13px" },
        ".cm-content": { fontFamily: "Consolas,monospace" },
      }),
    ];
    if (languages[language]) plugins.push(languages[language]());
    if (language === "json") plugins.push(jsonColors);
    if (change) {
      if (variables.inspect) plugins.push(variableMarks(variables));
      if (language === "json")
        plugins.push(
          lintGutter(),
          linter(
            (view) => {
              if (!view.state.doc.length) return [];
              const issue = jsonIssue(view.state.doc.toString());
              if (!issue) return [];
              return [
                {
                  from: issue.index,
                  to: Math.min(issue.index + 1, view.state.doc.length),
                  severity: "error",
                  message: issue.message,
                },
              ];
            },
            { delay: 180 },
          ),
        );
      plugins.push(
        autocompletion({
          override: [
            (context) => {
              const v = context.matchBefore(/\{\{[^{}\n]*/);
              const lookup =
                language === "javascript" &&
                context.matchBefore(
                  /pm\.(?:environment|globals|collectionVariables|variables)\.get\(["'][^'"]*/,
                );
              const m = v || lookup || context.matchBefore(/[\w.]+/);
              if (!m) return null;
              const scope =
                lookup &&
                {
                  environment: "Environment",
                  globals: "Global",
                  collectionVariables: "Collection",
                }[lookup.text.split(".")[1]];
              const range =
                v &&
                completionRange(
                  context.state.sliceDoc(m.from, context.pos + 256),
                  context.pos - m.from,
                );
              return {
                from: lookup
                  ? lookup.from + lookup.text.search(/['"]/) + 1
                  : m.from,
                ...(range ? { to: m.from + range.end } : {}),
                options:
                  v || lookup
                    ? variables
                        .filter((x) =>
                          lookup
                            ? scope
                              ? x.scope === scope
                              : x.scope !== "Dynamic"
                            : true,
                        )
                        .map(({ key, scope }) => ({
                          label: lookup ? key : "{{" + key + "}}",
                          detail: scope,
                          type: "variable",
                        }))
                    : language === "javascript"
                      ? methods.map((k) => ({
                          label: k,
                          type: "function",
                          apply: k + "()",
                        }))
                      : [],
              };
            },
          ],
        }),
      );
    }
    return plugins;
  }, [language, !!change, JSON.stringify(variables), variables.version]);
  return (
    <CodeMirror
      onCreateEditor={(view) => {
        if (viewRef) viewRef.current = view;
      }}
      value={String(value).replace(/\r\n/g, "\n")}
      placeholder={hint}
      theme={
        document.documentElement.dataset.theme === "light" ? "light" : oneDark
      }
      height={height}
      readOnly={!change}
      extensions={extensions}
      basicSetup={{
        autocompletion: false,
        highlightActiveLine: !!change,
        highlightSelectionMatches: true,
      }}
      onChange={change}
    />
  );
}
export function Input({
  secret = false,
  label = "value",
  options,
  literals = [],
  multiline = false,
  expand,
  expandTitle,
  createVariable,
  value = "",
  change,
  ...props
}) {
  const [visible, reveal] = useState(false),
    [range, setRange] = useState(null),
    [idx, choose] = useState(0);
  const input = useRef(),
    box = useRef(),
    listId = React.useId();
  const text = String(value ?? "");
  const Field = multiline ? "textarea" : "input";
  const enlarge = () => {
    setRange(null);
    closePeek();
    expand(expandTitle || label, text, secret, change);
  };
  const [peek, showPeek] = useState(null),
    timer = useRef();
  const keys = options?.inspect
    ? [...new Set(Array.from(text.matchAll(/\{\{([^{}]+)\}\}/g), (m) => m[1]))]
    : [];
  const paint =
    keys.length > 0 &&
    !multiline &&
    (!secret || visible) &&
    (!props.type || props.type === "text");
  const layer = useRef(),
    hoverKey = useRef();
  const sync = () => {
    if (!layer.current || !input.current) return;
    const field = input.current,
      css = getComputedStyle(field);
    Object.assign(layer.current.style, {
      font: css.font,
      letterSpacing: css.letterSpacing,
      paddingLeft: css.paddingLeft,
      paddingRight: css.paddingRight,
      left: field.offsetLeft + field.clientLeft + "px",
      width: field.clientWidth + "px",
    });
    layer.current.scrollLeft = field.scrollLeft;
  };
  React.useLayoutEffect(() => {
    if (!paint) return;
    sync();
    const observer = new ResizeObserver(sync);
    observer.observe(input.current);
    return () => observer.disconnect();
  }, [paint, text]);

  function closePeek() {
    clearTimeout(timer.current);
    hoverKey.current = null;
    showPeek(null);
  }
  function preview(e, key) {
    if (!keys.length || (range && !key) || e.target.closest?.(".varPeek"))
      return;
    const marks = [...(layer.current?.querySelectorAll("mark") || [])];
    const hit = marks.find((m) => {
      const box = m.getBoundingClientRect();
      return e.clientX >= box.left && e.clientX <= box.right;
    });
    const target =
      key || hit?.dataset.variable || (keys.length === 1 ? keys[0] : null);
    if (!target) {
      if (!peek) closePeek();
      return;
    }
    if (e.type === "mousemove" && target === hoverKey.current) return;
    const keyboard = !!key;
    hoverKey.current = target;
    const anchor = hit?.getBoundingClientRect().left;
    clearTimeout(timer.current);
    timer.current = setTimeout(
      () => {
        if (!input.current) return;
        const r = input.current.getBoundingClientRect();
        showPeek({
          key: target,
          keyboard,
          left: Math.max(6, Math.min(innerWidth - 355, anchor ?? r.left)),
          ...(r.bottom + 250 > innerHeight
            ? { bottom: innerHeight - r.top }
            : { top: r.bottom }),
        });
      },
      keyboard ? 0 : 280,
    );
  }
  React.useEffect(() => () => clearTimeout(timer.current), []);
  React.useEffect(() => {
    if (!peek) return;
    const onScroll = (e) => {
      if (!e.target.closest?.(".varPeek")) closePeek();
    };
    const outside = (e) => {
      if (
        !e.target.closest?.(".varPeek") &&
        document.activeElement?.closest?.(".varPeek")
      )
        document.activeElement.blur();
      if (!e.target.closest?.(".varPeek") && e.target !== input.current)
        closePeek();
    };
    document.addEventListener("pointerdown", outside, true);
    window.addEventListener("resize", closePeek);
    window.addEventListener("scroll", onScroll, true);
    return () => {
      document.removeEventListener("pointerdown", outside, true);
      window.removeEventListener("resize", closePeek);
      window.removeEventListener("scroll", onScroll, true);
    };
  }, [peek]);
  function refresh(el, explicit = false) {
    const token =
      options &&
      completionRange(
        el.value,
        el.selectionStart,
        explicit && !literals.length,
      );
    setRange(
      token ||
        (literals.length && (explicit || el.value)
          ? { plain: true, query: el.value }
          : null),
    );
    choose(0);
  }
  const query = range?.query.toLowerCase();
  const suggestions = range
    ? (range.plain
        ? literals.map((key) => ({ key, scope: label }))
        : options || []
      )
        .filter((x) => x.key.toLowerCase().includes(query))
        .sort(
          (a, b) =>
            a.key.toLowerCase().indexOf(query) -
            b.key.toLowerCase().indexOf(query),
        )
    : [];
  if (
    createVariable &&
    range &&
    !range.plain &&
    range.query.trim() &&
    !range.query.startsWith("$") &&
    !suggestions.length
  ) {
    suggestions.push({
      key: range.query.trim(),
      scope: "Create variable…",
      create: true,
    });
  }
  const current = idx < suggestions.length ? idx : 0;
  async function accept({ key, create }) {
    if (create) {
      setRange(null);
      if (!(await createVariable(key, secret))) return;
    }
    const next = range.plain
      ? { text: key, pos: key.length }
      : complete(text, range, key);
    setRange(null);
    pendingCompletion.current = next;
    change(next.text);
  }
  // Apply the caret with this render, before a subsequent edit can start.
  const pendingCompletion = useRef(null);
  React.useLayoutEffect(() => {
    const next = pendingCompletion.current;
    pendingCompletion.current = null;
    if (!next || input.current?.value !== next.text) return;
    input.current.focus();
    input.current.setSelectionRange(next.pos, next.pos);
  });
  React.useLayoutEffect(() => {
    const list = box.current;
    if (!list) return;
    function position() {
      const r = input.current.getBoundingClientRect(),
        width = Math.min(
          innerWidth - 16,
          Math.max(245, Math.min(355, r.width)),
        );
      const below = innerHeight - r.bottom,
        up = below < 230 && r.top > below;
      Object.assign(list.style, {
        width: width + "px",
        left:
          Math.max(
            8,
            Math.min(
              innerWidth - width - 8,
              r.left +
                (label === "Request URL"
                  ? Math.max(
                      0,
                      Math.min(
                        r.width - 20,
                        (range?.start || 0) *
                          parseFloat(getComputedStyle(input.current).fontSize) *
                          0.55 -
                          input.current.scrollLeft,
                      ),
                    )
                  : 0),
            ),
          ) + "px",
        maxHeight: Math.min(201, (up ? r.top : below) - 14) + "px",
        top: up ? "auto" : r.bottom + 4 + "px",
        bottom: up ? innerHeight - r.top + 4 + "px" : "auto",
      });
    }
    position();
    window.addEventListener("scroll", position, true);
    window.addEventListener("resize", position);
    return () => {
      window.removeEventListener("scroll", position, true);
      window.removeEventListener("resize", position);
    };
  }, [range, suggestions.length]);
  React.useLayoutEffect(() => {
    box.current?.children[current]?.scrollIntoView({ block: "nearest" });
  }, [current, range]);
  return (
    <div
      className={"inputWrap" + (paint ? " painted" : "")}
      onContextMenu={(e) => {
        if (e.target.closest?.(".varPeek")) return;
        const mark = [...(layer.current?.querySelectorAll("mark") || [])].find(
          (el) => {
            const rect = el.getBoundingClientRect();
            return e.clientX >= rect.left && e.clientX <= rect.right;
          },
        );
        if (mark) {
          e.preventDefault();
          preview(e, mark.dataset.variable);
        }
      }}
      onMouseMove={preview}
      onMouseEnter={preview}
      onMouseLeave={() => {
        clearTimeout(timer.current);
        if (!document.activeElement?.closest?.(".varPeek"))
          timer.current = setTimeout(closePeek, 450);
      }}
      onKeyDown={(e) => {
        if (!e.target.closest?.(".varPeek")) closePeek();
      }}
    >
      {peek &&
        keys.length > 0 &&
        createPortal(
          <div
            className="varPeek"
            style={{ top: peek.top, bottom: peek.bottom, left: peek.left }}
            onMouseEnter={() => clearTimeout(timer.current)}
            onMouseMove={(e) => e.stopPropagation()}
            onMouseLeave={() => {
              if (!document.activeElement?.closest?.(".varPeek"))
                timer.current = setTimeout(closePeek, 350);
            }}
            onMouseDown={(e) => e.stopPropagation()}
            id={listId + "-info"}
            role="group"
            aria-label="Variable preview"
          >
            {keys
              .filter((k) => k === peek.key)
              .map((k) => options.inspect(k, secret))
              .map((x) => (
                <div key={x.key}>
                  <small>{x.scope}</small>
                  <strong>{x.key}</strong>
                  {x.changeValue ? (
                    <PeekValue x={x} close={closePeek} />
                  ) : (
                    <code>{x.preview}</code>
                  )}
                  {!!x.overridden?.length && (
                    <small className="precedence">
                      {x.scope} overrides {x.overridden.join(" · ")}
                    </small>
                  )}
                  {x.source && (
                    <button
                      className="peekSource"
                      onClick={() => {
                        closePeek();
                        x.source();
                      }}
                    >
                      Open {x.scope.toLowerCase()}
                    </button>
                  )}
                  {x.edit && !x.changeValue && (
                    <button
                      onClick={() => {
                        closePeek();
                        x.edit();
                      }}
                    >
                      {x.scope === "Unresolved" ? "Create" : "Edit"}
                    </button>
                  )}
                </div>
              ))}
          </div>,
          input.current?.closest("article") || document.body,
        )}
      {paint && (
        <div className="tokenLayer" aria-hidden="true" ref={layer}>
          {text.split(/(\{\{[^{}]+\}\})/g).map((part, i) =>
            i % 2 ? (
              <mark
                className={"refToken " + tone(options, part.slice(2, -2))}
                key={i}
                data-variable={part.slice(2, -2)}
              >
                {part}
              </mark>
            ) : (
              part
            ),
          )}
        </div>
      )}
      <Field
        onScroll={sync}
        style={
          multiline
            ? {
                WebkitTextSecurity: secret && !visible ? "disc" : "none",
                minHeight: 108,
                paddingRight: 34,
                fontFamily: "var(--mono)",
              }
            : undefined
        }
        onCopy={
          multiline && secret && !visible
            ? (e) => e.preventDefault()
            : undefined
        }
        onCut={
          multiline && secret && !visible
            ? (e) => e.preventDefault()
            : undefined
        }
        autoComplete="off"
        spellCheck={false}
        aria-label={label}
        {...props}
        type={
          multiline
            ? undefined
            : secret && !visible
              ? "password"
              : props.type || "text"
        }
        value={value ?? ""}
        ref={input}
        onChange={(e) => {
          refresh(e.target);
          change(e.target.value);
        }}
        aria-describedby={peek ? listId + "-info" : undefined}
        aria-keyshortcuts={keys.length ? "F2" : undefined}
        aria-autocomplete={options || literals.length ? "list" : undefined}
        aria-controls={suggestions.length ? listId : undefined}
        aria-activedescendant={
          suggestions.length ? listId + current : undefined
        }
        onClick={(e) => {
          closePeek();
          if (
            expand &&
            !multiline &&
            e.target.scrollWidth > e.target.clientWidth + 2 &&
            e.target.selectionStart === e.target.selectionEnd
          )
            return enlarge();
          refresh(e.target);
        }}
        onBlur={() => {
          setRange(null);
          if (peek?.keyboard)
            setTimeout(() => {
              if (!document.activeElement?.closest?.(".varPeek")) closePeek();
            }, 0);
        }}
        onKeyUp={(e) => {
          if (["ArrowLeft", "ArrowRight", "Home", "End"].includes(e.key))
            refresh(e.target);
        }}
        onKeyDown={(e) => {
          if (e.nativeEvent.isComposing) return;
          if (
            peek &&
            (e.key === "Escape" || (e.key === "Enter" && peek.keyboard)) &&
            !e.ctrlKey
          ) {
            e.preventDefault();
            e.stopPropagation();
            if (e.key === "Enter" && peek.keyboard)
              options.inspect(peek.key, secret).edit?.();
            closePeek();
            return;
          }
          if (e.key === "F2" && keys.length) {
            e.preventDefault();
            e.stopPropagation();
            const pos = e.target.selectionStart;
            const key =
              [...text.matchAll(/\{\{([^{}]+)\}\}/g)].find(
                (m) => pos >= m.index && pos <= m.index + m[0].length,
              )?.[1] || keys[0];
            setRange(null);
            preview(e, key);
            return;
          }
          if (e.ctrlKey && e.code === "Space") {
            e.preventDefault();
            refresh(e.target, true);
            return;
          }
          if (suggestions.length && !e.ctrlKey && !e.altKey && !e.shiftKey) {
            if (["ArrowDown", "ArrowUp"].includes(e.key)) {
              e.preventDefault();
              choose(
                (current +
                  (e.key === "ArrowDown" ? 1 : -1) +
                  suggestions.length) %
                  suggestions.length,
              );
              return;
            }
            if (e.key === "Escape") {
              setRange(null);
              e.stopPropagation();
              return;
            }
            if (["Tab", "Enter"].includes(e.key)) {
              e.preventDefault();
              e.stopPropagation();
              accept(suggestions[current]);
              return;
            }
          }
          props.onKeyDown?.(e);
        }}
      />
      {expand && !multiline && (text.length > 32 || text.includes("\n")) && (
        <button
          type="button"
          className="expandValue icon"
          title="Expand value"
          aria-label={"Expand " + (expandTitle || label)}
          onClick={enlarge}
        >
          <Expand />
        </button>
      )}
      {secret && (
        <button
          type="button"
          className="eye icon"
          title={(visible ? "Hide " : "Show ") + label}
          aria-label={(visible ? "Hide " : "Show ") + label}
          aria-pressed={visible}
          onClick={() => reveal(!visible)}
        >
          {visible ? <EyeOff /> : <Eye />}
        </button>
      )}
      {suggestions.length > 0 &&
        createPortal(
          <div
            className="suggest"
            role="listbox"
            ref={box}
            id={listId}
            aria-label="Suggestions"
          >
            {suggestions.map((x, i) => (
              <button
                type="button"
                role="option"
                aria-selected={current === i}
                id={listId + i}
                tabIndex={-1}
                key={x.key}
                className={current === i ? "on" : ""}
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => accept(x)}
              >
                <span>{x.create && secret ? "New secret" : x.key}</span>
                <small>{x.scope}</small>
              </button>
            ))}
          </div>,
          input.current?.closest("article") || document.body,
        )}
    </div>
  );
}
export function CopyText({ text, label = "Copy" }) {
  const [ok, set] = useState(false);
  return (
    <button
      className="icon"
      title={label}
      aria-label={label}
      onClick={async () => {
        await navigator.clipboard.writeText(text || "");
        set(true);
        setTimeout(() => set(false), 1200);
      }}
    >
      {ok ? <Check className="green" /> : <Clipboard />}
    </button>
  );
}
import { createPortal } from "react-dom";
import { ChevronDown, Search } from "lucide-react";
export function Drop({
  display,
  value,
  onChange,
  children,
  className = "",
  disabled = false,
  inspectOption,
  colors,
  "aria-label": label,
}) {
  const options = React.Children.toArray(children)
    .filter(React.isValidElement)
    .map((x) => ({
      value: String(x.props.value ?? x.props.children),
      name: x.props.children,
      disabled: x.props.disabled,
    }));
  const selected =
    options.find((x) => x.value === String(value ?? "")) || options[0];
  const ref = useRef(),
    box = useRef(),
    [rect, setRect] = useState(null),
    [query, filter] = useState(""),
    [idx, choose] = useState(0);
  const list = options.filter(
    (x) =>
      !x.disabled && String(x.name).toLowerCase().includes(query.toLowerCase()),
  );
  function close() {
    setRect(null);
    ref.current?.focus();
  }
  function accept(x) {
    if (!x) return;
    close();
    onChange({ target: { value: x.value } });
  }
  function show() {
    const pos = ref.current.getBoundingClientRect();
    const width = Math.min(
      360,
      Math.max(
        pos.width,
        175,
        ...options.map((x) => String(x.name).length * 7.4 + 60),
      ),
    );
    const bottom = innerHeight - pos.bottom,
      up = bottom < Math.min(310, options.length * 34 + 70) && pos.top > bottom;
    setRect({
      width,
      left: Math.min(innerWidth - width - 10, Math.max(8, pos.left)),
      ...(up ? { bottom: innerHeight - pos.top + 4 } : { top: pos.bottom + 4 }),
      maxHeight: Math.min(330, (up ? pos.top : bottom) - 12),
    });
    filter("");
    choose(Math.max(0, options.filter((x) => !x.disabled).indexOf(selected)));
  }
  React.useLayoutEffect(() => {
    if (!rect) return;
    const click = (e) => {
      if (!box.current?.contains(e.target) && !ref.current?.contains(e.target))
        setRect(null);
    };
    const resize = () => setRect(null);
    const scroll = (e) => {
      if (!box.current?.contains(e.target) && ref.current) {
        const pos = ref.current.getBoundingClientRect();
        const top =
          rect.top !== undefined ? pos.bottom + 4 : innerHeight - pos.top + 4;
        if (Math.abs(top - (rect.top ?? rect.bottom)) > 1) resize();
      }
    };
    document.addEventListener("pointerdown", click, true);
    window.addEventListener("resize", resize);
    window.addEventListener("scroll", scroll, true);
    (box.current.querySelector("input") || box.current).focus({
      preventScroll: true,
    });
    return () => {
      document.removeEventListener("pointerdown", click, true);
      window.removeEventListener("resize", resize);
      window.removeEventListener("scroll", scroll, true);
    };
  }, [rect]);
  React.useLayoutEffect(() => {
    box.current?.querySelector(".marked")?.scrollIntoView({ block: "nearest" });
  }, [idx, rect]);
  return (
    <>
      <button
        type="button"
        ref={ref}
        className={"drop " + className}
        aria-label={label}
        onContextMenu={
          inspectOption
            ? (e) => {
                e.preventDefault();
                close();
                inspectOption(selected.value);
              }
            : undefined
        }
        aria-haspopup="listbox"
        aria-expanded={!!rect}
        disabled={disabled}
        onClick={() => (rect ? close() : show())}
        onKeyDown={(e) => {
          if (["ArrowDown", "ArrowUp"].includes(e.key)) {
            e.preventDefault();
            show();
          }
        }}
      >
        {colors?.[selected?.value] && (
          <i
            className="envDot"
            style={{ background: colors[selected.value] }}
          />
        )}
        <span title={display ? label + " · " + selected?.name : undefined}>
          {display || selected?.name || "Select"}
        </span>
        <ChevronDown />
      </button>
      {rect &&
        createPortal(
          <div
            ref={box}
            tabIndex={-1}
            role="listbox"
            className="popover"
            style={rect}
            onKeyDown={(e) => {
              e.stopPropagation();
              if (e.key === "Escape" || e.key === "Tab") {
                if (e.key === "Escape") e.preventDefault();
                close();
                return;
              }
              if (e.key === "Enter") {
                e.preventDefault();
                accept(list[idx]);
              }
              if (["ArrowDown", "ArrowUp"].includes(e.key) && list.length) {
                e.preventDefault();
                choose(
                  (idx + (e.key === "ArrowDown" ? 1 : -1) + list.length) %
                    list.length,
                );
              }
            }}
          >
            {options.length >= 7 && (
              <div className="find">
                <Search />
                <input
                  placeholder="Find…"
                  value={query}
                  onChange={(e) => {
                    filter(e.target.value);
                    choose(0);
                  }}
                />
              </div>
            )}
            {list.map((x, i) => (
              <button
                tabIndex={-1}
                role="option"
                aria-selected={selected?.value === x.value}
                key={x.value}
                className={
                  (i === idx ? "marked " : "") + x.value.replace(/[^A-Z]/g, "")
                }
                onContextMenu={
                  inspectOption
                    ? (e) => {
                        e.preventDefault();
                        close();
                        inspectOption(x.value);
                      }
                    : undefined
                }
                onClick={() => accept(x)}
              >
                {colors?.[x.value] && (
                  <i
                    className="envDot"
                    style={{ background: colors[x.value] }}
                  />
                )}
                <span>{x.name}</span>
                {selected?.value === x.value && <Check />}
              </button>
            ))}
            {!list.length && <p>No matches</p>}
          </div>,
          ref.current?.closest("article,.confirmBox") || document.body,
        )}
    </>
  );
}

function PeekValue({ x, close }) {
  const [reveal, toggle] = useState(false);
  const [draft, set] = useState(x.rawValue);
  const cancel = useRef(false);
  function commit() {
    if (!cancel.current && draft !== x.rawValue) x.changeValue(draft);
  }
  return (
    <>
      <input
        className="peekValue"
        type={x.masked && !reveal ? "password" : "text"}
        aria-label={"Value of " + x.key}
        autoComplete="off"
        value={draft}
        placeholder="Empty value"
        onChange={(e) => set(e.target.value)}
        onBlur={commit}
        onFocus={() => (cancel.current = false)}
        onKeyDown={(e) => {
          e.stopPropagation();
          if (e.nativeEvent.isComposing) return;
          if (["Escape", "Enter"].includes(e.key)) {
            e.preventDefault();
            if (e.key === "Enter") commit();
            cancel.current = true;
            close();
          }
        }}
      />
      {x.rawValue.includes("{{") && <code>{x.preview}</code>}
      <div className="bar peekTools">
        <small>Enter saves · Esc cancels</small>
        <i className="grow" />
        {x.masked && (
          <button
            className="icon"
            aria-label={reveal ? "Hide variable" : "Reveal variable"}
            onClick={() => toggle(!reveal)}
          >
            {reveal ? <EyeOff /> : <Eye />}
          </button>
        )}
        {(!x.masked || reveal) && (
          <CopyText text={draft} label="Copy variable" />
        )}
        <button
          className="icon"
          aria-label="Expand variable"
          onClick={() => {
            close();
            x.expandValue(x.key, draft, x.masked, x.changeValue);
          }}
        >
          <Expand />
        </button>
      </div>
    </>
  );
}
