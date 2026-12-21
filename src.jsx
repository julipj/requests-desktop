import { asCollection, parseImportText } from "./openapi.mjs";
import {
  TabFinder,
  SentDiff,
  Production,
  useColumns,
  useBodySearch,
  ColumnGrip,
} from "./workbench.jsx";
import { sentCurl, production, scriptOutputs } from "./execution.mjs";
import { environmentLabel } from "./EnvironmentDirectory.jsx";
import { requestPreview, capturedVariables } from "./execution.mjs";
import { privateName } from "./privacy.mjs";
import {
  legacy,
  zipDocuments,
  secret as secretKey,
  mergeRows,
  seal,
  unseal,
} from "./transfer.mjs";
import { Preview } from "./preview.jsx";
import {
  rangeRows,
  htmlReport,
  canonical,
  trimHistory,
  hex,
  markup,
  stripped,
} from "./features.mjs";
import { parseRows, runProblem, convertRows, stats } from "./runner-data.mjs";
import {
  details,
  Timing,
  JsonNode,
  parseDocument,
  HeaderList,
  Visualizer,
} from "./inspect.jsx";
import { issued, updateToken, clearedToken, syncProfile } from "./tokens.mjs";
import dynamic from "./dynamic.json";
import { optionsFor, snapshot, savedTree } from "./editing.mjs";
import * as Dialog from "@radix-ui/react-dialog";
import * as Tooltip from "@radix-ui/react-tooltip";
import * as Switch from "@radix-ui/react-switch";
import { pretty, readUtf8, validate } from "./validation.mjs";
import { Eye, EyeOff } from "lucide-react";
import { Drop, Input, Code, CopyText } from "./controls.jsx";
import { diffLines } from "diff";
import { redact, scrubber, scriptSummary } from "./privacy.mjs";
import { jsonIssue } from "./json-diagnostic.mjs";
import { JSONPath } from "jsonpath-plus";
import {
  ShieldCheck,
  Unlock,
  Star,
  Pause,
  PanelTop,
  Columns2,
  RefreshCw,
  Filter,
  Terminal,
  ArrowDownToLine,
  ExternalLink,
  ArrowLeft,
  Save,
  MoreHorizontal,
  PlusCircle,
  GripVertical,
  CodeXml,
  Command,
  FolderPlus,
  FileCode2,
  Database,
  ChevronUp,
  CheckCircle2,
  CircleAlert,
  Clock,
  Pin,
  Expand,
  Shrink,
  ArrowDownUp,
  SlidersHorizontal,
  ChevronsUpDown,
  BookOpen,
  Monitor,
  Sun,
  Moon,
} from "lucide-react";
import React, { useState } from "react";
import { createRoot } from "react-dom/client";
import {
  Layers,
  Folder,
  FolderOpen,
  Boxes,
  History,
  Play,
  Plus,
  Download,
  Upload,
  ChevronDown,
  ChevronRight,
  Search,
  Cookie,
  Send,
  Trash2,
  X,
  Braces,
  ArrowUp,
  ArrowDown,
  Copy,
  PanelLeftClose,
  PanelLeftOpen,
  ChevronLeft,
  FileJson,
  Square,
  Check,
  LockKeyhole,
  ArrowRight,
  Globe,
  Ellipsis,
  Clock3,
  Activity,
  Settings2,
  FilePlus2,
} from "lucide-react";
import Papa from "papaparse";
import "@fontsource-variable/inter/index.css";
import "./style.css";
import "./graphite.css";
import "./studio.css";
import "./polish.css";
import { rawOptions, detectRaw } from "./raw-language.mjs";
import { EnvironmentDirectory } from "./EnvironmentDirectory";
import { StatusMetric, NetworkMetrics, TestResults } from "./ResponseTools";
import { DateField, NumberField } from "./FieldTools";
import { Splitter } from "./Splitter";
import {
  uid,
  workspace,
  collection,
  newRequest,
  flatten,
  importDoc,
  urlString,
  subset,
  failed,
  resolve,
  explain,
  usages,
} from "./model.mjs";
const api = window.relay,
  root = createRoot(document.querySelector("#root"));
let apiDemo = false;
let state,
  w,
  redraw,
  modal = "",
  section = "Collections",
  panel = "Params",
  resultTab = "Body",
  result,
  search = "",
  busy = false,
  notice = "",
  run,
  live = [],
  selected,
  side = true,
  filter = "",
  draft = "",
  fromHistory = false;
const name = (x) => x?.info?.name || x?.name || "Untitled";
const env = () => w.envs.find((x) => x.id === w.env);
// The runtime needs a collection-shaped envelope. Only the request list is stored.
const looseRoot = () => ({
  id: "loose:" + w.id,
  info: { name: "Standalone" },
  item: (w.standalone ??= []),
  standalone: true,
});
const tree = () => [...w.collections, looseRoot()].flatMap((c) => flatten(c));
function standaloneRequest() {
  create(looseRoot());
}
const hit = () => tree().find((x) => x.item.id === w.active);
const stringify = (x) => JSON.stringify(x, null, 2);
function update() {
  redraw((x) => x + 1);
}
function error(e) {
  notice = e.message || String(e);
  update();
}
const responses = new Map(),
  panels = new Map();
let message = "",
  timer,
  paused = false,
  contextMenu,
  filters = {},
  dragging,
  focusedKey,
  view = "split";
function toast(s) {
  message = s;
  clearTimeout(timer);
  timer = setTimeout(() => {
    message = "";
    update();
  }, 2400);
  update();
}
const originals = new WeakMap();
const pending = (id) => w.pending?.["r:" + id];
function remember(item) {
  if (item?.request && !originals.has(item))
    originals.set(
      item,
      pending(item.id)?.original
        ? snapshot(pending(item.id).original)
        : snapshot(item),
    );
}
function track(item) {
  if (!item?.request || pending(item.id)?.fresh) return;
  const before = originals.get(item);
  if (!before) return;
  if (snapshot(item) !== before)
    (w.pending ??= {})["r:" + item.id] ??= { original: JSON.parse(before) };
  else if (w.pending) delete w.pending["r:" + item.id];
}
const saved = (x) => savedTree(x, w.pending);
let destination,
  saveTarget,
  closing = false;
let pendingCloseSave;
function saveAs(item, close = false) {
  saveTarget = item;
  destination =
    tree()
      .find((t) => t.item === item)
      ?.path.at(-1)?.id || w.collections[0]?.id;
  closing = close;
  show(pending(item.id)?.fresh ? "Save request" : "Save request as");
  draft = item.name + (pending(item.id)?.fresh ? "" : " copy");
  update();
}
async function commit(item, close = false) {
  if (!item) return;
  if (pending(item.id)?.fresh) {
    saveAs(item, close);
    if (close)
      return new Promise((resolve) => {
        pendingCloseSave = resolve;
      });
    return;
  }
  const prior = pending(item.id),
    before = originals.get(item);
  if (w.pending) delete w.pending["r:" + item.id];
  originals.set(item, snapshot(item));
  try {
    await api.save(state);
  } catch (e) {
    if (prior) (w.pending ??= {})["r:" + item.id] = prior;
    if (before) originals.set(item, before);
    error(e);
    return;
  }
  if (close) finishClose(item.id);
  baseline();
  toast("Request saved");
}
const editKeys = [
  "environmentFolders",
  "collections",
  "standalone",
  "envs",
  "globals",
  "scratch",
  "trash",
  "pending",
];
let historyOwner,
  lastEdit,
  past = [],
  future = [],
  typing;
function editState() {
  w.standalone ??= [];
  const data = JSON.stringify(editKeys.map((k) => w[k] ?? null));
  return data.length > 2_000_000
    ? null
    : { data, tabs: [...w.tabs], active: w.active, env: w.env };
}
function baseline() {
  historyOwner = w;
  past = [];
  future = [];
  typing = null;
  lastEdit = editState();
}
function recordEdit() {
  if (busy || authOperation || historyOwner !== w) {
    baseline();
    return;
  }
  const next = editState();
  if (!next || !lastEdit) {
    baseline();
    return;
  }
  if (next.data !== lastEdit.data) {
    const el = document.activeElement;
    const field = el?.matches(
      "textarea,input:not([type=checkbox]),[contenteditable=true]",
    );
    if (!field || typing?.el !== el || Date.now() - typing.at > 750)
      past.push(lastEdit);
    typing = field ? { el, at: Date.now() } : null;
    future = [];
    while (
      past.length > 15 ||
      past.reduce((n, x) => n + x.data.length, 0) > 8_000_000
    )
      past.shift();
  }
  lastEdit = next;
}
function undo(redo = false) {
  if (busy || authOperation || modal || askState) return;
  const now = editState();
  if (!now || historyOwner !== w || now.data !== lastEdit?.data) {
    baseline();
    toast("Edit history reset");
    return;
  }
  const next = (redo ? future : past).pop();
  if (!next) {
    toast(redo ? "Nothing to redo" : "Nothing to undo");
    return;
  }
  (redo ? past : future).push(now);
  const data = JSON.parse(next.data);
  editKeys.forEach((key, i) => {
    if (data[i] === null) delete w[key];
    else w[key] = data[i];
  });
  w.tabs = next.tabs;
  w.active = next.active;
  w.env = next.env;
  result = responses.get(w.active);
  fromHistory = false;
  contextMenu = null;
  selected = undefined;
  typing = null;
  lastEdit = next;
  panel = w.lastPanels?.[w.active] || "Params";
  update();
  api.save(state).catch(error);
  toast(redo ? "Redone" : "Undone");
}
function save() {
  track(hit()?.item);
  if (modal === "Settings") track(selected);
  recordEdit();
  update();
  api.save(state).catch(error);
}
let returnFocus;
const imports = new WeakMap(),
  historyViews = new WeakMap();
let sourceTab = "";
function show(s, initialTab = "") {
  if (backingUp) return;
  if (pendingCloseSave && modal === "Save request" && s !== modal) {
    pendingCloseSave(false);
    pendingCloseSave = undefined;
  }
  sourceTab = initialTab;
  if (s && !modal) returnFocus = document.activeElement;
  if (!s && modal === "Import") {
    if (draft.trim()) imports.set(w, draft);
    else imports.delete(w);
  }
  message = "";
  modal = s;
  notice = "";
  draft = s === "Import" ? imports.get(w) || "" : "";
  update();
}
const trails = new WeakMap(),
  resultViews = new WeakMap();
function trail() {
  if (!trails.has(w)) trails.set(w, { past: [], future: [] });
  return trails.get(w);
}
function locationNow() {
  return {
    section,
    id: w.active,
    panel,
    side,
    resultTab,
    view,
    key: fromHistory ? focusedKey : undefined,
    group: modal === "Run results" ? live[0]?.group : undefined,
    full: runnerFull,
  };
}
function rememberVisit(point = locationNow()) {
  const { past, future } = trail();
  past.push(point);
  if (past.length > 80) past.shift();
  future.length = 0;
}
function reopenRun(group, full = false) {
  live = w.history.filter((x) => x.group === group).reverse();
  if (!live.length) return;
  run = w.runners.find((x) => x.id === live[0].runner);
  runnerFull = full;
  show("Run results");
}
let navigating = false,
  detailSerial = 0;
async function travel(forward = false) {
  if (!w || askState || busy || readingImport || backingUp || navigating)
    return;
  detailSerial++;
  if (contextMenu) {
    contextMenu = null;
    update();
    return;
  }
  if (modal && !(modal === "Run results" && forward && trail().future.length)) {
    if (!forward) show("");
    return;
  }
  const { past, future } = trail(),
    stack = forward ? future : past;
  while (stack.length) {
    const target = stack.pop();
    const item = tree().find((x) => x.item.id === target.id)?.item;
    const entry = target.key && w.history.find((x) => x.key === target.key);
    if (
      (target.id && !item && !entry) ||
      (target.key && !entry) ||
      (target.group && !w.history.some((x) => x.group === target.group))
    )
      continue;
    (forward ? past : future).push(locationNow());
    navigating = true;
    try {
      if (modal) show("");
      if (item) open(item, false);
      else if (!target.id) {
        w.active = undefined;
        result = null;
        fromHistory = false;
        api.save(state).catch(error);
      }
      if (section !== target.section) select(target.section, true, false);
      if (entry) await inspectEntry(entry, false);
      panel = target.panel;
      side = target.side;
      view = target.view;
      resultTab = target.resultTab;
      if (target.group) reopenRun(target.group, target.full);
      update();
    } finally {
      navigating = false;
    }
    return;
  }
  update();
}
function goBack() {
  travel().catch(error);
}
function goForward() {
  travel(true).catch(error);
}
api.onNavigate?.((direction) =>
  direction === "forward" ? goForward() : goBack(),
);
window.addEventListener(
  "keydown",
  (e) => {
    if (
      e.altKey &&
      !e.ctrlKey &&
      !e.shiftKey &&
      ["ArrowLeft", "ArrowRight"].includes(e.key)
    ) {
      e.preventDefault();
      e.stopPropagation();
      if (!e.repeat) e.key === "ArrowLeft" ? goBack() : goForward();
    }
  },
  true,
);
function select(s, restore = false, log = true) {
  if (s !== section) {
    detailSerial++;
    if (log) rememberVisit();
  }
  if (
    section === "History" &&
    s !== "History" &&
    document.querySelector("aside")?.dataset.space === String(w.id)
  ) {
    historyViews.set(w, {
      filters,
      historyLimit,
      search,
      filter,
      top: document.querySelector("aside>.scroll")?.scrollTop || 0,
    });
  }
  const last = restore && s === "History" ? historyViews.get(w) : null;
  filters = last?.filters || {};
  historyLimit = last?.historyLimit || 100;
  section = s;
  compare = [];
  search = last?.search || "";
  filter = last?.filter || "";
  if (s === "History" && !last) historyViews.delete(w);
  side = true;
  update();
}
function open(x, log = true) {
  detailSerial++;
  if (log && (w.active !== x.id || fromHistory || section === "Environments"))
    rememberVisit();
  if (section === "Environments") select("Collections", false, false);
  if (!w.tabs.includes(x.id)) w.tabs.push(x.id);
  requestAnimationFrame(() =>
    document
      .querySelector(".tab.current")
      ?.scrollIntoView({ block: "nearest", inline: "nearest" }),
  );
  w.closed = (w.closed || []).filter((id) => id !== x.id);
  w.active = x.id;
  result = responses.get(x.id);
  panel = w.lastPanels?.[x.id] || panels.get(x.id) || "Params";
  resultTab = "Body";
  notice = "";
  view = "split";
  fromHistory = false;
  modal = "";
  save();
}
function create(parent) {
  const x = newRequest();
  parent.item.push(x);
  (w.pending ??= {})["r:" + x.id] = { fresh: true };
  w.collapsed[parent.id] = false;
  panel = "Params";
  open(x);
}
function field(o, k, placeholder = "", type = "text") {
  if (type === "number")
    return (
      <NumberField
        value={o[k] ?? ""}
        min={k === "iterations" || k === "port" ? 1 : 0}
        placeholder={placeholder}
        change={(v) => {
          o[k] = v;
          save();
        }}
      />
    );
  if (type === "password")
    return (
      <Input
        label={human(k)}
        value={o[k]}
        secret
        change={(v) => {
          o[k] = v;
          save();
        }}
      />
    );
  return (
    <input
      type={type}
      placeholder={placeholder}
      aria-label={placeholder || undefined}
      value={o[k] ?? ""}
      onChange={(e) => {
        o[k] = e.target.value;
        save();
      }}
    />
  );
}
function pick(o, k, choices, change = save) {
  return (
    <Drop
      value={o[k] || ""}
      onChange={(e) => {
        o[k] = e.target.value;
        change();
      }}
    >
      {choices.map((v) => (
        <option key={v.id ?? v} value={v.id ?? v}>
          {v.name ?? v}
        </option>
      ))}
    </Drop>
  );
}
function icon(I, title, fn) {
  return (
    <Tooltip.Root>
      <Tooltip.Trigger asChild>
        <button className="icon" aria-label={title} onClick={fn}>
          <I size={16} />
        </button>
      </Tooltip.Trigger>
      <Tooltip.Portal>
        <Tooltip.Content className="tip" sideOffset={7} collisionPadding={8}>
          {title}
          <Tooltip.Arrow />
        </Tooltip.Content>
      </Tooltip.Portal>
    </Tooltip.Root>
  );
}
function Method({ m }) {
  return <b className={"method " + m}>{m === "DELETE" ? "DEL" : m}</b>;
}
let askState;
function ask(text, title = "Confirm action", ok = "Continue") {
  return new Promise((resolve) => {
    askState = { text, title, ok, resolve };
    update();
  });
}
function addVariable(key, secret, c = hit()?.path[0], existing, initial) {
  const groups = [
    ...(env()
      ? [{ label: "Environment · " + env().name, values: () => env().values }]
      : []),
    ...(c && !c.standalone
      ? [
          {
            label: "Collection · " + name(c),
            values: () => (c.variable ??= []),
          },
        ]
      : []),
    { label: "Globals", values: () => w.globals },
  ];
  return new Promise((resolve) => {
    askState = {
      title: existing ? "Edit variable" : "Create variable",
      initial: existing?.row?.value ?? initial,
      text: "{{" + key + "}}",
      ok: existing ? "Save variable" : "Create",
      groups: existing
        ? [
            {
              label:
                groups.find((g) => g.label.startsWith(existing.scope))?.label ||
                existing.scope,
            },
          ]
        : groups,
      secret: secret || /password|secret|token|key/i.test(key),
      resolve: (answer) => {
        if (answer) {
          if (existing) {
            existing.row.value = answer.value;
            existing.row.type = answer.secret ? "secret" : "default";
            save();
            resolve(true);
            return;
          }
          const rows = groups[answer.index].values();
          const current = rows.find((x) => x.key === key);
          if (current) {
            current.value = answer.value;
            current.type = answer.secret ? "secret" : "default";
            current.disabled = false;
            save();
            resolve(true);
            return;
          }
          rows.push({
            key,
            value: answer.value,
            type: answer.secret ? "secret" : "default",
            enabled: true,
          });
          save();
        }
        resolve(!!answer);
      },
    };
    update();
  });
}
const sentRequests = new WeakMap();
function persistExamples(item) {
  // Saving an example must not commit unrelated edits or disappear on discard.
  const baseline = originals.get(item);
  if (baseline)
    originals.set(
      item,
      snapshot({
        ...JSON.parse(baseline),
        response: structuredClone(item.response),
      }),
    );
  const original = pending(item.id)?.original;
  if (original) original.response = structuredClone(item.response);
  save();
}
function responseName(initial, title = "Save response") {
  return new Promise((resolve) => {
    askState = {
      title,
      initial,
      naming: true,
      text: "Stored with this request. Headers and body are included in collection exports.",
      ok: "Save",
      resolve,
    };
    update();
  });
}
async function storeExample(item, r) {
  const title = await responseName(
    [
      r.code,
      r.status,
      "·",
      new Date(r.time || Date.now()).toLocaleString(),
    ].join(" "),
  );
  if (!title) return;
  (item.response ??= []).push({
    name: title,
    originalRequest: structuredClone(
      r.snapshot?.request || sentRequests.get(r) || item.request,
    ),
    status: r.status,
    code: r.code,
    header: structuredClone(r.headers || []),
    body: r.body || "",
    responseTime: r.ms,
    _relayTime: r.time,
    _relayBytes: r.bytes,
    ...(r.binary ? { _relayBinary: r.binary } : {}),
  });
  persistExamples(item);
  toast("Response saved");
}
function expandValue(title, initial, secret, change) {
  askState = {
    title: "Edit value",
    text: title,
    initial,
    secret,
    expanded: true,
    ok: "Apply",
    resolve: (answer) => {
      if (answer && answer.value !== initial) change(answer.value);
    },
  };
  update();
}
function ConfirmDialog() {
  const [index, selectScope] = useState(0),
    [value, setValue] = useState(String(askState.initial ?? "")),
    [secret, mask] = useState(!!askState.secret);
  const groups = askState.groups,
    editingValue = groups || askState.expanded;
  const confirm = () => {
    if (askState.naming && !value.trim()) return;
    finish(
      askState.naming
        ? value.trim()
        : editingValue
          ? { index, value, secret }
          : true,
    );
  };
  const finish = (answer) => {
    askState.resolve(answer);
    askState = null;
    update();
  };
  return (
    <Dialog.Root
      open
      onOpenChange={(v) => {
        if (!v) finish(false);
      }}
    >
      <Dialog.Portal>
        <Dialog.Overlay className="confirmShade" />
        <Dialog.Content
          onEscapeKeyDown={(e) => {
            if (document.querySelector(".popover")) e.preventDefault();
          }}
          className={"confirmBox" + (editingValue ? " variableDialog" : "")}
          onKeyDown={(e) => e.stopPropagation()}
        >
          <Dialog.Title>{askState.title}</Dialog.Title>
          {icon(X, "Close dialog", () => finish(false))}
          <Dialog.Description>{askState.text}</Dialog.Description>
          {askState.naming && (
            <input
              autoFocus
              aria-label="Response name"
              value={value}
              onFocus={(e) => e.target.select()}
              onChange={(e) => setValue(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter" && !e.nativeEvent.isComposing) confirm();
              }}
            />
          )}
          {editingValue && (
            <>
              {groups && (
                <>
                  <span className="editLabel">Scope</span>
                  <Drop
                    aria-label="Variable scope"
                    value={index}
                    onChange={(e) => selectScope(+e.target.value)}
                  >
                    {groups.map((g, i) => (
                      <option value={i} key={i}>
                        {g.label}
                      </option>
                    ))}
                  </Drop>
                </>
              )}
              <div className="editLabel">
                Value <small>{value.length.toLocaleString()} characters</small>
              </div>
              <Input
                multiline
                autoFocus
                label="Initial value"
                placeholder="Initial value"
                value={value}
                secret={secret}
                change={setValue}
                onKeyDown={(e) => {
                  if (e.key === "Enter" && (e.ctrlKey || e.metaKey)) {
                    e.preventDefault();
                    confirm();
                  }
                }}
              />
              {groups && (
                <label className="option">
                  <input
                    type="checkbox"
                    checked={secret}
                    onChange={() => mask(!secret)}
                  />
                  Mark as secret
                </label>
              )}
            </>
          )}
          <div className="bar">
            <i className="grow" />
            {editingValue && <small>Ctrl + Enter to save</small>}
            <button onClick={() => finish(false)}>Cancel</button>
            {askState.title === "Unsaved changes" && (
              <button onClick={() => finish("discard")}>Discard</button>
            )}
            <button
              disabled={askState.naming && !value.trim()}
              className="primary"
              onClick={confirm}
            >
              {askState.ok}
            </button>
          </div>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
let preparing = "";
async function download(data, file) {
  if (preparing) return;
  if (
    ((typeof data === "object" && !(data instanceof Uint8Array)) ||
      /^response\.(json|bin)$/.test(file) ||
      file === "results.json") &&
    !(await ask(
      "This file is not encrypted. It may include credentials, cookies, personal data or embedded secrets. For a private copy, use Full backup instead. Continue?",
    ))
  )
    return;
  preparing = "Preparing " + file + "…";
  update();
  try {
    if (typeof data === "function") {
      await new Promise((resolve) =>
        requestAnimationFrame(() => setTimeout(resolve, 0)),
      );
      data = await data();
    }
    const a = document.createElement("a");
    a.href = URL.createObjectURL(
      data instanceof Blob
        ? data
        : new Blob([
            typeof data === "string" || data instanceof Uint8Array
              ? data
              : stringify(data),
          ]),
    );
    a.download = file;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 30000);
  } catch (e) {
    error(e);
  } finally {
    preparing = "";
    update();
  }
}
function Pairs({
  rows,
  on = save,
  secret = false,
  add = "Add row",
  vault = false,
  form = false,
  headers = false,
}) {
  const [bulk, setBulk] = useState(null);
  const [cols, grip] = useColumns(
    headers ? "headers" : secret ? "variables" : "parameters",
    [170, 250],
  );
  if (bulk !== null)
    return (
      <>
        <textarea
          autoFocus
          value={bulk}
          onChange={(e) => setBulk(e.target.value)}
          placeholder="key: value"
        />
        <div className="bar">
          <button onClick={() => setBulk(null)}>Cancel</button>
          <button
            className="primary"
            onClick={() => {
              const updated = bulk
                .split("\n")
                .filter((x) => x.trim())
                .map((line, i) => {
                  let [key, ...v] = line.split(":");
                  return {
                    ...rows[i],
                    disabled: key.startsWith("//"),
                    key: key.replace(/^\/\//, "").trim(),
                    value: v.join(":").trim(),
                  };
                });
              rows.splice(0, rows.length, ...updated);
              setBulk(null);
              on();
            }}
          >
            Apply changes
          </button>
        </div>
      </>
    );
  return (
    <>
      <div
        className="pairs"
        style={{ "--keyWidth": cols[0] + "px", "--valueWidth": cols[1] + "px" }}
        onKeyDown={(e) => {
          if (
            e.key !== "Enter" ||
            e.defaultPrevented ||
            e.ctrlKey ||
            e.nativeEvent.isComposing ||
            e.target.tagName !== "INPUT" ||
            e.target.type === "checkbox"
          )
            return;
          const row = e.target.closest(".pair");
          if (!row) return;
          e.preventDefault();
          e.stopPropagation();
          const inputs = [
            ...row.querySelectorAll("input:not([type=checkbox])"),
          ];
          const dest =
            inputs[inputs.indexOf(e.target) + 1] ||
            row.nextElementSibling?.querySelector("input[aria-label=key]");
          if (dest) dest.focus();
          else if (row.querySelector("input[aria-label=key]")?.value)
            e.currentTarget.querySelector(".bar>button")?.click();
        }}
      >
        <div className="pair muted">
          <input
            type="checkbox"
            title="Toggle all"
            checked={!!rows.length && rows.every((x) => !x.disabled)}
            onChange={(e) => {
              rows.forEach((x) => {
                x.disabled = !e.target.checked;
                x.enabled = e.target.checked;
              });
              on();
            }}
          />
          <span>Key{grip(0, "key column")}</span>
          <span>Value{grip(1, "value column")}</span>
          <span>Description</span>
        </div>
        {rows.map((x, i) => (
          <div className={"pair " + (x.disabled ? "disabled" : "")} key={i}>
            <input
              type="checkbox"
              aria-label={"Enable row " + (i + 1)}
              checked={!x.disabled}
              onChange={() => {
                x.disabled = !x.disabled;
                x.enabled = !x.disabled;
                on();
              }}
            />
            {["key", "value", "description"].map((k) =>
              k === "value" && form && x.type === "file" ? (
                <button
                  key={k}
                  onClick={async () => {
                    const src = await api.file();
                    if (src) {
                      x.src = src;
                      on();
                    }
                  }}
                >
                  <Upload />
                  {String(x.src || "Choose file")
                    .split("/")
                    .pop()}
                </button>
              ) : (
                <Input
                  key={k + (k === "value" ? x.key : "")}
                  label={k}
                  expand={k !== "key" ? expandValue : undefined}
                  expandTitle={(x.key || "Unnamed") + " · " + human(k)}
                  secret={
                    k === "value" &&
                    (vault ||
                      x.type === "secret" ||
                      /^(authorization|cookie|x-api-key)$/i.test(x.key))
                  }
                  options={
                    k === "value" || (!secret && k === "key")
                      ? vars()
                      : undefined
                  }
                  createVariable={secret ? undefined : addVariable}
                  literals={
                    headers && k === "key"
                      ? [
                          "Accept",
                          "Accept-Encoding",
                          "Accept-Language",
                          "Authorization",
                          "Cache-Control",
                          "Content-Type",
                          "Content-Length",
                          "Cookie",
                          "If-Match",
                          "If-None-Match",
                          "Origin",
                          "Referer",
                          "User-Agent",
                          "X-API-Key",
                          "X-Request-ID",
                        ]
                      : headers &&
                          k === "value" &&
                          /^(accept|content-type)$/i.test(x.key)
                        ? [
                            "application/json",
                            "application/xml",
                            "application/x-www-form-urlencoded",
                            "multipart/form-data",
                            "text/plain",
                            "text/html",
                            "text/csv",
                            "application/octet-stream",
                          ]
                        : []
                  }
                  placeholder={human(k)}
                  value={x[k]?.content ?? x[k] ?? ""}
                  change={(v) => {
                    x[k] = v;
                    on();
                  }}
                />
              ),
            )}
            {secret && !vault ? (
              icon(
                x.type === "secret" ? LockKeyhole : Unlock,
                x.type === "secret" ? "Mark as plain text" : "Mark as secret",
                () => {
                  x.type = x.type === "secret" ? "default" : "secret";
                  on();
                },
              )
            ) : (
              <i />
            )}
            {icon(X, "Remove", () => {
              rows.splice(i, 1);
              on();
            })}
          </div>
        ))}
        <div className="bar">
          <button
            onClick={(e) => {
              const target = e.currentTarget.closest(".pairs");
              rows.push({
                key: "",
                value: "",
                ...(vault ? { type: "secret" } : {}),
              });
              on();
              requestAnimationFrame(() =>
                target
                  .querySelectorAll(".pair input[aria-label=key]")
                  .item(rows.length - 1)
                  ?.focus(),
              );
            }}
          >
            <Plus />
            {add}
          </button>
          {form && (
            <button
              onClick={() => {
                rows.push({ key: "file", type: "file" });
                on();
              }}
            >
              <Upload />
              Add file
            </button>
          )}
          <i className="grow" />
          {!secret && !form && (
            <button
              onClick={() =>
                setBulk(
                  rows
                    .map(
                      (x) =>
                        (x.disabled ? "//" : "") +
                        x.key +
                        ": " +
                        (x.value ?? ""),
                    )
                    .join("\n"),
                )
              }
            >
              Bulk edit
            </button>
          )}
        </div>
      </div>
    </>
  );
}
function CheckBuilder({ append, cancel }) {
  const [kind, pickKind] = useState("status"),
    [value, edit] = useState("200"),
    [path, setPath] = useState("");
  const json = kind === "field",
    status = kind === "status";
  const valid = json
    ? path
        .trim()
        .split(".")
        .every((p) => p.trim())
    : /^\d+$/.test(value) &&
      (status
        ? +value >= 100 && +value <= 599
        : +value > 0 && Number.isSafeInteger(+value));
  function insert() {
    if (!valid) return;
    const quote = JSON.stringify;
    const key = path
      .split(".")
      .map((p) => "[" + quote(p.trim()) + "]")
      .join("");
    let expected = value;
    if (json) {
      try {
        expected = JSON.parse(value);
      } catch {}
    }
    const title = json
      ? path + " matches expected value"
      : status
        ? "Status is " + value
        : "Under " + value + " ms";
    const check = json
      ? "pm.expect(pm.response.json()" +
        key +
        ").to.deep.equal(" +
        quote(expected) +
        ")"
      : status
        ? "pm.response.to.have.status(" + Number(value) + ")"
        : "pm.expect(pm.response.responseTime).below(" + Number(value) + ")";
    append("pm.test(" + quote(title) + ", () => " + check + ");");
  }
  return (
    <div
      className="checkBuilder"
      onKeyDown={(e) => {
        if (e.key === "Enter" && e.target.tagName === "INPUT") {
          e.preventDefault();
          insert();
        }
      }}
    >
      <Drop
        aria-label="Check type"
        value={kind}
        onChange={(e) => {
          pickKind(e.target.value);
          edit({ status: "200", time: "500", field: "" }[e.target.value]);
        }}
      >
        <option value="status">Status equals</option>
        <option value="time">Time below (ms)</option>
        <option value="field">JSON field equals</option>
      </Drop>
      {json && (
        <input
          aria-label="JSON path"
          placeholder="data.0.id"
          value={path}
          onChange={(e) => setPath(e.target.value)}
        />
      )}
      <input
        aria-label="Expected value"
        placeholder={json ? "Text or JSON" : "Value"}
        value={value}
        onChange={(e) => edit(e.target.value)}
      />
      <button className="primary" disabled={!valid} onClick={insert}>
        Insert test
      </button>
      {icon(X, "Cancel check", cancel)}
    </div>
  );
}
function Scripts({ o }) {
  const [building, build] = useState(false);
  const [tab, set] = useState(
    o.event?.some((e) => e.listen === "test") &&
      !o.event?.some((e) => e.listen === "prerequest")
      ? "test"
      : "prerequest",
  );
  o.event ??= [];
  const ev = o.event.find((e) => e.listen === tab),
    val = ev?.script?.exec || "",
    text = Array.isArray(val) ? val.join("\n") : val;
  const change = (v) => {
    const target = ev || { listen: tab, script: { type: "text/javascript" } };
    if (!ev) o.event.push(target);
    target.script ??= {};
    target.script.exec = v.split("\n");
    save();
  };
  return (
    <>
      <div className="bar sub">
        <button
          className={tab === "prerequest" ? "on" : ""}
          onClick={() => set("prerequest")}
        >
          Pre-request
        </button>
        <button
          className={tab === "test" ? "on" : ""}
          onClick={() => set("test")}
        >
          Post-response
        </button>
        <i className="grow" />
        {tab === "test" && (
          <button aria-expanded={building} onClick={() => build(!building)}>
            <PlusCircle />
            Add check
          </button>
        )}
        <Drop
          value=""
          aria-label="Insert snippet"
          onChange={(e) => change(text + (text ? "\n" : "") + e.target.value)}
        >
          <option value="" disabled>
            Insert snippet
          </option>
          {Object.entries({
            "Status is 200":
              'pm.test("OK", () => pm.response.to.have.status(200))',
            "Save response ID":
              'pm.environment.set("id", pm.response.json().id)',
            "Save access token":
              'pm.environment.set("token", pm.response.json().access_token)',
            "Read data row": 'const value = pm.iterationData.get("key")',
            "Use local module": 'const helpers = pm.require("@local/helpers")',
            "Call another request":
              'const response = await pm.execution.runRequest("request-id")',
            "Read a vault secret": 'const secret = await pm.vault.get("key")',
            "Skip a step":
              'if (!pm.iterationData.get("enabled")) pm.execution.skipRequest()',
            "Log response": "console.log(pm.response.json())",
            "Response time":
              'pm.test("Under 500 ms", () => pm.expect(pm.response.responseTime).below(500))',
          }).map(([k, v]) => (
            <option key={k} value={v}>
              {k}
            </option>
          ))}
        </Drop>
      </div>
      {building && tab === "test" && (
        <CheckBuilder
          cancel={() => build(false)}
          append={(v) => {
            change(text + (text ? "\n" : "") + v);
            build(false);
          }}
        />
      )}
      <Code
        key={tab}
        value={text}
        change={change}
        language="javascript"
        variables={vars()}
        hint="// Write JavaScript here"
        height="100%"
      />
    </>
  );
}
const authTypes = {
  "": "Inherit auth from parent",
  noauth: "No Auth",
  apikey: "API Key",
  bearer: "Bearer Token",
  basic: "Basic Auth",
  oauth2: "OAuth 2.0",
  jwt: "JWT Bearer",
  digest: "Digest Auth",
  awsv4: "AWS Signature",
};
const keys = {
  apikey: ["key", "value", "in"],
  bearer: ["token"],
  basic: ["username", "password"],
  oauth2: [
    "relayTokenName",
    "accessToken",
    "addTokenTo",
    "headerPrefix",
    "autoRefresh",
    "grant_type",
    "authUrl",
    "accessTokenUrl",
    "redirect_uri",
    "clientId",
    "clientSecret",
    "scope",
    "client_authentication",
    "refreshToken",
    "refreshUrl",
    "revocationUrl",
    "logoutUrl",
    "audience",
    "resource",
  ],
  jwt: [
    "algorithm",
    "secret",
    "privateKey",
    "isSecretBase64Encoded",
    "addTokenTo",
    "headerPrefix",
    "queryParamKey",
    "payload",
    "header",
  ],
  digest: [
    "username",
    "password",
    "realm",
    "nonce",
    "algorithm",
    "qop",
    "opaque",
  ],
  awsv4: ["accessKey", "secretKey", "region", "service", "sessionToken"],
};
function oauthOpts(rows, scopes) {
  const opts = resolve(rows, scopes);
  const extras = rows.find((x) => x.key === "relayExtraParams")?.value;
  opts.extraParams = Array.isArray(extras)
    ? extras.map((x) => ({ ...x, value: resolve([x], scopes)[x.key] }))
    : [];
  return opts;
}
function JwtDetails({ token }) {
  if (!token || typeof token !== "string" || token.split(".").length !== 3)
    return null;
  try {
    const [header, claims] = token
      .split(".")
      .slice(0, 2)
      .map((s) =>
        JSON.parse(
          new TextDecoder().decode(
            Uint8Array.fromBase64(s, { alphabet: "base64url" }),
          ),
        ),
      );
    return (
      <details>
        <summary>Inspect JWT · signature not verified</summary>
        <p>
          {claims.exp
            ? "Expires " + new Date(claims.exp * 1000).toLocaleString()
            : "No expiration claim"}
        </p>
        <pre>{stringify({ header, claims })}</pre>
      </details>
    );
  } catch {
    return null;
  }
}
function advancedParams(a) {
  const value = a.find((x) => x.key === "relayExtraParams")?.value;
  return Array.isArray(value) ? value : [];
}
function OAuthAdvanced({ a, waiting }) {
  const [issuer, setIssuer] = useState("");
  const rows = advancedParams(a);
  const apply = (next) => {
    updateToken(a, { relayExtraParams: next });
    save();
  };
  async function discover() {
    try {
      if (
        !(await ask(
          "Read OpenID configuration from " +
            issuer +
            " using workspace network settings?",
          "Discover provider",
          "Discover",
        ))
      )
        return;
      const out = await api.discover(issuer, w.network);
      if (
        await ask(
          "Review all destinations before using your credentials. Replace endpoints and clear active tokens? " +
            Object.values(out).filter(Boolean).join(" · "),
          "Discovered endpoints",
          "Apply",
        )
      ) {
        updateToken(a, { ...out, refreshUrl: "", ...clearedToken });
        save();
      }
    } catch (e) {
      error(e);
    }
  }
  return (
    <details>
      <summary>Discovery and custom parameters</summary>
      <div className="bar">
        <input
          aria-label="Issuer URL"
          placeholder="Issuer URL"
          value={issuer}
          onChange={(e) => setIssuer(e.target.value)}
        />
        <button disabled={!issuer || waiting || busy} onClick={discover}>
          Discover endpoints
        </button>
      </div>
      {rows.map((row, i) => (
        <div className="bar" key={i}>
          {pick(row, "stage", ["authorize", "token", "refresh"], () => {
            if (row.stage === "authorize") row.in = "query";
            save();
          })}
          {pick(
            row,
            "in",
            row.stage === "authorize" ? ["query"] : ["query", "body", "header"],
          )}
          {field(row, "key", "Parameter")}
          <Input
            secret
            label="Parameter value"
            value={row.value}
            options={vars()}
            change={(v) => {
              row.value = v;
              save();
            }}
          />
          {icon(Trash2, "Remove parameter", () =>
            apply(rows.filter((x) => x !== row)),
          )}
        </div>
      ))}
      <button
        onClick={() =>
          apply([...rows, { stage: "token", in: "body", key: "", value: "" }])
        }
      >
        Add OAuth parameter
      </button>
    </details>
  );
}
function profileFor(opts, environment) {
  return JSON.stringify([
    environment?.id || "none",
    opts.clientId,
    opts.accessTokenUrl,
    opts.refreshUrl || opts.accessTokenUrl,
    opts.scope || "",
    opts.audience || "",
    opts.resource || "",
  ]);
}
function checkProfile(opts, environment) {
  if (opts.relayTokenId) {
    const stored = w.oauthTokens?.find((t) => t.id === opts.relayTokenId);
    if (!stored || stored.binding !== opts.relayBinding)
      throw Error(
        "OAuth profile unavailable. Get a new token in Authorization.",
      );
    if (
      stored.patch.accessToken !== opts.accessToken ||
      stored.patch.refreshToken !== opts.refreshToken
    )
      throw Error(
        "OAuth profile changed. Select the current token under Saved tokens.",
      );
  }
  if (
    opts.relayEnvironment &&
    opts.relayEnvironment !== (environment?.id || "none")
  )
    throw Error(
      "Token issued for another environment. Get a new token or select the original environment.",
    );
  if (opts.relayBinding && opts.relayBinding !== profileFor(opts, environment))
    throw Error("OAuth configuration changed. Get a new token before sending.");
}
let authOperation = false;
function syncTokens(space, id, patch) {
  syncProfile(space, id, patch, authCache, (owner, baseline) =>
    originals.set(owner, snapshot(baseline)),
  );
}
async function getToken(o, c, refresh, environment = env()) {
  const a = o.auth.oauth2;
  const opts = oauthOpts(a, [
    w.globals,
    c?.variable,
    environment?.values || w.scratch,
  ]);
  opts.grant_type ||= "client_credentials";
  if (opts.grant_type === "authorization_code_with_pkce")
    opts.grant_type = "authorization_code";
  if (refresh) opts.grant_type = "refresh_token";
  const identity = environment?.id || "none";
  if (refresh) checkProfile(opts, environment);
  if (refresh && opts.relayRevocationPending)
    throw Error("Finish revoking the access token first.");
  const target = w;
  const t = await api.token(opts, w.network);
  if (o.auth?.oauth2 !== a || target !== w)
    throw Error("Authorization context changed. Request a new token.");
  const binding = profileFor(opts, environment);
  const id = (refresh && opts.relayTokenId) || uid();
  const label = opts.relayTokenName || opts.clientId;
  const patch = {
    ...issued(t, refresh ? opts : {}),
    relayRevocationPending: "",
    relayEnvironment: identity,
    relayTokenName: label,
    relayTokenId: id,
    relayBinding: binding,
  };
  target.oauthTokens = (target.oauthTokens || [])
    .filter((v) => v.id !== id)
    .concat({ id, binding, label, time: Date.now(), patch });
  if (refresh) syncTokens(target, id, patch);
  updateToken(a, patch);
  save();
}
api.onToken(({ id, patch }) => {
  const target = running?.tokens?.get(id);
  if (!target) return;
  updateToken(target.rows, patch);
  const stored = w.oauthTokens?.find(
    (t) => t.id === target.rows.find((x) => x.key === "relayTokenId")?.value,
  );
  if (stored) syncTokens(w, stored.id, patch);
  const before = pending(target.owner.id)?.original;
  if (before && target.saved) {
    updateToken(before.request.auth.oauth2, patch);
    originals.set(target.owner, snapshot(before));
  } else if (!before && target.owner.request)
    originals.set(target.owner, snapshot(target.owner));
  save();
});
const authCache = new WeakMap();
function vars(
  c = modal === "Settings"
    ? selected?.info
      ? selected
      : tree().find((x) => x.item === selected)?.path[0]
    : hit()?.path[0],
) {
  const opts = optionsFor(
    w.globals,
    c?.variable,
    env()?.values || w.scratch,
    dynamic,
  );
  const vault = w.vaults?.[c?.id];
  for (const v of vault?.values || [])
    if (v.key && !v.disabled)
      opts.push({ key: "vault:" + v.key, scope: "Vault" });
  const lookup = scopeDict(c);
  opts.version = [
    w.id,
    env()?.id,
    c?.id,
    ...Array.from(
      lookup,
      ([k, x]) =>
        k +
        ":" +
        (!String(x.value ?? "").length
          ? "empty"
          : String(x.value).includes("{{")
            ? "nested"
            : "set"),
    ),
  ].join("|");
  opts.inspect = (key, hidden) => {
    const scope = opts.find((x) => x.key === key)?.scope;
    if (scope === "Vault") return { key, scope, preview: "••••••" };
    if (scope === "Dynamic")
      return { key, scope, preview: "Generated on send" };
    const row = {
      Environment: env()?.values || w.scratch,
      Collection: c?.variable,
      Global: w.globals,
    }[scope]?.find((x) => x.key === key && !x.disabled);
    if (!row)
      return {
        key,
        scope: "Unresolved",
        preview: "Not defined in active scopes",
        edit: () => addVariable(key, hidden, c),
      };
    const nested = explain("{{" + key + "}}", lookup);
    const masked =
      hidden ||
      nested.masked ||
      row.type === "secret" ||
      /pass|token|key|secret|auth|cookie/i.test(key);
    return {
      key,
      scope,
      preview:
        nested.problem ||
        (nested.value === ""
          ? "Empty value"
          : masked
            ? "••••••"
            : nested.value),
      state: nested.problem
        ? "missing"
        : nested.value === ""
          ? "emptyRef"
          : "resolved",
      overridden: [
        ["Environment", env()?.values || w.scratch],
        ["Collection", c?.variable],
        ["Global", w.globals],
      ]
        .filter(
          ([s, rows]) =>
            s !== scope && rows?.some((v) => v.key === key && !v.disabled),
        )
        .map(([s]) => s),
      source:
        scope === "Environment" && !env()
          ? undefined
          : () => {
              if (scope === "Collection") {
                selected = c;
                show("Settings", "Variables");
              } else openEnvironment(scope === "Environment" ? env().id : "");
              requestAnimationFrame(() => {
                const field = [
                  ...document.querySelectorAll(
                    "article .pair:not(.disabled) input[aria-label=key]",
                  ),
                ].find((el) => el.value === key);
                field?.closest(".pair")?.scrollIntoView({ block: "center" });
                field?.focus({ preventScroll: true });
              });
            },
      expandValue,
      rawValue: String(row.value ?? ""),
      masked,
      changeValue: (v) => {
        row.value = v;
        save();
      },
      edit: () => addVariable(key, masked, c, { row, scope }),
    };
  };
  return opts;
}
const labels = {
  apikey: "API Key",
  clientId: "Client ID",
  clientSecret: "Client secret",
  authUrl: "Authorization URL",
  accessTokenUrl: "Token URL",
  revocationUrl: "Revocation URL",
  logoutUrl: "SSO logout URL",
  grant_type: "Grant type",
  relayTokenName: "Token name",
  refreshUrl: "Refresh URL (optional)",
  redirect_uri: "Callback URL",
  autoRefresh: "Auto refresh",
  queryParamKey: "Query key",
  isSecretBase64Encoded: "Base64 secret",
  client_authentication: "Client authentication",
  in: "Add to",
  qop: "Quality of protection",
  header: "JWT headers",
  addTokenTo: "Add token to",
};
const human = (k) =>
  labels[k] ||
  k.charAt(0).toUpperCase() +
    k.slice(1).replace(/[A-Z]/g, (s) => " " + s.toLowerCase());
function Auth({ o, c, path = [] }) {
  const type = o.auth?.type || "",
    parent = [...path]
      .reverse()
      .find((x) => x.auth?.type && x.auth.type !== "inherit"),
    a = o.auth?.[type] || [];
  const [waiting, set] = useState(false);
  const [issue, flag] = useState(null);
  const choices = {
    in: ["header", "query"],
    grant_type: ["client_credentials", "authorization_code", "refresh_token"],
    client_authentication: ["header", "body"],
    autoRefresh: ["on", "off"],
    addTokenTo: ["header", type === "oauth2" ? "queryParams" : "queryParam"],
    algorithm:
      type === "jwt"
        ? [
            "HS256",
            "HS384",
            "HS512",
            "RS256",
            "RS384",
            "RS512",
            "PS256",
            "PS384",
            "PS512",
            "ES256",
            "ES384",
            "ES512",
          ]
        : ["MD5", "MD5-sess", "SHA-256", "SHA-256-sess"],
  };
  const describe = {
    basic: "Send a username and password in the Authorization header.",
    noauth: "Do not send inherited authorization.",
    bearer: "Send a token in the Authorization header.",
    apikey: "Add a key to the headers or query string.",
    oauth2:
      "Use an existing token or request one from your authorization server.",
    jwt: "Sign a JSON payload before sending.",
    digest: "Respond to a Digest authentication challenge.",
    awsv4: "Sign requests with AWS Signature Version 4.",
  };
  function val(k) {
    return (
      a.find((x) => x.key === k)?.value ??
      (type === "jwt"
        ? { algorithm: "HS256", addTokenTo: "header" }[k]
        : undefined)
    );
  }
  const profiles =
    type === "oauth2"
      ? w.oauthTokens?.filter(
          (t) =>
            t.binding ===
            profileFor(
              resolve(a, [w.globals, c?.variable, env()?.values || w.scratch]),
              env(),
            ),
        ) || []
      : [];
  const grant = val("grant_type") || "client_credentials";
  const switchType = (t) => {
    const cache = authCache.get(o) || new Map();
    if (type) cache.set(type, o.auth);
    authCache.set(o, cache);
    o.auth = !t
      ? undefined
      : cache.get(t) || {
          type: t,
          [t]: (keys[t] || []).map((key) => ({
            key,
            value:
              key === "algorithm"
                ? t === "jwt"
                  ? "HS256"
                  : "MD5"
                : choices[key]?.[0] ||
                  {
                    headerPrefix: "Bearer",
                    payload: "{}",
                    isSecretBase64Encoded: false,
                  }[key] ||
                  "",
          })),
        };
    save();
  };
  async function endSession(action) {
    if (busy || authOperation) return;
    const space = w,
      environment = env(),
      id = val("relayTokenId");
    const opts = resolve(a, [
      w.globals,
      c?.variable,
      environment?.values || w.scratch,
    ]);
    const remote = action === "revoke",
      browser = action === "browser";
    try {
      if (remote || browser) checkProfile(opts, environment);
      const endpoint = remote ? opts.revocationUrl : opts.logoutUrl;
      const destination = remote || browser ? new URL(endpoint) : null;
      if (
        !(await ask(
          browser
            ? "Open " +
                destination.origin +
                destination.pathname +
                " with the client ID? Complete sign-out in your browser. This can affect other apps and leaves Requests tokens unchanged."
            : (remote
                ? "Send the tokens and configured client credentials to " +
                  destination.origin +
                  destination.pathname +
                  " for revocation. Verify this address before continuing. "
                : "") +
                "Clear this profile from linked requests and saved drafts in this workspace. History, variables, browser sessions and cookies are kept.",
          browser
            ? "Provider sign-out"
            : remote
              ? "Revoke tokens and sign out"
              : "Sign out locally",
          browser
            ? "Open browser"
            : remote
              ? "Revoke and sign out"
              : "Sign out",
        ))
      )
        return;
      if (busy || authOperation || space !== w || o.auth?.oauth2 !== a) return;
      set("session");
      authOperation = true;
      try {
        if (browser) {
          await api.logout({
            logoutUrl: opts.logoutUrl,
            clientId: opts.clientId,
          });
          toast("Complete sign-out in your browser");
          return;
        }
        if (remote) {
          if (opts.refreshToken) {
            await api.revoke(opts, "refresh_token", space.network);
            const partial = { refreshToken: "", relayRevocationPending: "yes" };
            syncTokens(space, id, partial);
            updateToken(a, partial);
            await api.save(state);
            update();
          }
          if (opts.accessToken) {
            try {
              await api.revoke(opts, "access_token", space.network);
            } catch (e) {
              if (opts.refreshToken)
                throw Error(
                  "Refresh token revoked. Access token revocation not confirmed. " +
                    e.message,
                );
              throw e;
            }
          }
        }
        syncTokens(space, id, null);
        updateToken(a, clearedToken);
        save();
        await api.save(state);
        toast(
          remote
            ? "Revocation accepted. Signed out locally."
            : "Signed out locally",
        );
      } finally {
        set(false);
        authOperation = false;
      }
    } catch (e) {
      error(e);
    }
  }
  async function token(refresh) {
    if (authOperation || busy) return;
    authOperation = true;
    set("token");
    try {
      flag(null);
      const opts = oauthOpts(a, [
        w.globals,
        c?.variable,
        env()?.values || w.scratch,
      ]);
      const required = [
        refresh && opts.refreshUrl ? "refreshUrl" : "accessTokenUrl",
        ...(!refresh && grant.startsWith("authorization_code")
          ? ["authUrl"]
          : []),
      ];
      for (const field of required) {
        if (!/^https?:\/\//i.test(String(opts[field] || "").trim())) {
          flag(field);
          requestAnimationFrame(() =>
            document
              .querySelector('.authPanel [data-key="' + field + '"] input')
              ?.focus(),
          );
          return;
        }
      }
      await getToken(o, c, refresh);
      toast("Token updated");
    } catch (e) {
      error(e);
    } finally {
      authOperation = false;
      set(false);
    }
  }
  return (
    <div className="authPanel" data-auth={type || "inherit"}>
      <div>
        <h4>Auth type</h4>
        <Drop
          aria-label="Auth type"
          value={type || (o.info ? "noauth" : "")}
          onChange={(e) => switchType(e.target.value)}
        >
          {Object.entries(authTypes)
            .filter(([id]) => id || !o.info)
            .map(([id, label]) => (
              <option key={id} value={id}>
                {label}
              </option>
            ))}
          {type && !authTypes[type] && <option value={type}>{type}</option>}
        </Drop>
        <p>
          {describe[type] ||
            (!type && !o.info
              ? "Use the nearest folder or collection with authorization configured."
              : "")}
        </p>
        {type === "jwt" && (
          <div className="jwtHint">
            <ShieldCheck />
            {val("algorithm")?.startsWith("HS")
              ? "HMAC · shared secret"
              : "Asymmetric signing · PEM private key"}
          </div>
        )}
        {["jwt", "oauth2"].includes(type) && (
          <div className="authJump">
            {(type === "jwt"
              ? [
                  ["Signing", "algorithm"],
                  ["Payload", "payload"],
                ]
              : [
                  ["Token", "accessToken"],
                  ["Grant", "grant_type"],
                  ["Advanced", "refreshUrl"],
                ]
            ).map(([label, key]) => (
              <button
                key={key}
                onClick={(e) => {
                  const el = e.currentTarget
                    .closest(".authPanel")
                    .querySelector('[data-key="' + key + '"]');
                  el?.scrollIntoView({ block: "nearest" });
                  el?.querySelector(
                    "input,button,[contenteditable=true]",
                  )?.focus({ preventScroll: true });
                }}
              >
                {label}
              </button>
            ))}
          </div>
        )}
      </div>
      <div className="credential" key={type}>
        {type === "oauth2" && (
          <div className="tokenSummary">
            <strong>
              {val("accessToken") ? "Current token" : "No access token"}
            </strong>
            <span
              className={
                val("relayEnvironment") &&
                val("relayEnvironment") !== (env()?.id || "none")
                  ? "pendingRun"
                  : ""
              }
            >
              {val("relayEnvironment") ? "Issued for " : ""}
              {val("relayEnvironment")
                ? val("relayEnvironment") === "none"
                  ? "No environment"
                  : w.envs.find((x) => x.id === val("relayEnvironment"))
                      ?.name || "Removed environment"
                : env()?.name || "No environment"}
            </span>
            {val("expiresAt") && (
              <span
                className={+val("expiresAt") <= Date.now() ? "red" : "green"}
              >
                {+val("expiresAt") <= Date.now() ? "Expired" : "Expires"} ·{" "}
                {new Date(+val("expiresAt")).toLocaleString()}
              </span>
            )}
          </div>
        )}
        {!type || type === "noauth" ? (
          <div className="inherit">
            <ShieldCheck />
            <div>
              <strong>
                {parent && !type
                  ? authTypes[parent.auth.type] || parent.auth.type
                  : "No authorization"}
              </strong>
              <p>
                {parent && !type
                  ? "Inherited from " + name(parent)
                  : "This request will not include an auth helper."}
              </p>
              {!type && path.length > 0 && (
                <button
                  className="outline"
                  onClick={() => {
                    selected = parent || path.at(-1);
                    show("Settings");
                  }}
                >
                  Edit {name(parent || path.at(-1))}
                  <ArrowRight />
                </button>
              )}
            </div>
          </div>
        ) : (
          keys[type]
            ?.filter(
              (k) =>
                !(
                  (["authUrl", "redirect_uri"].includes(k) &&
                    !grant.startsWith("authorization_code")) ||
                  (k === "queryParamKey" &&
                    val("addTokenTo") !== "queryParam") ||
                  (k === "headerPrefix" &&
                    val("addTokenTo")?.startsWith("query")) ||
                  (k === "isSecretBase64Encoded" &&
                    !val("algorithm")?.startsWith("HS")) ||
                  (type === "jwt" &&
                    ((k === "privateKey" &&
                      val("algorithm")?.startsWith("HS")) ||
                      (k === "secret" && !val("algorithm")?.startsWith("HS"))))
                ),
            )
            .map((k) => {
              const change = (v) => {
                if (issue === k) flag(null);
                o.auth[type] ??= [];
                let entry = o.auth[type].find((x) => x.key === k);
                if (!entry) o.auth[type].push((entry = { key: k }));
                entry.value = v;
                if (
                  type === "oauth2" &&
                  k === "refreshToken" &&
                  val("relayTokenId")
                )
                  updateToken(a, { relayTokenId: "" });
                if (type === "oauth2" && k === "accessToken")
                  updateToken(a, {
                    relayRevocationPending: "",
                    expiresAt: "",
                    renewAt: "",
                    relayEnvironment: "",
                    relayTokenId: "",
                    relayBinding: "",
                    refreshToken: "",
                  });
                save();
              };
              const secret =
                /token$|secret|password|privatekey|accesskey/i.test(k) ||
                k === "value";
              return (
                <div className="formrow" data-key={k} key={k}>
                  {type === "oauth2" && k === "grant_type" && (
                    <h4>Request a token</h4>
                  )}
                  {type === "oauth2" && k === "refreshUrl" && (
                    <h4>Advanced settings</h4>
                  )}
                  <span>
                    {type === "jwt"
                      ? {
                          secret: "Signing secret",
                          payload: "Payload · JSON",
                          header: "Custom headers · JSON",
                          privateKey: "Private key · PEM",
                          isSecretBase64Encoded: "Secret is Base64 encoded",
                        }[k] || human(k)
                      : human(k)}
                  </span>
                  {k === "isSecretBase64Encoded" ? (
                    <Switch.Root
                      className="switch"
                      aria-label="Base64 secret"
                      checked={String(val(k)) === "true"}
                      onCheckedChange={change}
                    >
                      <Switch.Thumb />
                    </Switch.Root>
                  ) : choices[k] ? (
                    <Drop
                      aria-label={human(k)}
                      value={val(k) || choices[k][0]}
                      onChange={(e) => change(e.target.value)}
                    >
                      {[...new Set([...choices[k], val(k)])]
                        .filter(Boolean)
                        .map((s) => (
                          <option key={s} value={s}>
                            {{
                              authorization_code: "Authorization Code (PKCE)",
                              client_credentials: "Client Credentials",
                              refresh_token: "Refresh Token",
                              header: "Header",
                              query: "Query params",
                              queryParam: "Query params",
                              queryParams: "Query params",
                              body: "Body",
                            }[s] || s}
                          </option>
                        ))}
                    </Drop>
                  ) : type === "jwt" && ["payload", "header"].includes(k) ? (
                    <Code
                      value={
                        typeof val(k) === "object" ? stringify(val(k)) : val(k)
                      }
                      change={change}
                      height="132px"
                      hint={
                        k === "header"
                          ? '{"kid": "key-id"}'
                          : '{"sub": "{{userId}}"}'
                      }
                      variables={vars(c)}
                    />
                  ) : (
                    <Input
                      aria-invalid={type === "oauth2" && issue === k}
                      label={human(k)}
                      expand={expandValue}
                      multiline={k === "privateKey"}
                      secret={secret}
                      options={vars(c)}
                      createVariable={(key, hidden) =>
                        addVariable(key, hidden, c)
                      }
                      value={val(k)}
                      placeholder={
                        k === "privateKey"
                          ? "PEM or {{privateKey}}"
                          : k === "secret"
                            ? "Signing secret or {{secret}}"
                            : k === "token"
                              ? "Token or {{token}}"
                              : k === "headerPrefix"
                                ? "Bearer"
                                : k === "queryParamKey"
                                  ? "Query parameter name"
                                  : k === "key"
                                    ? "X-API-Key"
                                    : k === "accessTokenUrl"
                                      ? "https://…/oauth/token"
                                      : k === "authUrl"
                                        ? "https://…/authorize"
                                        : k === "username"
                                          ? "Username or {{username}}"
                                          : k === "password"
                                            ? "Password or {{password}}"
                                            : human(k)
                      }
                      change={change}
                    />
                  )}
                  {type === "jwt" &&
                    ["payload", "header"].includes(k) &&
                    typeof val(k) === "string" &&
                    val(k) &&
                    jsonIssue(val(k)) && (
                      <small className="red">{jsonIssue(val(k)).message}</small>
                    )}
                  {type === "oauth2" && issue === k && (
                    <small role="alert" className="red">
                      Enter an HTTP or HTTPS URL or check the active
                      environment.
                    </small>
                  )}
                </div>
              );
            }) || (
            <p>
              This imported auth helper can only be edited in the source JSON.
            </p>
          )
        )}
        {["bearer", "oauth2"].includes(type) && (
          <JwtDetails
            token={
              resolve(a, [w.globals, c?.variable, env()?.values || w.scratch])[
                type === "bearer" ? "token" : "accessToken"
              ]
            }
          />
        )}
        {type === "oauth2" && (
          <>
            <OAuthAdvanced a={a} waiting={waiting} />
            {grant.startsWith("authorization_code") && (
              <p>
                PKCE callback ·{" "}
                {val("redirect_uri") || "http://127.0.0.1:49173/callback"}
              </p>
            )}
            {profiles.length > 0 && (
              <div className="bar">
                <Drop
                  aria-label="Saved tokens"
                  value={val("relayTokenId") || ""}
                  onChange={(e) => {
                    const t = profiles.find((v) => v.id === e.target.value);
                    if (t) {
                      updateToken(a, t.patch);
                      save();
                    }
                  }}
                >
                  <option value="" disabled>
                    Saved tokens
                  </option>
                  {profiles.map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.label + " · " + new Date(t.time).toLocaleString()}
                    </option>
                  ))}
                </Drop>
              </div>
            )}
            {val("relayRevocationPending") && (
              <p>
                Access token revocation pending. Retry revocation or sign out
                locally.
              </p>
            )}

            <div className="bar">
              <button
                className="primary"
                disabled={!!waiting || busy}
                onClick={() => token(false)}
              >
                {waiting === "token" ? "Connecting…" : "Get token"}
              </button>
              <button
                disabled={!!waiting || busy || !val("refreshToken")}
                onClick={() => token(true)}
              >
                Refresh token
              </button>
              <button
                disabled={
                  !!waiting ||
                  busy ||
                  !(val("accessToken") || val("refreshToken"))
                }
                onClick={() => {
                  updateToken(a, clearedToken);
                  save();
                }}
              >
                Clear tokens
              </button>
              {waiting === "token" && (
                <button onClick={() => api.cancelToken()}>
                  Cancel authorization
                </button>
              )}
            </div>
            <div className="bar">
              <button
                disabled={
                  busy ||
                  !!waiting ||
                  !(
                    val("accessToken") ||
                    val("refreshToken") ||
                    val("relayTokenId")
                  )
                }
                onClick={() => endSession("local")}
              >
                Sign out locally
              </button>
              <button
                disabled={
                  busy ||
                  !!waiting ||
                  !val("revocationUrl") ||
                  !(val("accessToken") || val("refreshToken"))
                }
                onClick={() => endSession("revoke")}
              >
                Revoke tokens
              </button>
              <button
                disabled={busy || !!waiting || !val("logoutUrl")}
                onClick={() => endSession("browser")}
              >
                Sign out of SSO
              </button>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
function Attachment({ o }) {
  return (
    <div className="bar">
      {o.type === "file" && field(o, "key", "Field name")}
      <button
        onClick={async () => {
          const src = await api.file();
          if (src) {
            o.src = src;
            save();
          }
        }}
      >
        <Upload />
        {String(o.src || "Choose file")
          .split("/")
          .pop()}
      </button>
    </div>
  );
}
function scopeDict(c) {
  return new Map(
    [w.globals, c?.variable, env()?.values || w.scratch]
      .flat()
      .filter((x) => x?.key && !x.disabled)
      .map((x) => [x.key, x]),
  );
}
function ScopeInspector({ collection }) {
  const [query, filter] = useState("");
  const request = hit()?.item.request;
  const refs = new Set(
    Array.from(
      JSON.stringify(request || {}).matchAll(/{{([^{}]+)}}/g),
      (m) => m[1],
    ),
  );
  const issues = new Map();
  const [active, toggle] = useState(false);
  const dict = scopeDict(collection);
  for (const key of refs) {
    const problem = explain("{{" + key + "}}", dict).problem;
    if (problem) issues.set(key, problem);
  }
  return (
    <details onToggle={(e) => toggle(e.currentTarget.open)}>
      <summary>
        Variable inspector · {dict.size} active
        {issues.size > 0 && " · " + issues.size + " unresolved"}
      </summary>
      {active && (
        <>
          {[...issues].map(([key, problem]) => {
            const missing = problem.startsWith("Missing ")
              ? problem.slice(8)
              : key;
            const row = dict.get(missing);
            return (
              <div key={key} className="bar">
                <code>{"{{" + key + "}}"}</code>
                <span>{problem}</span>
                <button
                  onClick={() =>
                    addVariable(
                      missing,
                      row?.type === "secret",
                      collection,
                      row
                        ? {
                            row,
                            scope: collection?.variable?.includes(row)
                              ? "Collection"
                              : w.globals.includes(row)
                                ? "Globals"
                                : "Environment",
                          }
                        : undefined,
                    )
                  }
                >
                  {row ? "Edit" : "Create"} {missing}
                </button>
              </div>
            );
          })}
          <input
            type="search"
            aria-label="Filter variables"
            value={query}
            onChange={(e) => filter(e.target.value)}
            placeholder="Filter variables by name"
          />
        </>
      )}
      {active && (
        <table>
          <thead>
            <tr>
              <th>Variable</th>
              <th>Scope</th>
              <th>Value</th>
            </tr>
          </thead>
          <tbody>
            {[
              ["Environment", env()?.values || w.scratch],
              ["Collection", collection?.variable],
              ["Global", w.globals],
            ].flatMap(([scope, rows]) =>
              (rows || [])
                .filter(
                  (r) =>
                    r.key && r.key.toLowerCase().includes(query.toLowerCase()),
                )
                .map((r, i) => {
                  const res = explain("{{" + r.key + "}}", dict);
                  return (
                    <tr key={scope + i}>
                      <td>
                        <button
                          onClick={() =>
                            addVariable(
                              r.key,
                              r.type === "secret",
                              collection,
                              { row: r, scope },
                            )
                          }
                        >
                          {r.key}
                        </button>
                      </td>
                      <td>
                        {scope}
                        {r.disabled
                          ? " · disabled"
                          : dict.get(r.key) !== r
                            ? " · overridden"
                            : ""}
                      </td>
                      <td>
                        {dict.get(r.key) !== r
                          ? "—"
                          : res.problem || (res.masked ? "••••••" : res.value)}
                      </td>
                    </tr>
                  );
                }),
            )}
          </tbody>
        </table>
      )}
    </details>
  );
}
function VariableTools({ rows, collection }) {
  const [key, choose] = useState(""),
    [next, change] = useState(""),
    [other, compareTo] = useState(""),
    [visible, toggle] = useState(false);
  const roots = collection ? [collection] : w.collections;
  const references =
    visible && key
      ? roots.flatMap((root) =>
          [root, ...flatten(root).map((t) => t.item)].filter(
            (node) =>
              usages(
                {
                  auth: node.auth,
                  event: node.event,
                  request: node.request,
                  variable: node.variable,
                },
                key,
              ).length,
          ),
        )
      : [];
  const peer = w.envs.find((x) => x.id === other);
  async function rename() {
    const target = next.trim();
    if (!target || /[{}]/.test(target) || rows.some((x) => x.key === target))
      return error(Error("Choose an unused variable name"));
    if (
      !(await ask(
        "Rename " +
          key +
          " and update literal references across " +
          references.length +
          " items? Other environments with this name and computed script references are unchanged. Save the updated request drafts to include them in runners.",
        "Rename variable",
        "Rename",
      ))
    )
      return;
    rows.find((x) => x.key === key).key = target;
    for (const node of references) {
      remember(node);
      usages(
        {
          auth: node.auth,
          event: node.event,
          request: node.request,
          variable: node.variable,
        },
        key,
        target,
      );
      track(node);
    }
    usages(rows, key, target);
    choose(target);
    change("");
    save();
  }
  return (
    <details onToggle={(e) => toggle(e.currentTarget.open)}>
      <summary>References, rename and environment comparison</summary>
      <div className="bar">
        <Drop
          aria-label="Find variable"
          value={key}
          onChange={(e) => choose(e.target.value)}
        >
          <option value="">Select variable</option>
          {rows
            .filter((x) => x.key)
            .map((x, i) => (
              <option key={i} value={x.key}>
                {x.key}
              </option>
            ))}
        </Drop>
        <input
          placeholder="New variable name"
          value={next}
          onChange={(e) => change(e.target.value)}
        />
        <button
          disabled={!next || !rows.some((r) => r.key === key)}
          onClick={rename}
        >
          Rename references
        </button>
      </div>
      {key && (
        <p>
          {references.length} matching items · {references.map(name).join(", ")}
        </p>
      )}
      <Drop
        aria-label="Compare environment"
        value={other}
        onChange={(e) => compareTo(e.target.value)}
      >
        <option value="">Compare with…</option>
        {w.envs
          .filter((x) => x.values !== rows)
          .map((x) => (
            <option key={x.id} value={x.id}>
              {x.name}
            </option>
          ))}
      </Drop>
      {peer &&
        [...new Set([...rows, ...peer.values].map((x) => x.key))].map((k) => {
          const a = rows.find((x) => x.key === k),
            b = peer.values.find((x) => x.key === k);
          if (a && b && a.value === b.value && !!a.disabled === !!b.disabled)
            return null;
          return (
            <p key={k}>
              {k} ·{" "}
              {!a
                ? "Only in " + peer.name
                : !b
                  ? "Missing in " + peer.name
                  : secretKey(a) || secretKey(b)
                    ? "Secret differs"
                    : String(a.value) + " → " + String(b.value)}
              {a && b && !!a.disabled !== !!b.disabled
                ? " · enabled state changed"
                : ""}
            </p>
          );
        })}
    </details>
  );
}
function DraftHeaders({ item, path }) {
  const [entries, setEntries] = useState([]),
    [shown, toggle] = useState(false);
  const request = item.request;
  const fingerprint = JSON.stringify([
    request,
    item.protocolProfileBehavior,
    item.relay,
    w.env,
  ]);
  React.useEffect(() => {
    if (!shown) return;
    let cancelled = false;
    async function load() {
      try {
        const req = structuredClone(request);
        req.auth ??= path
          .slice()
          .reverse()
          .find((x) => x.auth)?.auth;
        const dict = scopeDict(path[0]);
        req.url = explain(urlString(req.url), dict).value;
        if (req.body?.mode === "raw")
          req.body.raw = explain(req.body.raw, dict).value;
        const values = await api.previewHeaders({
          request: req,
          cookies: w.cookies,
          profile: {
            ...item.protocolProfileBehavior,
            disableCookies:
              item.relay?.cookies === false ||
              item.protocolProfileBehavior?.disableCookies,
          },
        });
        if (!cancelled) setEntries(values);
      } catch {
        if (!cancelled)
          setEntries([
            {
              key: "Preview unavailable",
              value: "Review URL and authorization",
            },
          ]);
      }
    }
    load();
    return () => {
      cancelled = true;
    };
  }, [shown, fingerprint]);
  return (
    <details onToggle={(e) => toggle(e.currentTarget.open)}>
      <summary>Preview generated values</summary>
      {entries.map((h, i) => (
        <div className="bar" key={i}>
          <strong>{h.key}</strong>
          <code>{h.value}</code>
        </div>
      ))}
    </details>
  );
}
function RawEditor(props) {
  const ref = React.useRef();
  const issue = React.useMemo(
    () => (props.language === "json" ? jsonIssue(props.value) : null),
    [props.language, props.value],
  );
  return (
    <>
      {issue && (
        <button
          type="button"
          className="jsonIssue"
          onClick={() => {
            const view = ref.current;
            if (!view) return;
            const at = Math.min(issue.index, view.state.doc.length);
            view.dispatch({
              selection: {
                anchor: at,
                head: Math.min(at + 1, view.state.doc.length),
              },
              scrollIntoView: true,
            });
            view.focus();
          }}
        >
          <CircleAlert />
          <strong>Invalid JSON</strong>
          {issue.message}
          <i className="grow" />
          Go to error <ArrowRight />
        </button>
      )}
      <Code viewRef={ref} {...props} />
    </>
  );
}
function Editor({ item, path }) {
  const r = item.request,
    u = urlString(r.url);
  let query = r.url?.query;
  const params = () => {
    if (!query) {
      const q = u.split("#")[0].split("?").slice(1).join("?");
      query = q
        ? q.split("&").map((v) => {
            const [key, ...rest] = v.split("=");
            return { key, value: rest.join("=") };
          })
        : [];
    }
    return query;
  };
  if (panel === "Settings") {
    const opts = (item.relay ??= {});
    return (
      <>
        <div className="bar">
          <h4>HTTP version</h4>
          {pick(opts, "protocol", [
            { id: "", name: "Automatic" },
            "http1",
            "http2",
          ])}
          <h4>Maximum redirects</h4>
          {field(opts, "maxRedirects", "10", "number")}
        </div>
        <h4>URL and redirects</h4>
        {[
          "disableUrlEncoding",
          "followOriginalHttpMethod",
          "removeRefererHeaderOnRedirect",
        ].map((k, i) => (
          <label className="option" key={k}>
            <input
              type="checkbox"
              checked={!!item.protocolProfileBehavior?.[k]}
              onChange={(e) => {
                (item.protocolProfileBehavior ??= {})[k] = e.target.checked;
                save();
              }}
            />
            {
              [
                "Disable automatic URL encoding",
                "Keep original method on redirect",
                "Remove generated Referer on redirect",
              ][i]
            }
          </label>
        ))}
        <h4>Request timeout (ms)</h4>
        {field(opts, "timeout", "60000", "number")}
        {["verify", "redirect", "cookies"].map((k, i) => (
          <label className="option" key={k}>
            <input
              type="checkbox"
              checked={opts[k] !== false}
              onChange={() => {
                opts[k] = opts[k] === false;
                save();
              }}
            />
            {
              [
                "Verify TLS certificates",
                "Follow redirects",
                "Enable cookie jar",
              ][i]
            }
          </label>
        ))}
      </>
    );
  }
  if (panel === "Params")
    return (
      <>
        <h4 className="queryHeading">
          Query parameters{" "}
          <span>{params().filter((x) => x.key && !x.disabled).length}</span>
        </h4>
        <Pairs
          rows={params()}
          on={() => {
            const s = params()
              .filter((x) => !x.disabled && x.key)
              .map((x) => x.key + "=" + x.value)
              .join("&");
            r.url = {
              ...(typeof r.url === "object" ? r.url : {}),
              raw:
                u.split(/[?#]/)[0] +
                (s ? "?" + s : "") +
                (u.includes("#") ? "#" + u.split("#").slice(1).join("#") : ""),
              query: params(),
              variable: r.url.variable,
            };
            save();
          }}
        />
        {r.url?.variable?.length > 0 && (
          <>
            <h4>Path variables</h4>
            <Pairs rows={r.url.variable} />
          </>
        )}
        <ScopeInspector collection={path[0]} />
      </>
    );
  if (panel === "Authorization") return <Auth o={r} c={path[0]} path={path} />;
  if (panel === "Headers") {
    const sent = responses.get(item.id)?.hops?.at(-1)?.request?.headers || [];
    const helper =
      r.auth ||
      path
        .slice()
        .reverse()
        .find((x) => x.auth)?.auth;
    const implicitAuth =
      helper &&
      helper.type !== "noauth" &&
      (helper[helper.type] || []).every(
        (x) => !["query", "queryParams", "queryParam"].includes(x.value),
      );
    const auto = sent.filter(
      (h) =>
        !(r.header || []).some(
          (x) => !x.disabled && x.key.toLowerCase() === h.key.toLowerCase(),
        ),
    );
    return (
      <>
        <Pairs headers rows={(r.header ??= [])} />
        {implicitAuth &&
          r.header.some(
            (h) => !h.disabled && h.key.toLowerCase() === "authorization",
          ) && (
            <p className="red">
              A manual Authorization header and an auth helper are both active.
              Review before sending.
            </p>
          )}
        {implicitAuth && (
          <p>
            Authorization helper · {authTypes[helper.type] || helper.type} ·
            value hidden
          </p>
        )}
        <details className="generatedHeaders">
          <summary>Automatic headers · before sending</summary>
          <DraftHeaders item={item} path={path} />
          <p>
            Expected helpers before scripts. Explicit headers take priority.
            Inspect Headers after sending for actual values.
          </p>
          {[
            "postman-token",
            "cache-control",
            "user-agent",
            "accept",
            "content-type",
            "content-length",
            "accept-encoding",
            "connection",
          ].map((k) => {
            const manual = r.header.filter(
              (h) => !h.disabled && h.key.toLowerCase() === k,
            );
            return (
              <label
                key={k}
                className="option systemHeader"
                title={
                  manual.length
                    ? "Your enabled header takes precedence. Disable it to restore automatic handling."
                    : {
                        "content-length":
                          "Calculated from body bytes. Scripts can change this value.",
                        "content-type": "Selected by the body format.",
                        "user-agent": "Identifies the HTTP client.",
                        accept: "Response media types accepted.",
                        "accept-encoding":
                          "Response compression formats supported.",
                        connection: "Controls HTTP connection reuse.",
                        "cache-control": "Controls caching.",
                        "postman-token":
                          "Request identifier generated by the runtime.",
                      }[k]
                }
              >
                <input
                  type="checkbox"
                  disabled={!!manual.length}
                  checked={
                    !item.protocolProfileBehavior?.disabledSystemHeaders?.[k]
                  }
                  onChange={(e) => {
                    ((item.protocolProfileBehavior ??=
                      {}).disabledSystemHeaders ??= {})[k] = !e.target.checked;
                    save();
                  }}
                />
                {k} ·{" "}
                {manual.length
                  ? "manual override"
                  : k === "content-length"
                    ? r.body?.mode === "raw" && !r.body.raw?.includes("{{")
                      ? new TextEncoder().encode(r.body.raw || "").length +
                        " bytes before scripts"
                      : "calculated on send"
                    : k === "content-type"
                      ? r.body?.mode || "depends on body"
                      : "runtime default"}
              </label>
            );
          })}
        </details>
        {[
          ...new Set(
            r.header
              .filter((h) => !h.disabled && h.key)
              .map((h) => h.key.toLowerCase()),
          ),
        ].map(
          (k) =>
            r.header.filter((h) => !h.disabled && h.key.toLowerCase() === k)
              .length > 1 && (
              <p key={k}>
                Repeated header · {k}. Verify the values before sending.
              </p>
            ),
        )}
        {!!auto.length && (
          <details className="generatedHeaders">
            <summary>Additional headers from last send · {auto.length}</summary>
            <p>
              These values reflect the last exchange, including auth, scripts
              and redirects.
            </p>
            {auto.map((h, i) => {
              const hidden =
                /token|cookie|secret|key|auth|password|signature/i.test(h.key);
              return (
                <div key={i} className="bar">
                  <strong>{h.key}</strong>
                  <code>{hidden ? "••••••" : h.value}</code>
                  <i className="grow" />
                  {!hidden &&
                    !/^(host|connection|transfer-encoding|content-length)$/i.test(
                      h.key,
                    ) && (
                      <button
                        onClick={() => {
                          r.header.push({ key: h.key, value: h.value });
                          save();
                        }}
                      >
                        Add to headers
                      </button>
                    )}
                </div>
              );
            })}
          </details>
        )}
      </>
    );
  }
  if (panel === "Scripts") return <Scripts o={item} />;
  const b = r.body || {},
    m = b.mode || "";
  const language = b.options?.raw?.language || detectRaw(b.raw);
  const automatic = b.options?.raw?.relayAuto || !b.options?.raw?.language;
  return (
    <>
      <div className="bar">
        {["", "raw", "urlencoded", "formdata", "file"].map((v, i) => (
          <button
            key={i}
            className={m === v ? "on" : ""}
            onClick={() => {
              r.body = v
                ? {
                    ...b,
                    mode: v,
                    [v]: b[v] ?? (v === "raw" ? "" : v === "file" ? {} : []),
                    ...(v === "raw" && automatic
                      ? { options: rawOptions(b) }
                      : {}),
                  }
                : undefined;
              save();
            }}
          >
            {["None", "Raw", "x-www-form-urlencoded", "form-data", "Binary"][i]}
          </button>
        ))}
        {m === "raw" && (
          <>
            <Drop
              aria-label="Body language"
              value={automatic ? "auto" : language}
              display={
                automatic
                  ? "Auto · " + language.toUpperCase()
                  : language.toUpperCase()
              }
              onChange={(e) => {
                b.options = rawOptions(b, e.target.value);
                save();
              }}
            >
              <option value="auto">Auto-detect</option>
              {["text", "json", "xml", "html", "javascript"].map((v) => (
                <option key={v}>{v}</option>
              ))}
            </Drop>
            <small>
              UTF-8 · {size(new TextEncoder().encode(b.raw || "").length)}
            </small>
            <button
              className="beautify"
              onClick={() => {
                b.raw = pretty(b.raw);
                save();
              }}
            >
              Beautify
            </button>
          </>
        )}
      </div>
      {m === "file" ? (
        <Attachment o={b.file} />
      ) : m === "raw" ? (
        <RawEditor
          language={language}
          value={b.raw || ""}
          change={(v) => {
            b.raw = b.raw?.includes("\r\n") ? v.replace(/\r?\n/g, "\r\n") : v;
            if (automatic) b.options = rawOptions(b);
            save();
          }}
          variables={vars()}
        />
      ) : Array.isArray(b[m]) ? (
        <Pairs form={m === "formdata"} rows={b[m]} />
      ) : (
        <p>{m ? "Unsupported body mode: " + m : "This request has no body."}</p>
      )}
    </>
  );
}
function beginRunner(c, folder = c) {
  if (c?.standalone) return beginRunner(w.collections[0]);
  run = {
    id: uid(),
    name: name(folder) + " run",
    folderId: folder === c ? "" : folder.id,
    collection: c.id,
    env: w.env || "",
    order: flatten(saved(folder))
      .filter((x) => x.item.request)
      .map((x) => x.item.id),
    iterations: 1,
    delay: 0,
    stop: false,
    persist: true,
  };
  show("Runner");
}
let running,
  records = [],
  compare = [],
  compareData = [],
  compareView = "Response";
api.onPlayback((phase) => {
  if (!busy || !running?.runner) return;
  running.phase = phase;
  paused = phase === "paused";
  update();
});
api.listen((row) => {
  const { group, c, environment, label } = running;
  const quietSecrets = running.sanitize;
  if (row.logs?.length) row.logs = row.logs.map(quietSecrets);
  if (row.scriptStack) row.scriptStack = quietSecrets(row.scriptStack);
  row.environment = environment;
  row.collection = name(c);
  responses.delete(row.id);
  responses.set(row.id, row);
  // Bound the in-memory cache. Complete captures stay in encrypted history.
  let budget = 64 * 1024 * 1024;
  for (const [id, entry] of [...responses].reverse()) {
    budget -=
      2 *
      ((entry.body?.length || 0) +
        (entry.binary?.length || 0) +
        (entry.sent?.body?.raw?.length || 0));
    if (budget < 0 && id !== row.id) responses.delete(id);
  }
  const key = uid();
  const snapshot = running.snapshots.get(row.id);
  if (snapshot) {
    sentRequests.set(row, snapshot.request);
    row.variables = capturedVariables(
      snapshot.request,
      row.sent,
      row.url,
      quietSecrets,
    );
  }
  const entry = {
    runner: running.runner,
    attempt: row.attempt || 1,
    id: row.id,
    bytes: row.bytes,
    tests: row.tests.length,
    testOutcomes: row.tests.map((t) => [
      t.name,
      t.skip ? "skipped" : t.pass ? "passed" : "failed",
    ]),
    failures: row.tests.filter((x) => !x.pass && !x.skip).length,
    key,
    group,
    label,
    environment,
    time: row.time,
    code: row.code,
    method: row.method,
    url: running.sanitize(row.url),
    variables: row.variables,
    name: row.name,
    ms: row.ms,
    iteration: row.iteration,
    bad: !!failed(row),
    reason: row.error || row.tests.find((x) => !x.pass && !x.skip)?.error,
    collection: name(c),
  };
  records.push(
    api
      .record(
        key,
        {
          ...row,
          ...(w.noBody || running.omitBodies
            ? {
                body: undefined,
                binary: undefined,
                visualizer: undefined,
                scriptRequests: row.scriptRequests?.map(
                  ({ body, binary, ...rest }) => ({ ...rest, omitted: true }),
                ),
                omitted: true,
              }
            : {}),
          snapshot,
          retryInput:
            entry.bad && running.runner
              ? {
                  collection: running.collection,
                  env: running.env,
                  data:
                    running.retryRows?.get(row.iteration) ??
                    running.dataset?.[row.iteration - 1] ??
                    running.dataset?.at(-1) ??
                    {},
                }
              : undefined,
          environment,
          workspace: w.id,
          collection: name(c),
        },
        entry,
      )
      .then(() => {
        w.history.unshift(entry);
        if (!running.runner || w.history.length % 250 === 0) save();
      })
      .catch(error),
  );
  live.push(entry);
  if (w.active === row.id && !fromHistory) result = row;
  update();
});
async function retryFailed(rows, whole = false) {
  if (!rows.length || busy) return;
  if (whole) rows = [...new Map(rows.map((x) => [x.iteration, x])).values()];
  const details = [];
  for (const x of rows) {
    const row = await api.detail(x.key);
    if (!row?.retryInput)
      throw Error("Original iteration data unavailable for this run");
    details.push({
      id: row.id,
      iteration: row.iteration,
      retryInput: row.retryInput,
    });
  }
  const first = details[0].retryInput;
  if (
    !(await ask(
      whole
        ? "Replay " +
            rows.length +
            " failed iterations with their original data rows and the current runner order? This repeats successful steps and may repeat writes. Iterations: " +
            rows
              .map((x) => x.iteration)
              .slice(0, 20)
              .join(", ") +
            (rows.length > 20 ? "…" : "")
        : "Run " +
            rows.length +
            " failed requests with their original data rows and the currently saved requests, credentials and variables? Earlier steps will not be replayed. Writes may be repeated. Iterations: " +
            [...new Set(rows.map((x) => x.iteration))].slice(0, 20).join(", ") +
            (rows.length > 20 ? "…" : ""),
      whole ? "Retry full iterations" : "Retry failed requests",
      whole ? "Retry iterations" : "Retry failed",
    ))
  )
    return;
  const retry = details.map((x) => ({
    id: x.id,
    all: whole,
    iteration: x.iteration,
    data: x.retryInput.data,
  }));
  await send(
    {
      ...run,
      name: run.name + " · retry",
      order: whole ? run.order : [...new Set(retry.map((x) => x.id))],
      collection: first.collection,
      env: first.env,
      iterations: 1,
      data: undefined,
      types: undefined,
      clear: false,
    },
    retry,
  );
}
async function send(config, retry) {
  if (busy) return;
  if (authOperation) throw Error("Finish authorization before sending.");
  const c = config
    ? w.collections.find((x) => x.id === config.collection)
    : hit()?.path[0];
  if (!c) throw Error("Choose a collection");
  const order = config?.order || [w.active];
  if (!order.length) throw Error("Select at least one request");
  if (config?.env && !w.envs.some((x) => x.id === config.env))
    throw Error("Choose an environment. The saved environment was removed.");
  if (config && runProblem(config)) throw Error(runProblem(config));
  const source = config
    ? saved(c)
    : c.standalone
      ? { ...c, item: c.item.filter((x) => x.id === w.active) }
      : c;
  if (config?.folderId) {
    const folder = flatten(source).find(
      (t) => !t.item.request && t.item.id === config.folderId,
    )?.item;
    if (!folder)
      throw Error("The runner folder is missing. Choose another folder.");
    const allowed = new Set(
      flatten(folder)
        .filter((t) => t.item.request)
        .map((t) => t.item.id),
    );
    if (order.some((id) => !allowed.has(id)))
      throw Error(
        "A request is no longer in this folder. Review the run order.",
      );
  }
  const chosen = subset(source, order);
  for (const { item } of flatten(chosen))
    if (item.request && !urlString(item.request.url))
      throw Error("Enter a request URL");
  const activeEnvironment =
    config?.env !== undefined ? w.envs.find((x) => x.id === config.env) : env();
  const dataset =
    config &&
    convertRows(
      rangeRows(config.data, retry ? "" : config.range),
      config.types,
    );
  const iterations =
    config?.range?.trim() && !retry
      ? dataset.length
      : Number(config?.iterations) || 1;
  const check = (group, data, iterations) =>
    validate(
      group,
      w.globals,
      activeEnvironment?.values || w.scratch,
      data,
      iterations,
    );
  const warnings = retry
    ? retry.flatMap((step) =>
        check(step.all ? chosen : subset(source, [step.id]), [step.data], 1),
      )
    : check(chosen, dataset, config ? iterations : undefined);
  if (
    warnings.length &&
    !(await ask(
      warnings.slice(0, 8).join("\n") + "\n\nSend the original payload anyway?",
      "Check request data",
      "Send anyway",
    ))
  )
    return;
  if (!config) {
    const url = urlString(hit().item.request.url);
    const resolved = resolve(
      [{ key: "url", value: url }],
      [w.globals, c.variable, env()?.values || w.scratch],
    ).url;
    const missing = resolved.match(/{{(?!\$)[^{}]+}}/g);
    if (
      missing &&
      !(await ask(
        "Unresolved before scripts: " + missing.join(", ") + ". Send anyway?",
      ))
    )
      return;
  }
  if (w.blockScripts && scriptSummary(chosen).scripts)
    throw Error(
      "Scripts are blocked in this workspace. Review the collection or change Preferences → Workspace.",
    );
  const sources = flatten(chosen).flatMap((x) => {
    const b = x.item.request?.body;
    return b?.mode === "file"
      ? [b.file?.src]
      : b?.mode === "formdata"
        ? b.formdata.flatMap((p) => p.src)
        : [];
  });
  if (config && !retry) {
    w.runners = w.runners.filter((r) => r.id !== config.id).concat(config);
    save();
  }
  const environment =
    config?.env !== undefined ? w.envs.find((x) => x.id === config.env) : env();
  paused = false;
  if (
    w.protect &&
    production(environment?.name) &&
    flatten(chosen).some(
      (x) =>
        x.item.request &&
        !["GET", "HEAD", "OPTIONS"].includes(x.item.request.method),
    ) &&
    !(await ask("Send changes to " + environment.name + "?"))
  )
    return;
  running = {
    group: uid(),
    sanitize: scrubber([
      w.globals,
      source.variable,
      environment?.values || w.scratch,
      w.vaults?.[c.id]?.values?.map((r) => ({ ...r, type: "secret" })),
      ...[chosen, ...flatten(chosen).map((x) => x.item)].flatMap((x) => {
        const req = x.request || x;
        return [
          req.header,
          ...Object.values(req.auth || {}).filter(Array.isArray),
        ];
      }),
    ]),
    started: Date.now(),
    omitBodies: config?.omitBodies,
    dataset,
    retryRows: retry && new Map(retry.map((x) => [x.iteration, x.data])),
    planned: retry
      ? retry.length * (retry[0].all ? order.length : 1)
      : order.length * iterations,
    env: config?.env || "",
    collection: c.id,
    runner: config?.id,
    label: config?.name || "",
    c: { info: structuredClone(source.info) },
    snapshots: new Map(
      flatten(structuredClone(chosen))
        .filter((t) => t.item.request)
        .map((t) => [t.item.id, t.item]),
    ),
    environment: environment?.name || "No environment",
  };
  live = [];
  records = [];
  notice = "";
  busy = true;
  result = null;
  fromHistory = false;
  resultTab = "Body";
  modal = config ? "Run results" : "";
  update();
  try {
    const renewals = {},
      tokens = (running.tokens = new Map());
    const wire = structuredClone(chosen);
    const sourceOwners = new Map(
      [c, ...flatten(c).map((t) => t.item)].map((x) => [x.id, x]),
    );
    const registered = new Map();
    const library = structuredClone(source);
    const blockedNested = [];
    const selected = new Set(order);
    for (const group of [wire, library])
      for (const { item, path } of flatten(group)) {
        if (!item.request) continue;
        const node = [item, ...path.slice().reverse()].find(
          (x) => (x.request || x).auth,
        );
        const auth = node && (node.request || node).auth;
        if (auth?.type !== "oauth2" || !auth.oauth2) continue;
        const opts = oauthOpts(auth.oauth2, [
          w.globals,
          c.variable,
          environment?.values || w.scratch,
        ]);
        try {
          checkProfile(opts, environment);
          if (opts.relayRevocationPending)
            throw Error(
              "Access token revocation pending. Retry revocation or sign out locally.",
            );
          if (!opts.accessToken?.trim())
            throw Error("OAuth token missing. Get a token in Authorization.");
          if (
            opts.expiresAt &&
            +opts.expiresAt <= Date.now() &&
            opts.autoRefresh === "off"
          )
            throw Error(
              "OAuth token expired. Refresh the token in Authorization.",
            );
        } catch (error) {
          if (group === wire || selected.has(item.id)) throw error;
          blockedNested.push(item.id);
          continue;
        }
        if (!opts.expiresAt || opts.autoRefresh === "off") continue;
        opts.grant_type ||= "client_credentials";
        const owner = sourceOwners.get(node.id);
        if (!owner) continue;
        const target = (config && pending(node.id)?.original) || owner;
        const rows = (target.request || target).auth.oauth2;
        const ref = opts.relayTokenId
          ? "token:" + opts.relayTokenId
          : "node:" + node.id;
        let id = registered.get(ref);
        if (!id) {
          id = uid();
          registered.set(ref, id);
          renewals[id] = opts;
          tokens.set(id, { rows, owner, saved: target !== owner });
        }
        updateToken(auth.oauth2, { id });
      }
    if (config && !retry) {
      (w.interrupted ??= {})[running.group] = {
        group: running.group,
        runner: config.id,
        iterations,
        order: config.order.slice(),
        time: running.started,
      };
      await api.save(state);
    }
    if (running.cancelled) throw Error("Run interrupted");
    const out = await api.run({
      sources: sources.concat(
        w.network?.oauthCA || [],
        (w.network?.certificates || []).flatMap((x) => [x.cert, x.key, x.pfx]),
      ),
      settings: {
        ...w.network,
        ...(config
          ? config.settings
          : chosen.item.length
            ? flatten(chosen).find((x) => x.item.request)?.item.relay
            : {}),
      },
      collection: wire,
      renewals,
      library,
      blockedNested,
      vault: w.vaults?.[c.id],
      packages: w.scriptPackages?.[c.id],
      single: !config,
      env: environment?.values || w.scratch,
      globals: w.globals,
      cookies: config?.clear ? undefined : w.cookies,
      data: dataset,
      retry,
      iterations,
      delay: Number(config?.delay) || 0,
      stop: config?.stop,
      stopNetwork: config?.stopNetwork,
      stopScripts: config?.stopScripts,
      stopTests: config?.stopTests,
      quiet: config?.quiet,
      retryTransient: retry ? 0 : config?.retryTransient,
    });
    if (config && w.interrupted) delete w.interrupted[running.group];
    if (!config?.isolateCookies) w.cookies = out.cookies;
    if (!config || config.persist) {
      if (environment) environment.values = out.env;
      else w.scratch = out.env;
      w.globals = out.globals;
      c.variable = out.variable;
      if (out.vault && w.vaults?.[c.id]) w.vaults[c.id] = out.vault;
    }
  } finally {
    await Promise.all(records);
    if (+w.limit > 0 && w.history.length > +w.limit) {
      const { keep, extra } = trimHistory(w.history, +w.limit);
      w.history = keep;
      api.remove(extra.map((x) => x.key)).catch(error);
    }
    busy = false;
    paused = false;
    baseline();
    save();
  }
}
async function inspectEntry(entry, log = true) {
  const serial = ++detailSerial,
    space = w,
    point = locationNow();
  const detail = await api.detail(entry.key);
  if (space !== w || serial !== detailSerial) return;
  if (!detail) throw Error("This record is no longer available");
  if (log && (point.group || point.key !== entry.key)) rememberVisit(point);
  focusedKey = entry.key;
  view = "split";
  const original = tree().find((x) => x.item.id === entry.id)?.item;
  if (original) open(original, false);
  result = detail;
  result.group = entry.group;
  result.runner = entry.runner;
  resultTab = "Body";
  fromHistory = true;
  modal = "";
  update();
}
function testSummary(entry) {
  const passed =
    entry.testOutcomes?.filter(([, outcome]) => outcome === "passed").length ??
    entry.tests - entry.failures;
  return (
    <span
      className={
        entry.failures ? "red" : passed === entry.tests ? "green" : "pendingRun"
      }
    >
      {passed}/{entry.tests}
    </span>
  );
}
function Entries({ entries }) {
  return entries.map((x) => (
    <div
      className={
        "record " + (fromHistory && focusedKey === x.key ? "selected" : "")
      }
      key={x.key}
    >
      {section === "History" && !modal && (
        <input
          title="Select for comparison"
          type="checkbox"
          checked={compare.includes(x.key)}
          onChange={() => {
            compare = compare.includes(x.key)
              ? compare.filter((k) => k !== x.key)
              : [...compare.slice(-1), x.key];
            update();
          }}
        />
      )}
      <button
        className="entry"
        disabled={busy}
        onClick={() => inspectEntry(x).catch(error)}
        onContextMenu={(e) => {
          if (!busy) menu(e, { record: x });
        }}
        title={redact(x.url)}
      >
        <div className="bar">
          <Method m={x.method} />
          <strong>
            {x.favorite ? "★ " : ""}
            {x.name}
          </strong>
          <b
            className={
              !x.code || x.code >= 400
                ? "red"
                : x.code >= 300
                  ? "pendingRun"
                  : "green"
            }
          >
            {x.code || "Error"}
          </b>
        </div>
        <div className="truncate">{redact(x.url)}</div>
        {x.environment && <small className="truncate">{x.environment}</small>}
        {(x.tags || x.note) && (
          <small>{[x.tags, x.note].filter(Boolean).join(" · ")}</small>
        )}
        <small>
          {new Date(x.time).toLocaleTimeString()} · {x.ms ?? "–"} ms ·{" "}
          {size(x.bytes)}
          {x.tests ? <> · {testSummary(x)} tests</> : ""}
        </small>
        {x.label && (
          <small>
            {x.label} · Iteration {x.iteration}
            {x.attempt > 1 ? " · Attempt " + x.attempt : ""}
          </small>
        )}
      </button>
    </div>
  ));
}
function EditableCell({ value, masked, label, change }) {
  const [edit, set] = useState(false);
  const text =
    typeof value === "object" ? JSON.stringify(value) : String(value ?? "");
  if (edit)
    return (
      <input
        autoFocus
        aria-label={label}
        defaultValue={text}
        onBlur={(e) => {
          if (e.target.value !== text) change(e.target.value);
          set(false);
        }}
        onKeyDown={(e) => {
          if (e.key === "Enter") e.target.blur();
          if (e.key === "Escape") {
            e.stopPropagation();
            e.target.value = text;
            e.target.blur();
          }
        }}
      />
    );
  return (
    <button
      aria-label={"Edit " + label}
      disabled={masked}
      onClick={() => set(true)}
    >
      {masked ? "••••••" : text || "—"}
    </button>
  );
}
function StepPreview({ node, nodes }) {
  const previewRef = React.useRef();
  React.useLayoutEffect(() => {
    previewRef.current?.scrollIntoView({ block: "nearest" });
  }, [node]);
  const previous = run.order.indexOf(node.item.id);
  const earlier = run.order.slice(0, Math.max(0, previous)).flatMap((id) => {
    const x = nodes.get(id);
    return x ? [x.item, ...x.path] : [];
  });
  const outputs = scriptOutputs([...new Set(earlier)]);

  const [n, set] = useState(1);
  const environment =
    run.env !== undefined ? w.envs.find((x) => x.id === run.env) : env();
  let data = [],
    issue = "";
  try {
    data = convertRows(rangeRows(run.data, run.range), run.types) || [];
  } catch (e) {
    issue = e.message;
  }
  const count = Math.max(
    1,
    run.range?.trim() ? data.length : Number(run.iterations) || 1,
  );
  const pos = Math.min(n, count);
  const p = requestPreview(
    node,
    w.globals,
    environment?.values || w.scratch,
    data[pos - 1] ?? data.at(-1),
    w.vaults?.[run.collection]?.values,
  );
  const warnings = [
    issue,
    ...p.issues.filter(
      (v) => !v.startsWith("Missing ") || !outputs.has(v.slice(8)),
    ),
  ].filter(Boolean);
  const pairs = ([k, v], i) => (
    <div className="pairLine" key={i}>
      <code>{k}</code>
      <span>{v}</span>
    </div>
  );
  let params = [];
  try {
    params = [...new URL(p.url).searchParams];
  } catch {
    warnings.push("Check the URL after resolving variables");
  }
  return (
    <div ref={previewRef} className="stepPreview">
      <div className="bar">
        <strong>Request preview</strong>
        <i className="grow" />
        Iteration
        <input
          type="number"
          aria-label="Preview iteration"
          min="1"
          max={count}
          value={pos}
          onChange={(e) =>
            set(Math.max(1, Math.min(count, Math.floor(+e.target.value))))
          }
        />
        of {count}
      </div>
      <div className="previewTitle">
        <Method m={node.item.request.method} />
        <strong>{name(node.item)}</strong>
      </div>
      <code>{p.url}</code>
      <p>
        Auth · {p.auth}
        {p.inherited && " inherited from " + p.inherited}
      </p>
      {warnings.length ? (
        <div className="red">{warnings.join(" · ")}</div>
      ) : (
        <small>No static errors found</small>
      )}
      <p>
        Scripts and generated values run on send. Earlier steps may change these
        values.
      </p>
      {params.length > 0 && (
        <>
          <b>Query parameters</b>
          {params.map(pairs)}
        </>
      )}
      {!!p.variables.length && (
        <>
          <b>Variables</b>
          {p.variables.map((x) => (
            <div
              className="pairLine"
              key={x.key}
              data-state={outputs.has(x.key) ? "script" : x.scope}
            >
              <code>{x.key}</code>
              <span>{outputs.has(x.key) ? "May change on send" : x.value}</span>
              <small>{outputs.has(x.key) ? "Earlier script" : x.scope}</small>
            </div>
          ))}
        </>
      )}
      {!!p.headers.length && (
        <>
          <b>Headers</b>
          {p.headers.map(pairs)}
        </>
      )}
      {p.body && (
        <>
          <b>Body</b>
          <pre>{p.body}</pre>
        </>
      )}
    </div>
  );
}
function DataHeading({ label, index, children }) {
  const key = "layout:data:" + index;
  const [width, setWidth] = useState(
    () => Number(localStorage.getItem(key)) || 158,
  );
  return (
    <th style={{ minWidth: width, maxWidth: width, width }}>
      {children}
      <ColumnGrip
        label={label}
        onResize={(d) =>
          setWidth((w) => {
            const n = d === null ? 158 : Math.max(112, Math.min(640, w + d));
            localStorage.setItem(key, n);
            return n;
          })
        }
      />
    </th>
  );
}
function Runner() {
  const [detailId, setDetailId] = useState("");
  const c = w.collections.find((x) => x.id === run.collection);
  const source = React.useMemo(() => (c ? saved(c) : null), [c]);
  const folders = React.useMemo(
    () => (source ? flatten(source).filter((t) => !t.item.request) : []),
    [source],
  );
  const scope = run.folderId
    ? folders.find((t) => t.item.id === run.folderId)?.item
    : source;
  const list = React.useMemo(
    () =>
      scope
        ? flatten(scope)
            .filter((t) => t.item.request)
            .map((t) => t.item)
        : [],
    [scope],
  );
  const byId = React.useMemo(() => new Map(list.map((t) => [t.id, t])), [list]);
  const nodes = React.useMemo(
    () => new Map((source ? flatten(source) : []).map((t) => [t.item.id, t])),
    [source],
  );
  const orderIndex = new Map(run.order.map((id, i) => [id, i]));
  const rows = run.data || [],
    columns = React.useMemo(
      () => [...new Set(rows.flatMap((r) => Object.keys(r)))],
      [run.data],
    );
  const [maxSteps, showSteps] = useState(150);
  const [page, setPage] = useState(0),
    [jump, setJump] = useState("");
  const large = runnerFull;
  const preview = React.useRef(null);
  const perPage = Math.min(
    250,
    Math.max(10, Math.floor(4000 / Math.max(1, columns.length))),
  );
  const [rowQuery, search] = useState("");
  const indexes = React.useMemo(() => rows.map((_, i) => i), [rows.length]);
  const matches = React.useMemo(() => {
    const q = rowQuery.trim().toLowerCase();
    if (!q) return indexes;
    const keys = columns.filter(
      (k) => !/pass|secret|token|key|cookie|authorization/i.test(k),
    );
    return indexes.filter((i) =>
      keys.some((k) =>
        String(rows[i][k] ?? "")
          .toLowerCase()
          .includes(q),
      ),
    );
  }, [run.data, rowQuery, indexes, columns]);
  const chosen = React.useMemo(() => {
    try {
      return new Set(run.range?.trim() ? rangeRows(indexes, run.range) : []);
    } catch {
      return null;
    }
  }, [indexes, run.range]);
  function pickRows(ids, on) {
    const next = new Set(chosen);
    for (const i of ids) on ? next.add(i) : next.delete(i);
    run.range = [...next].map((i) => i + 1).join(",");
    update();
  }
  const offset =
    Math.min(page, Math.max(0, Math.ceil(matches.length / perPage) - 1)) *
    perPage;
  const visible = matches.slice(offset, offset + perPage);
  const last = Math.max(0, Math.ceil(matches.length / perPage) - 1);
  function go(index, original = false) {
    if (original) search("");
    const list = original ? indexes : matches;
    const pos = Math.max(0, Math.min(list.length - 1, index));
    const row = list[pos];
    setPage(Math.floor(pos / perPage));
    setJump("");
    requestAnimationFrame(() => {
      const target = preview.current?.querySelector('[data-row="' + row + '"]');
      if (!target) return;
      const area = preview.current;
      area.scrollTop +=
        target.getBoundingClientRect().top -
        area.getBoundingClientRect().top -
        area.querySelector("thead").offsetHeight;
      target.animate(
        [{ background: "var(--sel)" }, { background: "transparent" }],
        { duration: 1200 },
      );
    });
  }
  const [mask, hide] = useState(true);
  const [query, filterList] = useState("");
  const invalid = run.order.filter((id) => !byId.has(id));
  const visibleSteps = [
    ...run.order.map((id) => byId.get(id)).filter(Boolean),
    ...list.filter((x) => !orderIndex.has(x.id)),
  ].filter((x) => name(x).toLowerCase().includes(query.toLowerCase()));

  const [fileIssue, setIssue] = useState("");
  const conversion = React.useMemo(() => {
    try {
      convertRows(rangeRows(run.data, run.range), run.types);
      return "";
    } catch (e) {
      return e.message;
    }
  }, [run.data, run.types, run.range]);
  const problem =
    fileIssue ||
    conversion ||
    (run.folderId && !scope ? "Select an available folder." : runProblem(run));
  const reading = React.useRef(0);
  async function file(f) {
    if (!f) return;
    const target = run;
    const generation = ++reading.current;
    setIssue("Reading data…");
    let data;
    try {
      data = parseRows(await readUtf8(f), f.name);
    } catch (e) {
      if (reading.current === generation) setIssue(e.message);
      return;
    }
    if (run !== target || reading.current !== generation) return;
    setIssue("");
    notice = "";
    setPage(0);
    setJump("");
    if (preview.current) preview.current.scrollTop = 0;
    hide(true);
    search("");
    Object.assign(run, {
      data,
      types: {},
      file: f.name,
      iterations: data.length,
      range: "",
    });
    update();
  }
  return (
    <>
      <div
        className={"runnerLayout" + (nodes.has(detailId) ? " inspecting" : "")}
      >
        <section className="runConfig">
          <h4>Configuration</h4>
          <Production
            environment={
              run.env === undefined
                ? env()
                : w.envs.find((x) => x.id === run.env)
            }
          />

          <label>Name {field(run, "name")}</label>
          <div>
            Collection{" "}
            {pick(
              run,
              "collection",
              w.collections.map((x) => ({ id: x.id, name: name(x) })),
              () => {
                run.folderId = "";
                run.order = flatten(
                  saved(w.collections.find((x) => x.id === run.collection)),
                )
                  .filter((x) => x.item.request)
                  .map((x) => x.item.id);
                update();
              },
            )}
          </div>
          {(folders.length > 0 || run.folderId) && (
            <div>
              Folder
              <Drop
                aria-label="Runner folder"
                value={run.folderId || ""}
                onChange={(e) => {
                  const id = e.target.value;
                  if (id === (run.folderId || "")) return;
                  const target = id
                    ? folders.find((t) => t.item.id === id)?.item
                    : source;
                  if (!target) return;
                  run.folderId = id;
                  run.order = flatten(target)
                    .filter((t) => t.item.request)
                    .map((t) => t.item.id);
                  filterList("");
                  update();
                }}
              >
                <option value="">All folders</option>
                {run.folderId && !scope && (
                  <option disabled value={run.folderId}>
                    Missing folder
                  </option>
                )}
                {folders.map((t) => (
                  <option key={t.item.id} value={t.item.id}>
                    {[...t.path.slice(1), t.item].map(name).join(" / ")}
                  </option>
                ))}
              </Drop>
            </div>
          )}
          <div>
            Environment{" "}
            {pick(
              run,
              "env",
              [
                { id: "", name: "No environment" },
                ...w.envs.map((x) => ({ ...x, name: environmentLabel(w, x) })),
              ],
              update,
            )}
          </div>
          <div className="bar">
            {!run.range?.trim() && (
              <label>Iterations {field(run, "iterations", "", "number")}</label>
            )}
            <label>Delay (ms) {field(run, "delay", "", "number")}</label>
          </div>
          <details>
            <summary>Run options</summary>
            <div className="retrySetting">
              <strong>Retry after run</strong>
              <small>
                HTTP 502, 503 or 504 · GET and HEAD requests without scripts
                only.
              </small>
              {pick(
                run,
                "retryTransient",
                [
                  { id: "", name: "Off" },
                  { id: "1", name: "Once" },
                  { id: "2", name: "Twice" },
                  { id: "3", name: "3 times" },
                ],
                update,
              )}
            </div>
            {["stop", "persist", "clear"].map((k, i) => (
              <label className="option" key={k}>
                <input
                  type="checkbox"
                  checked={!!run[k]}
                  onChange={() => {
                    run[k] = !run[k];
                    if (k === "stop")
                      for (const key of [
                        "stopNetwork",
                        "stopScripts",
                        "stopTests",
                      ])
                        delete run[key];
                    update();
                  }}
                />
                {
                  [
                    "Stop on test or network error",
                    "Persist variable changes",
                    "Start without cookies",
                  ][i]
                }
              </label>
            ))}

            {Object.entries({
              isolateCookies: "Discard cookie changes after run",
              omitBodies: "Omit response bodies from history",
              quiet: "Disable console logs",
              stopTests: "Stop on failed assertion",
              stopNetwork: "Stop on network error",
              stopScripts: "Stop on script error",
            }).map(([k, label]) => (
              <label className="option" key={k}>
                <input
                  type="checkbox"
                  checked={run[k] ?? (k.startsWith("stop") && !!run.stop)}
                  onChange={(e) => {
                    run[k] = e.target.checked;
                    update();
                  }}
                />
                {label}
              </label>
            ))}
            {run.data?.length > 0 && (
              <label>
                Selected rows · overrides iterations
                <input
                  aria-label="Selected rows"
                  value={run.range || ""}
                  placeholder="All rows or 1, 4-7, 10"
                  onChange={(e) => {
                    run.range = e.target.value;
                    update();
                  }}
                />
              </label>
            )}
          </details>
          <h4>
            Iteration data{" "}
            {chosen?.size ? (
              <span className="runCount">{chosen.size} selected · rows</span>
            ) : (
              ""
            )}
          </h4>
          <div className="bar">
            <label className="button">
              <Upload /> Select CSV or JSON
              <input
                hidden
                type="file"
                accept=".json,.csv"
                onChange={(e) => {
                  file(e.target.files[0]).catch((err) => setIssue(err.message));
                  e.target.value = "";
                }}
              />
            </label>
            {!!fileIssue && (
              <button
                onClick={() => {
                  reading.current++;
                  setIssue("");
                }}
              >
                Cancel file change
              </button>
            )}
            {run.file && (
              <>
                {run.file} · {rows.length} rows{" "}
                {icon(X, "Remove file", () => {
                  reading.current++;
                  setIssue("");
                  delete run.data;
                  delete run.types;
                  delete run.file;
                  run.iterations = 1;
                  run.range = "";
                  update();
                })}
              </>
            )}
          </div>
        </section>
        <section className="order">
          {!!rows.length && (
            <div className="bar">
              <input
                type="search"
                aria-label="Search data rows"
                placeholder="Search rows"
                value={rowQuery}
                onChange={(e) => {
                  search(e.target.value);
                  setPage(0);
                }}
              />
              <button
                disabled={!matches.length || !chosen}
                onClick={() => pickRows(matches, true)}
              >
                Select {rowQuery ? "matches" : "all"}
              </button>
              <button
                disabled={!run.range}
                onClick={() => {
                  run.range = "";
                  update();
                }}
              >
                Clear selection
              </button>
              <small>
                {!chosen ? (
                  "Invalid range"
                ) : chosen.size ? (
                  <span className="runCount">
                    {chosen.size} selected · rows
                  </span>
                ) : (
                  "No selection · using iterations"
                )}
              </small>
            </div>
          )}
          {!!rows.length && (
            <div className="bar">
              <h4>Data preview · {rows.length} rows</h4>
              <span className="rowCount">
                {matches.length ? offset + 1 : 0}–
                {Math.min(matches.length, offset + perPage)} of {matches.length}
              </span>
              {last > 0 && (
                <>
                  <button
                    aria-label="Previous rows"
                    disabled={!page}
                    onClick={() => go(offset - perPage)}
                  >
                    <ChevronLeft />
                  </button>
                  <button
                    aria-label="Next rows"
                    disabled={page >= last}
                    onClick={() => go(offset + perPage)}
                  >
                    <ChevronRight />
                  </button>
                </>
              )}
              <form
                className="jumpRow"
                onSubmit={(e) => {
                  e.preventDefault();
                  if (jump) go(Number(jump) - 1, true);
                }}
              >
                <input
                  aria-label="Go to row"
                  type="number"
                  min="1"
                  max={rows.length}
                  placeholder="Row #"
                  value={jump}
                  onChange={(e) => setJump(e.target.value)}
                />
                <button disabled={!jump}>Go</button>
              </form>
              {icon(
                large ? Shrink : Expand,
                large ? "Shrink preview" : "Expand preview",
                () => {
                  runnerFull = !large;
                  update();
                },
              )}
              <i className="grow" />
              {icon(mask ? Eye : EyeOff, "Toggle sensitive columns", () =>
                hide(!mask),
              )}
            </div>
          )}
          {!!rows.length && (
            <div
              ref={preview}
              className={"preview dataGrid" + (large ? " enlarged" : "")}
            >
              <table>
                <thead>
                  <tr>
                    <th scope="col">
                      <input
                        type="checkbox"
                        aria-label="Select page"
                        disabled={!chosen || !visible.length}
                        checked={
                          !!visible.length &&
                          visible.every((i) => chosen?.has(i))
                        }
                        onChange={(e) => pickRows(visible, e.target.checked)}
                      />{" "}
                      #
                    </th>
                    {columns.map((k, index) => (
                      <DataHeading label={k} index={index} key={k}>
                        {k}
                        <Drop
                          aria-label={"Type for " + k}
                          value={run.types?.[k] || "Original"}
                          onChange={(e) => {
                            run.types = { ...run.types, [k]: e.target.value };
                            update();
                          }}
                        >
                          {[
                            "Original",
                            "Text",
                            "Number",
                            "Boolean",
                            "JSON",
                          ].map((type) => (
                            <option key={type}>{type}</option>
                          ))}
                        </Drop>
                      </DataHeading>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {visible.map((i) => {
                    const r = rows[i];
                    return (
                      <tr key={i} data-row={i}>
                        <th scope="row">
                          <input
                            type="checkbox"
                            aria-label={"Select row " + (i + 1)}
                            disabled={!chosen}
                            checked={!!chosen?.has(i)}
                            onChange={(e) => pickRows([i], e.target.checked)}
                          />
                          {i + 1}
                        </th>
                        {columns.map((k) => (
                          <td key={k}>
                            <EditableCell
                              key={run.file + "-" + i + "-" + k}
                              value={r[k]}
                              masked={
                                mask &&
                                /pass|secret|token|key|cookie|authorization/i.test(
                                  k,
                                )
                              }
                              label={k + " row " + (i + 1)}
                              change={(v) => {
                                run.data = rows.slice();
                                run.data[i] = { ...r, [k]: v };
                                update();
                              }}
                            />
                          </td>
                        ))}
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
          {!!invalid.length && (
            <button
              className="red"
              onClick={() => {
                run.order = run.order.filter((id) => !invalid.includes(id));
                update();
              }}
            >
              Remove {invalid.length} missing steps
            </button>
          )}
          <div className="bar">
            <h4>
              Run order{" "}
              <span className="runCount">
                {run.order.length} selected · requests
              </span>
            </h4>
            <i className="grow" />
            <button
              onClick={() => {
                run.order = list.map((x) => x.id);
                update();
              }}
            >
              Select all
            </button>
            <button
              onClick={() => {
                run.order = [];
                update();
              }}
            >
              Clear
            </button>
          </div>
          {list.length > 6 && (
            <input
              placeholder="Find a request"
              value={query}
              onChange={(e) => filterList(e.target.value)}
            />
          )}
          {!list.length && (
            <p>
              No requests in this collection. Select a different collection or
              add a request first.
            </p>
          )}
          {visibleSteps.slice(0, maxSteps).map((x) => {
            const i = orderIndex.get(x.id);
            return (
              <React.Fragment key={x.id}>
                <div
                  className="bar step"
                  data-preview={detailId === x.id}
                  key={x.id}
                  draggable={!!run.order[i]}
                  onDragStart={() => (dragging = i)}
                  onDragOver={(e) => e.preventDefault()}
                  onDrop={() => {
                    if (typeof dragging === "number" && run.order[i]) {
                      run.order.splice(i, 0, ...run.order.splice(dragging, 1));
                      dragging = null;
                      update();
                    }
                  }}
                >
                  <GripVertical />
                  <input
                    type="checkbox"
                    checked={orderIndex.has(x.id)}
                    onChange={() => {
                      run.order = run.order.includes(x.id)
                        ? run.order.filter((v) => v !== x.id)
                        : run.order.concat(x.id);
                      update();
                    }}
                  />
                  <Method m={x.request.method} />
                  <div
                    className="stepName"
                    title={"Preview " + name(x)}
                    onClick={() => setDetailId(detailId === x.id ? "" : x.id)}
                  >
                    <strong>{name(x)}</strong>
                    <small>{redact(urlString(x.request.url))}</small>
                  </div>
                  <button
                    className="previewToggle"
                    aria-expanded={detailId === x.id}
                    aria-label={"Preview " + name(x)}
                    onClick={() => setDetailId(detailId === x.id ? "" : x.id)}
                  >
                    Preview
                  </button>
                  {[-1, 1].map((d, j) => (
                    <button
                      key={d}
                      aria-label={(j ? "Move down " : "Move up ") + name(x)}
                      disabled={!run.order[i] || !run.order[i + d]}
                      onClick={() => {
                        run.order.splice(i + d, 0, ...run.order.splice(i, 1));
                        update();
                      }}
                    >
                      {j ? <ArrowDown /> : <ArrowUp />}
                    </button>
                  ))}
                </div>
              </React.Fragment>
            );
          })}
          {visibleSteps.length > maxSteps && (
            <button onClick={() => showSteps(maxSteps + 150)}>
              Show more requests ({visibleSteps.length - maxSteps} remaining)
            </button>
          )}
        </section>
        {nodes.has(detailId) && (
          <StepPreview
            key={detailId}
            node={nodes.get(detailId)}
            nodes={nodes}
          />
        )}
      </div>
      <footer>
        {problem ? (
          <small className="red" role="alert">
            {problem}
          </small>
        ) : (
          <small>
            {run.order.length *
              (run.range?.trim()
                ? conversion
                  ? 0
                  : rangeRows(run.data, run.range).length
                : run.iterations) || 0}{" "}
            planned requests
            {c && flatten(c).some((t) => pending(t.item.id)) && (
              <span
                className="pendingRun"
                title="Save pending edits before running to include them."
              >
                {" "}
                · Unsaved edits excluded
              </span>
            )}
          </small>
        )}
        <i className="grow" />
        <button
          disabled={!!problem || !!invalid.length}
          aria-label="Save runner"
          onClick={() => {
            w.runners = w.runners.filter((x) => x.id !== run.id).concat(run);
            select("Runners");
            modal = "";
            save();
          }}
        >
          Save runner
        </button>
        <button
          className="primary"
          disabled={!!problem || !!invalid.length}
          onClick={() => send(run).catch(error)}
        >
          <Play /> {run.folderId ? "Run folder" : "Run collection"}
        </button>
      </footer>
    </>
  );
}
function openEnvironment(id) {
  selected = w.envs.find((x) => x.id === id) || {
    name: "Globals",
    values: w.globals,
  };
  show("Variables");
}
function LocalColor({ id, folder = false }) {
  const kind = folder ? "folder" : "environment";
  const store = folder ? "folderColors" : "envColors";
  const key = folder ? JSON.stringify([w.id, id]) : id;
  const choices = {
    None: "",
    Blue: "#468fed",
    Teal: "#1ca599",
    Green: "#51ad55",
    Amber: "#db921f",
    Red: "#e35960",
    Rose: "#d65a99",
    Violet: "#9569dd",
  };
  return (
    <div
      className="envPalette"
      role="group"
      aria-label={"Local " + kind + " color"}
    >
      <span>Color</span>
      {Object.entries(choices).map(([name, value]) => (
        <button
          key={name}
          title={name}
          aria-label={name + " " + kind + " color"}
          aria-pressed={(state[store]?.[key] || "") === value}
          style={{ "--swatch": value || "transparent" }}
          onClick={() => {
            state[store] ??= {};
            if (value) state[store][key] = value;
            else delete state[store][key];
            save();
          }}
        >
          {!value && <X />}
        </button>
      ))}
      <small>Only on this device</small>
    </div>
  );
}
function Env() {
  if (busy) return <span>{env()?.name || "No environment"}</span>;
  return (
    <Drop
      aria-label="Active environment"
      colors={state.envColors}
      inspectOption={openEnvironment}
      display={env()?.name}
      value={w.env || ""}
      onChange={(e) => {
        w.env = e.target.value;
        save();
      }}
    >
      {[{ id: "", name: "No environment" }, ...w.envs].map((x) => (
        <option key={x.id} value={x.id}>
          {environmentLabel(w, x)}
        </option>
      ))}
    </Drop>
  );
}
function move(source, target, before = false) {
  if (
    !source ||
    source === target ||
    flatten(source).some((x) => x.item === target)
  )
    return;
  const origin =
    tree()
      .find((x) => x.item === source)
      ?.path.at(-1)?.item || w.collections;
  const dest = before
    ? tree()
        .find((x) => x.item === target)
        ?.path.at(-1)?.item || w.collections
    : target.item;
  if (!dest || !!source.info !== (dest === w.collections)) return;
  origin.splice(origin.indexOf(source), 1);
  dest.splice(before ? dest.indexOf(target) : dest.length, 0, source);
  if (!before) w.collapsed[target.id] = false;
  dragging = null;
  save();
}
function menu(e, x, tab = false) {
  e.preventDefault();
  e.stopPropagation();
  contextMenu = {
    x,
    left: Math.min(innerWidth - 224, e.clientX),
    top: Math.min(innerHeight - (!x.request && !x.info ? 420 : 350), e.clientY),
    tab,
  };
  update();
}
async function removeRunner(x) {
  if (await ask("Delete runner?")) {
    w.runners = w.runners.filter((r) => r !== x);
    w.favoriteRuns = w.favoriteRuns?.filter((id) => id !== x.id);
    save();
  }
}
function Context() {
  React.useLayoutEffect(() => {
    if (!contextMenu) return;
    const previous = document.activeElement;
    const menu = document.querySelector(".popover.context");
    const box = menu?.getBoundingClientRect();
    if (!box) return;
    menu.style.top =
      Math.max(4, Math.min(box.top, innerHeight - box.height - 6)) + "px";
    menu.style.left =
      Math.max(4, Math.min(box.left, innerWidth - box.width - 6)) + "px";
    menu.querySelector("button")?.focus({ preventScroll: true });
    return () => {
      if (
        document.activeElement === document.body ||
        menu.contains(document.activeElement)
      )
        previous?.focus?.({ preventScroll: true });
    };
  }, [contextMenu]);
  if (!contextMenu) return null;
  const { x, left, top, tab } = contextMenu,
    parent = tree()
      .find((v) => v.item === x)
      ?.path.at(-1);
  function action(I, label, fn) {
    return (
      <button
        onClick={() => {
          contextMenu = null;
          fn();
          save();
        }}
      >
        <I />
        {label}
      </button>
    );
  }
  return (
    <div
      className="backdrop"
      onMouseDown={() => {
        contextMenu = null;
        update();
      }}
    >
      <div
        className="popover context"
        onKeyDown={(e) => {
          const items = [
              ...e.currentTarget.querySelectorAll("button:not(:disabled)"),
            ],
            i = items.indexOf(e.target);
          if (e.key === "Escape") {
            e.preventDefault();
            e.stopPropagation();
            contextMenu = null;
            update();
            return;
          }
          const target = {
            ArrowDown: (i + 1) % items.length,
            ArrowUp: (i + items.length - 1) % items.length,
            Home: 0,
            End: items.length - 1,
          }[e.key];
          if (target !== undefined) {
            e.preventDefault();
            items[target]?.focus();
          }
        }}
        style={{ left, top: Math.max(5, top) }}
        onMouseDown={(e) => e.stopPropagation()}
      >
        {x.runnerArea ? (
          action(Play, "Create runner", () => beginRunner(w.collections[0]))
        ) : x.savedRunner ? (
          <>
            {action(Play, "Edit runner", () => {
              run = structuredClone(x.savedRunner);
              show("Runner");
            })}
            {action(
              Star,
              w.favoriteRuns?.includes(x.savedRunner.id)
                ? "Remove favorite"
                : "Add to favorites",
              () => {
                w.favoriteRuns = toggle(w.favoriteRuns, x.savedRunner.id);
              },
            )}
            {action(Copy, "Duplicate runner", () => {
              run = {
                ...structuredClone(x.savedRunner),
                id: uid(),
                name: x.savedRunner.name + " copy",
              };
              show("Runner");
            })}
            {action(Trash2, "Delete runner", () => removeRunner(x.savedRunner))}
          </>
        ) : x.record ? (
          <>
            {action(History, "Inspect sent request", () =>
              inspectEntry(x.record).catch(error),
            )}
            {action(Copy, "Copy sent as cURL", () =>
              api.detail(x.record.key).then(copySentCurl).catch(error),
            )}
            {action(RefreshCw, "Duplicate sent request", () =>
              api.detail(x.record.key).then(replaySent).catch(error),
            )}
            {action(Trash2, "Delete result", () => erase([x.record]))}
          </>
        ) : x.blank ? (
          <>
            {action(FilePlus2, "New standalone request", standaloneRequest)}
            {action(FolderPlus, "New collection", () => show("New collection"))}
          </>
        ) : (
          <>
            {tab && (
              <>
                {action(
                  Pin,
                  w.pinned?.includes(x.id) ? "Unpin tab" : "Pin tab",
                  () => {
                    w.pinned = toggle(w.pinned, x.id);
                    w.tabs.sort(
                      (a, b) =>
                        Number(w.pinned.includes(b)) -
                        Number(w.pinned.includes(a)),
                    );
                  },
                )}
                {action(X, "Close other tabs", async () => {
                  const others = w.tabs.filter(
                    (id) => id !== x.id && !w.pinned?.includes(id),
                  );
                  open(x);
                  for (const id of others) {
                    if (!w.tabs.includes(id)) continue;
                    await closeTab(id);
                    if (w.tabs.includes(id)) break;
                  }
                })}
              </>
            )}
            {!x.request && (
              <>
                {!x.info && <LocalColor id={x.id} folder />}
                {action(FilePlus2, "Add request", () => create(x))}
                {action(FolderPlus, "New folder", () => {
                  selected = x;
                  show("New folder");
                })}
                {action(
                  Play,
                  x.info ? "Run collection" : "Create folder runner",
                  () =>
                    beginRunner(
                      x.info ? x : tree().find((v) => v.item === x).path[0],
                      x,
                    ),
                )}
              </>
            )}
            {action(
              Settings2,
              x.request ? "Request settings" : "Edit settings",
              () => {
                selected = x;
                show("Settings");
              },
            )}
            {x.request && action(Save, "Save as…", () => saveAs(x))}
            {action(
              Star,
              w.stars?.includes(x.id) ? "Remove favorite" : "Add to favorites",
              () => (w.stars = toggle(w.stars, x.id)),
            )}
            {action(Copy, "Duplicate", () => {
              const copy = structuredClone(x);
              for (const n of [copy, ...flatten(copy).map((v) => v.item)])
                n.id = uid();
              (copy.info || copy).name = name(x) + " copy";
              (parent?.item || w.collections).push(copy);
              if (copy.request) open(copy);
            })}
            {x.request &&
              action(History, "Request history", () => {
                select("History");
                filters = { id: x.id };
              })}
            {x.info &&
              action(Download, "Export collection", () =>
                download(saved(x), name(x) + ".postman_collection.json"),
              )}
            {action(Trash2, "Move to trash", () => trash(x))}
          </>
        )}
      </div>
    </div>
  );
}
function trash(x) {
  const parent = tree()
    .find((v) => v.item === x)
    ?.path.at(-1);
  const list = parent?.item || w.collections;
  (w.trash ??= []).unshift({ x, parent: parent?.id });
  list.splice(list.indexOf(x), 1);
  if (!w.collections.length) w.collections.push(collection("My collection"));
  w.tabs = w.tabs.filter((id) => tree().some((y) => y.item.id === id));
  if (!hit()) {
    w.active = w.tabs[0];
    result = responses.get(w.active);
  }
  show("");
  save();
  toast("Moved to trash");
}
function toggle(arr = [], id) {
  return arr.includes(id) ? arr.filter((x) => x !== id) : arr.concat(id);
}
function showExample(x, v) {
  open(x);
  result = {
    id: x.id,
    method: v.originalRequest?.method || x.request.method,
    url: urlString(v.originalRequest?.url || x.request.url),
    code: v.code,
    status: v.status,
    body: v.body || "",
    binary: v._relayBinary,
    ms: v.responseTime,
    time:
      typeof v._relayTime === "number" &&
      Number.isFinite(new Date(v._relayTime).getTime())
        ? v._relayTime
        : undefined,
    bytes: v._relayBytes ?? new TextEncoder().encode(v.body || "").byteLength,
    headers: v.header || [],
    sent: v.originalRequest,
    tests: [],
    logs: [],
    example: v.name,
  };
  fromHistory = false;
  resultTab = "Body";
  show("");
}
function Tree({ o, depth = 0 }) {
  const [examples, toggleExamples] = useState(false);
  const folder = !o.request,
    closed = w.collapsed[o.id],
    children = o.item || [];
  const match = (x) =>
    !search ||
    [name(x), urlString(x.request?.url)]
      .join(" ")
      .toLowerCase()
      .includes(search.toLowerCase());
  if (!match(o) && !flatten(o).some((x) => match(x.item))) return null;
  return (
    <>
      <div
        className={"tree bar " + (w.active === o.id ? "chosen" : "")}
        style={{ paddingLeft: 7 + depth * 14 }}
        draggable
        onDragStart={() => (dragging = o)}
        onDragOver={(e) => {
          e.preventDefault();
          e.currentTarget.classList.add("over");
        }}
        onDragLeave={(e) => e.currentTarget.classList.remove("over")}
        onDragEnd={() => (dragging = null)}
        onDrop={(e) => {
          e.preventDefault();
          e.currentTarget.classList.remove("over");
          move(dragging, o, !folder || !!dragging?.info || e.shiftKey);
        }}
        onContextMenu={(e) => menu(e, o)}
      >
        {!folder && !!o.response?.length && (
          <button
            className="exampleToggle"
            aria-label={"Saved responses for " + name(o)}
            aria-expanded={examples}
            onClick={() => toggleExamples(!examples)}
          >
            {examples ? <ChevronDown /> : <ChevronRight />}
          </button>
        )}
        <button
          className="node"
          title={name(o)}
          onClick={() => {
            if (!folder) return open(o);
            w.collapsed[o.id] = !closed;
            save();
          }}
        >
          {folder ? (
            <>
              {closed ? <ChevronRight /> : <ChevronDown />}
              {o.info ? (
                <Layers />
              ) : (
                React.createElement(closed ? Folder : FolderOpen, {
                  style: {
                    color: state.folderColors?.[JSON.stringify([w.id, o.id])],
                  },
                })
              )}
            </>
          ) : (
            <Method m={o.request.method} />
          )}
          <span>{name(o)}</span>
          {pending(o.id) && <i className="unsaved" title="Unsaved changes" />}
          {w.stars?.includes(o.id) && <Star />}
        </button>
        {folder && icon(Plus, "Add request", () => create(o))}
        {icon(Ellipsis, "Options", (e) => menu(e, o))}
      </div>
      {examples &&
        !folder &&
        o.response?.map((v, i) => (
          <button
            className="wide savedLine"
            style={{ paddingLeft: 34 + depth * 14 }}
            key={i}
            onClick={() => showExample(o, v)}
          >
            <small>{v.code}</small> {v.name}
          </button>
        ))}
      {(!closed || search) &&
        children.map((child) => (
          <Tree key={child.id} o={child} depth={depth + 1} />
        ))}
    </>
  );
}
const day = (t) =>
  new Date(t - new Date(t).getTimezoneOffset() * 60000)
    .toISOString()
    .slice(0, 10);
let historyLimit = 100;
function Side() {
  React.useLayoutEffect(() => {
    const list = document.querySelector("aside>.scroll");
    if (!list) return;
    const key = "scroll:" + w.id + ":" + section;
    list.scrollTop = Number(localStorage.getItem(key)) || 0;
    const store = () => localStorage.setItem(key, String(list.scrollTop));
    list.addEventListener("scroll", store);
    return () => list.removeEventListener("scroll", store);
  }, [w.id, section]);
  const [expanded, expand] = useState(false);
  const [bodyMatch, found] = useState(null),
    [scanning, scan] = useState(false);
  const term = filters.content?.trim().toLowerCase();
  React.useEffect(() => {
    let stopped = false;
    if (!term) {
      found(null);
      scan(false);
      return;
    }
    scan(true);
    const timer = setTimeout(async () => {
      try {
        const keys = new Set();
        for (let i = 0; i < w.history.length && !stopped; i += 2) {
          const entries = w.history.slice(i, i + 2);
          const rows = await Promise.all(entries.map((v) => api.detail(v.key)));
          rows.forEach((v, j) => {
            if (
              v &&
              (v.body?.toLowerCase().includes(term) ||
                JSON.stringify([v.headers, v.sent?.header])
                  .toLowerCase()
                  .includes(term) ||
                JSON.stringify(v.sent?.body || {})
                  .toLowerCase()
                  .includes(term))
            )
              keys.add(entries[j].key);
          });
        }
        if (!stopped) found(keys);
      } catch (e) {
        error(e);
      } finally {
        if (!stopped) scan(false);
      }
    }, 350);
    return () => {
      stopped = true;
      clearTimeout(timer);
    };
  }, [term, w.id, w.history.length]);
  const hist =
    section !== "History"
      ? []
      : w.history.filter(
          (x) =>
            (!filter ||
              (filter === "Favorites"
                ? x.favorite
                : filter === "Errors"
                  ? x.bad
                  : filter === x.method)) &&
            (!term || (!scanning && bodyMatch?.has(x.key))) &&
            (!filters.code || String(x.code || "Error") === filters.code) &&
            (!filters.id || filters.id === x.id) &&
            (!filters.environment || filters.environment === x.environment) &&
            (!filters.collection || filters.collection === x.collection) &&
            (!filters.start || day(x.time) >= filters.start) &&
            (!filters.end || day(x.time) <= filters.end) &&
            (!search ||
              [
                x.name,
                x.method,
                x.code,
                x.url,
                x.environment,
                x.collection,
                x.label,
                x.note,
                x.tags,
                new Date(x.time).toLocaleDateString(),
              ]
                .join(" ")
                .toLowerCase()
                .includes(search.toLowerCase())),
        );
  const groups = Object.groupBy(hist.slice(0, historyLimit), (x) =>
    day(x.time),
  );
  const matches = (x) => name(x).toLowerCase().includes(search.toLowerCase());
  const restore = React.useRef(
    section === "History" ? historyViews.get(w)?.top : 0,
  );
  React.useLayoutEffect(() => {
    if (restore.current && hist.length && !scanning) {
      const list = document.querySelector("aside>.scroll");
      if (list) list.scrollTop = restore.current;
      restore.current = 0;
    }
  }, [hist.length, scanning]);
  return (
    <aside
      data-space={w.id}
      onContextMenu={(e) => {
        if (section === "Runners" && !e.target.closest("button,input,.tree"))
          return menu(e, { runnerArea: true });
        if (
          section === "Collections" &&
          !e.target.closest("button,input,.tree")
        )
          menu(e, { blank: true });
      }}
    >
      <div className="bar heading">
        <strong>{section}</strong>
        {section === "History" ? (
          <>
            {icon(Filter, "Filters", () => expand(!expanded))}
            {icon(Trash2, "Delete filtered history", () => erase(hist))}
          </>
        ) : (
          icon(Plus, "New " + section, () => {
            if (section === "Runners") return beginRunner(w.collections[0]);
            show(
              section === "Collections" ? "New collection" : "New environment",
            );
          })
        )}
      </div>
      <div className="search">
        <Search />
        <input
          placeholder={"Filter " + section.toLowerCase()}
          value={search}
          onChange={(e) => {
            search = e.target.value;
            update();
          }}
        />
        {search &&
          icon(X, "Clear search", () => {
            search = "";
            update();
          })}
      </div>
      {section === "History" && (
        <>
          {expanded && (
            <div className="filters">
              {pick(
                filters,
                "environment",
                [
                  { id: "", name: "All environments" },
                  ...new Set(w.history.map((x) => x.environment)),
                ],
                update,
              )}
              {pick(
                filters,
                "collection",
                [
                  { id: "", name: "All collections" },
                  ...new Set(w.history.map((x) => x.collection)),
                ],
                update,
              )}
              {pick(
                filters,
                "code",
                [
                  { id: "", name: "All status codes" },
                  ...new Set(w.history.map((x) => String(x.code || "Error"))),
                ],
                update,
              )}
              <Input
                placeholder="Search request and response bodies"
                label="Body filter"
                value={filters.content}
                change={(v) => {
                  filters.content = v;
                  update();
                }}
              />
              {["start", "end"].map((k, i) => (
                <DateField
                  key={k}
                  label={i ? "To" : "From"}
                  value={filters[k]}
                  change={(v) => {
                    filters[k] = v;
                    update();
                  }}
                />
              ))}
              {filters.start && filters.end && filters.start > filters.end && (
                <small role="alert" className="red">
                  End date precedes start date.
                </small>
              )}
            </div>
          )}
          <div className="bar tools">
            <Drop
              value={filter}
              onChange={(e) => {
                filter = e.target.value;
                update();
              }}
            >
              <option value="">All methods</option>
              {[
                "Errors",
                "Favorites",
                ...new Set(w.history.map((x) => x.method)),
              ].map((v) => (
                <option key={v}>{v}</option>
              ))}
            </Drop>
            {(Object.values(filters).some(Boolean) || filter || search) &&
              icon(X, "Clear filters", () => {
                filters = {};
                search = "";
                filter = "";
                update();
              })}
            {icon(Download, "Export filtered results", () =>
              exportEntries(hist),
            )}
          </div>
          {scanning ? (
            <p>Searching stored bodies…</p>
          ) : (
            !!hist.length && (
              <div className="stats">
                <span>
                  {hist.length} {hist.length === 1 ? "request" : "requests"}
                </span>
                <span>{hist.filter((x) => x.bad).length} failed</span>
                <span>
                  {Math.round(
                    hist.reduce((n, x) => n + (x.ms || 0), 0) / hist.length,
                  )}{" "}
                  ms avg
                </span>
              </div>
            )
          )}
          <button
            className="outline compare"
            disabled={compare.length !== 2}
            onClick={async () => {
              compareData = await Promise.all(
                compare.map((k) => api.detail(k)),
              );
              show("Compare");
            }}
          >
            Compare ({compare.length}/2)
          </button>
          <button
            className="outline"
            disabled={!hist.length}
            onClick={() => download(stripped(hist), "history-summary.json")}
          >
            Export metadata only
          </button>
        </>
      )}
      <div className="scroll">
        {section === "Collections" && (
          <>
            {w.stars?.length > 0 && (
              <details>
                <summary>Favorites</summary>
                {[...w.collections, ...tree().map((v) => v.item)]
                  .filter((x) => w.stars.includes(x.id) && matches(x))
                  .map((x) => (
                    <button
                      className="wide"
                      key={x.id}
                      onClick={() => {
                        if (x.request) open(x);
                        else {
                          selected = x;
                          show("Settings");
                        }
                      }}
                    >
                      <Star />
                      {name(x)}
                    </button>
                  ))}
              </details>
            )}
            <div className="looseTitle">
              Standalone{" "}
              {icon(FilePlus2, "New standalone request", standaloneRequest)}
            </div>
            {w.standalone?.map((o) => (
              <Tree key={o.id} o={o} />
            ))}
            {w.collections.map((c) => (
              <Tree key={c.id} o={c} />
            ))}
          </>
        )}
        {section === "History" &&
          (!hist.length ? (
            <p>{scanning ? "" : "No matching requests"}</p>
          ) : (
            <>
              {Object.entries(groups).map(([k, entries]) => (
                <details open key={k}>
                  <summary>
                    {k === day(Date.now()) ? "Today" : k} · {entries.length}
                  </summary>
                  <Entries entries={entries} />
                </details>
              ))}
              {hist.length > historyLimit && (
                <button
                  onClick={() => {
                    historyLimit += 100;
                    update();
                  }}
                >
                  Load more
                </button>
              )}
            </>
          ))}
        {section === "Runners" && (
          <>
            {w.runners
              .filter(matches)
              .sort(
                (a, b) =>
                  Number(!!w.favoriteRuns?.includes(b.id)) -
                  Number(!!w.favoriteRuns?.includes(a.id)),
              )
              .map((x) => (
                <div
                  className="bar"
                  key={x.id}
                  onContextMenu={(e) => menu(e, { savedRunner: x })}
                >
                  <button
                    className="wide"
                    title={x.name}
                    onClick={() => {
                      run = structuredClone(x);
                      show("Runner");
                    }}
                  >
                    <Play />
                    {x.name}
                  </button>
                  <button
                    className="icon favoriteRunner"
                    aria-label={"Favorite runner " + x.name}
                    aria-pressed={!!w.favoriteRuns?.includes(x.id)}
                    onClick={() => {
                      w.favoriteRuns = toggle(w.favoriteRuns, x.id);
                      save();
                    }}
                  >
                    <Star
                      fill={
                        w.favoriteRuns?.includes(x.id) ? "currentColor" : "none"
                      }
                    />
                  </button>
                  {icon(Trash2, "Remove runner", () => removeRunner(x))}
                </div>
              ))}
            <button
              className="wide"
              onClick={() => beginRunner(w.collections[0])}
            >
              <Plus />
              Create runner
            </button>
            <Recovery />
            <h4>Recent runs</h4>
            {Object.values(
              Object.groupBy(
                w.history.filter(
                  (x) =>
                    x.label &&
                    x.label.toLowerCase().includes(search.toLowerCase()),
                ),
                (x) => x.group,
              ),
            ).map((entries) => (
              <button
                key={entries[0].group}
                className="entry"
                onClick={() => {
                  live = entries.slice().reverse();
                  run = w.runners.find((x) => x.id === entries[0].runner);
                  show("Run results");
                }}
              >
                {entries[0].label}
                <small>
                  {new Date(entries[0].time).toLocaleString()} ·{" "}
                  {entries.length} requests
                </small>
              </button>
            ))}
          </>
        )}
      </div>
      {section === "Collections" && (
        <button className="wide trash" onClick={() => show("Trash")}>
          <Trash2 />
          Trash {w.trash?.length || ""}
        </button>
      )}
    </aside>
  );
}
async function erase(hist, shouldAsk = true) {
  if (
    !hist.length ||
    (shouldAsk && !(await ask("Delete " + hist.length + " stored results?")))
  )
    return;
  const ids = new Set(hist.map((x) => x.key));
  w.history = w.history.filter((x) => !ids.has(x.key));
  compare = [];
  result = null;
  responses.clear();
  save();
  await api.remove([...ids]);
}
async function exportEntries(hist) {
  const keys = hist.map((x) => x.key);
  return download(async () => {
    const chunks = ["["];
    for (let i = 0; i < keys.length; i++) {
      if (i % 10 === 0) {
        preparing = "Exporting result " + (i + 1) + " of " + keys.length;
        update();
      }
      const row = await api.detail(keys[i]);
      if (!row)
        throw Error(
          "A result is no longer available. Refresh the selection and try again.",
        );
      chunks.push(new Blob([i ? "," : "", JSON.stringify(row)]));
    }
    return new Blob([...chunks, "]"], { type: "application/json" });
  }, "results.json");
}
async function bring(docs) {
  const warnings = [];
  const reserved = new Set(
    [
      ...w.envs.flatMap((e) => e.values),
      ...(w.scratch || []),
      ...w.globals,
    ].map((v) => v.key),
  );
  const unpack = (d) =>
    Array.isArray(d)
      ? d.flatMap(unpack)
      : importDoc(legacy(asCollection(d.collection || d, warnings, reserved)));
  const items = docs.flatMap(unpack);
  if (!items.length) throw Error("No data found");
  for (const entry of items.filter((x) => x.kind === "collections")) {
    const root = entry.value;
    const review = scriptSummary(root);
    if (review.scripts)
      warnings.unshift(
        name(root) +
          " · " +
          review.scripts +
          " scripts" +
          (review.network ? " · contains additional request calls" : "") +
          ". Review before sending.",
      );
    for (const node of [root, ...flatten(root).map((t) => t.item)]) {
      const auth = (node.request || node).auth;
      if (auth && !Object.hasOwn(authTypes, auth.type))
        warnings.push(name(node) + " · unsupported authorization " + auth.type);
      if (
        node.request?.body?.mode === "file" ||
        node.request?.body?.formdata?.some((x) => x.type === "file")
      )
        warnings.push(name(node) + " · choose local files before running");
      if (
        node.event?.some((e) =>
          JSON.stringify(e.script || {}).includes("pm.require("),
        )
      )
        warnings.push(name(node) + " · check local packages");
    }
  }
  if (
    !(await ask(
      items
        .map(
          (x) =>
            name(x.value) +
            " · " +
            (x.kind === "collections"
              ? flatten(x.value).filter((i) => i.item.request).length +
                " requests"
              : x.value.values.length + " variables"),
        )
        .join("\n") +
        "\n\n" +
        (items.some((x) => x.kind === "globals")
          ? "Matching globals will be updated except existing secrets. "
          : "") +
        (warnings.length ? warnings.slice(0, 12).join("\n") + "\n" : "") +
        "Only run collections you trust. Scripts can send requests and read variables.",
      "Review import",
      "Import items",
    ))
  )
    return;
  for (const { kind, value } of items) {
    if (kind === "globals") {
      w.globals = mergeRows(w.globals, value.values);
    } else if (kind === "collections") {
      const match = w.collections.find(
        (x) =>
          (x.info._postman_id &&
            x.info._postman_id === value.info._postman_id) ||
          name(x) === name(value),
      );
      if (
        match &&
        !flatten(match).some((t) => pending(t.item.id)) &&
        (await ask(
          "Update " +
            name(match) +
            " in place? Matching item IDs keep local request settings. Missing items will be removed. Cancel imports a separate copy.",
          "Collection conflict",
          "Update collection",
        ))
      ) {
        const previous = new Map(
          flatten(match).map((t) => [t.item.id, t.item]),
        );
        const used = new Set(
          w.collections
            .filter((v) => v !== match)
            .flatMap((v) => flatten(v).map((t) => t.item.id)),
        );
        if (flatten(value).some((t) => used.has(t.item.id)))
          throw Error("Collection IDs collide with another collection");
        value.id = match.id;
        value.variable = mergeRows(match.variable || [], value.variable || []);
        for (const t of flatten(value)) {
          const old = previous.get(t.item.id);
          if (old?.relay) t.item.relay = old.relay;
        }
        w.collections[w.collections.indexOf(match)] = value;
        const valid = new Set(
          tree()
            .filter((t) => t.item.request)
            .map((t) => t.item.id),
        );
        w.tabs = w.tabs.filter((id) => valid.has(id));
        if (!valid.has(w.active)) w.active = w.tabs[0];
        const first = flatten(value).find((x) => x.item.request);
        if (first) open(first.item);
        continue;
      }
      const existing = new Set(tree().map((x) => x.item.id));
      for (const { item } of flatten(value))
        if (existing.has(item.id) || pending(item.id)) item.id = uid();
      w.collections.push(value);
      const first = flatten(value).find((x) => x.item.request);
      if (first) open(first.item);
      select("Collections");
    } else {
      const old = w.envs.find((x) => x.name === value.name);
      if (
        old &&
        (await ask(
          "Merge into " +
            value.name +
            " and keep existing secrets? Cancel imports a separate environment.",
          "Environment conflict",
          "Merge",
        ))
      ) {
        old.values = mergeRows(old.values, value.values);
        w.env = old.id;
      } else {
        w.envs.push(value);
        w.env = value.id;
      }
    }
  }
  imports.delete(w);
  draft = "";
  modal = "";
  save();
}
const modalIcons = {
  "Full backup": Database,
  Import: ArrowDownToLine,
  Runner: Play,
  "Run results": Activity,
  Settings: Settings2,
  Preferences: SlidersHorizontal,
  Cookies: Cookie,
  Variables: Boxes,
  "Quick search": Search,
  Trash: Trash2,
  Compare: Columns2,
  "Code snippet": CodeXml,
  "Extract variable": Braces,
  "Saved responses": BookOpen,
};
function ModalHeader({ x }) {
  const I = modalIcons[modal] || PlusCircle;
  const heading =
    modal === "Settings"
      ? (x.info ? "Collection" : x.request ? "Request" : "Folder") + " settings"
      : modal === "Variables"
        ? x.id
          ? "Environment variables"
          : "Global variables"
        : modal === "Runner"
          ? "Collection runner"
          : modal === "Import"
            ? "Import to " + w.name
            : modal;
  return (
    <header>
      <I />
      <Dialog.Title asChild>
        <strong title={heading}>{heading}</strong>
      </Dialog.Title>
      {["Runner", "Run results"].includes(modal) &&
        icon(
          runnerFull ? Shrink : Expand,
          runnerFull ? "Exit full screen" : "Enter full screen",
          () => {
            runnerFull = !runnerFull;
            update();
          },
        )}
      {busy && modal === "Run results" ? null : busy ? (
        <button onClick={() => api.cancel()}>
          <Square />
          Stop
        </button>
      ) : (
        icon(X, "Close", () => show(""))
      )}
    </header>
  );
}
let readingImport = false;
async function readImport(f) {
  if (!f.length || readingImport) return;
  readingImport = true;
  update();
  try {
    await bring(
      await Promise.all(
        [...f].map(async (file) => {
          try {
            if (/\.zip$/i.test(file.name)) {
              const { docs, skipped } = zipDocuments(
                new Uint8Array(await file.arrayBuffer()),
              );
              if (
                skipped.length &&
                !(await ask(
                  "Unsupported JSON files will be skipped: " +
                    skipped.slice(0, 8).join(", "),
                  "Archive review",
                  "Continue",
                ))
              )
                return [];
              return docs;
            }
            return parseImportText(await readUtf8(file));
          } catch {
            throw Error(
              "Could not read " +
                file.name +
                ". Select Postman JSON or OpenAPI JSON/YAML.",
            );
          }
        }),
      ),
    );
  } catch (e) {
    error(e);
  } finally {
    readingImport = false;
    update();
  }
}
function ImportPanel({ submit }) {
  const [over, set] = useState(false);
  function files(f) {
    set(false);
    return readImport(f);
  }
  const curl = /^curl\b/i.test(draft.trim());
  return (
    <>
      <label
        tabIndex={0}
        aria-busy={readingImport}
        className={"upload " + (over ? "drag" : "")}
        onKeyDown={(e) => {
          if (e.key === "Enter" || e.key === " ") {
            e.preventDefault();
            e.currentTarget.querySelector("input").click();
          }
        }}
        onDragOver={(e) => {
          e.preventDefault();
          set(true);
        }}
        onDragLeave={() => set(false)}
        onDrop={(e) => {
          e.preventDefault();
          files(e.dataTransfer.files);
        }}
      >
        <Upload />
        <strong>
          Drop Postman or OpenAPI files here or <span>browse</span>
        </strong>
        <small>
          Postman JSON / ZIP · OpenAPI 3.0, 3.1 or Swagger 2.0 in JSON / YAML
        </small>
        <input
          type="file"
          hidden
          multiple
          accept=".json,.zip,.yaml,.yml"
          onChange={(e) => {
            files(e.target.files);
            e.target.value = "";
          }}
        />
      </label>
      <button
        disabled={readingImport}
        onClick={() => show("Full backup", "import")}
      >
        <Database />
        Import full backup
      </button>
      {readingImport && <progress aria-label="Reading import" />}
      <div className="or">or paste JSON, YAML or cURL</div>
      <textarea
        spellCheck={false}
        aria-label="Import text"
        value={draft}
        placeholder="Paste Postman JSON, an OpenAPI definition or a cURL command"
        onChange={(e) => {
          draft = e.target.value;
          update();
        }}
      />
      <footer>
        {draft.trim() && (
          <button
            className="clearDraft"
            onClick={() => {
              draft = "";
              notice = "";
              imports.delete(w);
              update();
              document.querySelector("article textarea")?.focus();
            }}
          >
            Clear draft
          </button>
        )}
        <button onClick={() => show("")}>Cancel</button>
        <button
          disabled={!draft.trim()}
          className="primary"
          onClick={() => (curl ? importCurl(draft) : submit())}
        >
          {curl
            ? "Import cURL"
            : /^(?:openapi|swagger):/m.test(draft)
              ? "Import API"
              : "Import JSON"}
        </button>
      </footer>
    </>
  );
}
function ScriptPackages({ collection }) {
  const list = ((w.scriptPackages ??= {})[collection.id] ??= []);
  const [id, select] = useState(list[0]?.id);
  const active = list.find((x) => x.id === id);
  function add() {
    const row = {
      id: uid(),
      name: list.length
        ? "@local/helpers" + (list.length + 1)
        : "@local/helpers",
      source: "module.exports = { readId: response => response.json().id }",
    };
    list.push(row);
    select(row.id);
    save();
  }
  return (
    <div className="networkInfo">
      <p>
        Local CommonJS modules for this collection. Use trusted code only.
        Packages run in the script sandbox and stay out of collection exports.
      </p>
      <div className="bar">
        {list.length > 0 && (
          <Drop
            aria-label="Script package"
            value={id}
            onChange={(e) => select(e.target.value)}
          >
            {list.map((x) => (
              <option key={x.id} value={x.id}>
                {x.name || "Unnamed module"}
              </option>
            ))}
          </Drop>
        )}
        <button onClick={add}>Add module</button>
      </div>
      {active && (
        <>
          <div className="bar">
            <Input
              label="Module name"
              value={active.name}
              change={(v) => {
                active.name = v;
                save();
              }}
            />
            <label className="option">
              <input
                type="checkbox"
                checked={!active.disabled}
                onChange={() => {
                  active.disabled = !active.disabled;
                  save();
                }}
              />
              Enabled
            </label>
            <button
              onClick={async () => {
                if (
                  await ask(
                    "Remove this module from the collection?",
                    "Remove module",
                    "Remove",
                  )
                ) {
                  list.splice(list.indexOf(active), 1);
                  select(list[0]?.id);
                  save();
                }
              }}
            >
              Remove module
            </button>
          </div>
          <code>
            {"pm.require(" + JSON.stringify(active.name.trim()) + ")"}
          </code>
          <Code
            key={active.id}
            value={active.source}
            change={(v) => {
              active.source = v;
              save();
            }}
            language="javascript"
            height="240px"
          />
          <label>
            Load JavaScript file{" "}
            <input
              type="file"
              accept=".js,.cjs"
              onChange={async (e) => {
                const file = e.target.files[0];
                e.target.value = "";
                if (!file) return;
                try {
                  const text = await readUtf8(file);
                  if (
                    await ask(
                      "Replace the current module with " +
                        file.name +
                        "? Review the code before enabling it.",
                      "Load module",
                      "Load",
                    )
                  ) {
                    active.source = text;
                    active.disabled = true;
                    save();
                  }
                } catch (e) {
                  error(e);
                }
              }}
            />
          </label>
        </>
      )}
    </div>
  );
}
function Vault({ collection }) {
  const vault = ((w.vaults ??= {})[collection.id] ??= {
    values: [],
    scripts: false,
  });
  return (
    <>
      <p>
        Local to this collection. Use <code>{"{{vault:name}}"}</code> in
        requests. Resolved values can appear in history and logs. Collection
        exports omit this vault.
      </p>
      <label className="option">
        <input
          type="checkbox"
          checked={vault.scripts}
          onChange={async () => {
            if (
              !vault.scripts &&
              !(await ask(
                "Scripts in this collection will be able to read, change and send these secrets. Only enable access for trusted collections.",
                "Grant vault access",
                "Allow scripts",
              ))
            )
              return;
            vault.scripts = !vault.scripts;
            save();
          }}
        />
        Allow scripts to use pm.vault
      </label>
      <Pairs rows={vault.values} secret vault add="Add secret" />
    </>
  );
}
function ObjectSettings({ x, context }) {
  remember(x);
  const [tab, set] = useState(
    sourceTab || (x.request ? "Details" : "Authorization"),
  );
  const target = x.info || x.request || x;
  return (
    <>
      <div className="objectName">
        {field(x.info || x, "name", "Name")}
        {!x.request ? (
          <>
            {icon(FolderPlus, "New folder", () => show("New folder"))}
            {x.info &&
              icon(Download, "Export collection", () =>
                download(saved(x), name(x) + ".postman_collection.json"),
              )}
            <button
              className="outline"
              onClick={() => beginRunner(context?.path[0] || x, x)}
            >
              <Play />
              Run
            </button>
          </>
        ) : (
          <button
            onClick={() => {
              const copy = structuredClone(x);
              copy.id = uid();
              copy.name += " copy";
              context.path.at(-1).item.push(copy);
              open(copy);
            }}
          >
            <Copy />
            Duplicate
          </button>
        )}
      </div>
      {!x.info && !x.request && <LocalColor id={x.id} folder />}
      <div className="tabs">
        {[
          "Details",
          "Authorization",
          ...(x.info ? ["Variables", "Vault", "Packages"] : []),
          "Scripts",
        ].map((k) => (
          <button
            key={k}
            className={tab === k ? "active" : ""}
            onClick={() => set(k)}
          >
            {k}
          </button>
        ))}
      </div>
      <div className="objectPane">
        {tab === "Authorization" && (
          <Auth
            o={x.request || x}
            path={context?.path}
            c={context?.path[0] || x}
          />
        )}
        {tab === "Details" && (
          <>
            {x.request && (
              <div className="bar">
                <span>Request ID</span>
                <code>{x.id}</code>
                <CopyText label="Copy request ID" text={x.id} />
                <button
                  onClick={async () => {
                    await navigator.clipboard.writeText(
                      "await pm.execution.runRequest(" +
                        JSON.stringify(x.id) +
                        ")",
                    );
                    toast("Script copied");
                  }}
                >
                  Copy runRequest script
                </button>
              </div>
            )}
            <h4>Description</h4>
            <textarea
              value={target.description?.content ?? target.description ?? ""}
              placeholder="Document this item in Markdown…"
              onChange={(e) => {
                target.description = e.target.value;
                save();
              }}
            />
          </>
        )}
        {tab === "Vault" && <Vault collection={x} />}
        {tab === "Packages" && <ScriptPackages collection={x} />}
        {tab === "Variables" && (
          <>
            <VariableTools rows={(x.variable ??= [])} collection={x} />
            <Pairs rows={x.variable} secret add="Add variable" />
          </>
        )}
        {tab === "Scripts" && <Scripts o={x} />}
      </div>
      <footer>
        <button className="red" onClick={() => trash(x)}>
          <Trash2 />
          Move to trash
        </button>
        <i className="grow" />
        {x.request ? (
          <button onClick={() => commit(x)}>
            <Save />
            Save request
          </button>
        ) : (
          <small>Changes save automatically</small>
        )}
        <button className="primary" onClick={() => show("")}>
          Done
        </button>
      </footer>
    </>
  );
}
function CookiePanel() {
  const [query, filter] = useState(""),
    [adding, set] = useState(false),
    [value, change] = useState("");
  const [editing, edit] = useState(null),
    [matching, match] = useState("");
  const [url, setUrl] = useState("");
  const [issue, warn] = useState("");
  const reset = () => {
    edit(null);
    setUrl("");
    change("");
    warn("");
    match("");
    set(false);
    notice = "";
    update();
  };
  function currentUrl() {
    const current = hit();
    if (!current) return "";
    return resolve(
      [{ key: "url", value: urlString(current.item.request.url) }],
      [w.globals, current.path[0].variable, env()?.values || w.scratch],
    ).url;
  }
  const list = w.cookies?.cookies || [];
  const expired = (v) =>
    (Number.isFinite(Date.parse(v.expires)) &&
      Date.parse(v.expires) <= Date.now()) ||
    (Number.isFinite(v.maxAge) &&
      Date.parse(v.creation) + v.maxAge * 1000 <= Date.now());
  function line(v) {
    return [
      v.key + "=" + v.value,
      "Path=" + (v.path || "/"),
      !v.hostOnly && "Domain=" + v.domain,
      v.secure && "Secure",
      v.httpOnly && "HttpOnly",
      v.sameSite && "SameSite=" + v.sameSite,
      v.expires &&
        v.expires !== "Infinity" &&
        "Expires=" + new Date(v.expires).toUTCString(),
      Number.isFinite(v.maxAge) && "Max-Age=" + v.maxAge,
      ...(v.extensions || []),
    ]
      .filter(Boolean)
      .join("; ");
  }
  async function importCookies(file) {
    if (!file) return;
    try {
      const rows = JSON.parse(await readUtf8(file));
      if (!Array.isArray(rows) || rows.length > 3000)
        throw Error("Invalid cookie list");
      if (
        !(await ask(
          "Merge " +
            rows.length +
            " cookies into this workspace? Only import trusted sources.",
          "Import cookies",
          "Merge",
        ))
      )
        return;
      let jar = w.cookies;
      for (const v of rows)
        if (!expired(v))
          jar = await api.cookie(
            jar,
            (v.secure ? "https" : "http") + "://" + v.domain + (v.path || "/"),
            line(v),
          );
      w.cookies = jar;
      match("");
      save();
    } catch (e) {
      error(e);
    }
  }
  const visible = list.filter((x) =>
    (x.key + " " + x.domain).toLowerCase().includes(query.toLowerCase()),
  );
  return (
    <>
      <div
        className={
          "objectName cookieSearch" +
          (!list.length && !adding ? " emptyJar" : "")
        }
      >
        {!list.length && !adding && (
          <div className="blank">
            <Cookie />
            <strong>No saved cookies</strong>
            <p>Send a request to receive cookies, or add one for a domain.</p>
          </div>
        )}
        <div className="search">
          <Search />
          <input
            placeholder="Filter by domain or name"
            value={query}
            onChange={(e) => filter(e.target.value)}
          />
        </div>
        <button
          className="outline"
          onClick={() => {
            if (adding) return reset();
            try {
              setUrl(new URL(currentUrl()).origin);
            } catch {
              setUrl("");
            }
            warn("");
            set(true);
          }}
        >
          {adding ? <X /> : <Plus />}
          {adding ? "Cancel" : "New cookie"}
        </button>
      </div>
      {adding && (
        <div className="cookieForm">
          <div>
            <label htmlFor="cookieOrigin">Origin URL</label>
            <input
              id="cookieOrigin"
              autoFocus
              placeholder="https://example.com"
              value={url}
              onChange={(e) => {
                setUrl(e.target.value);
                warn("");
              }}
            />
          </div>
          <div>
            <label htmlFor="cookieData">Set-Cookie</label>
            <Input
              secret
              label="Cookie"
              id="cookieData"
              placeholder="name=value; Path=/"
              value={value}
              change={(v) => {
                change(v);
                warn("");
              }}
            />
          </div>
          <button
            className="primary"
            onClick={async () => {
              try {
                if (!URL.canParse(url) || !/^https?:\/\//i.test(url))
                  throw Error("Enter a valid HTTP or HTTPS origin.");
                if (!/^[^=;\s]+=[^;]*/.test(value.trim()))
                  throw Error(
                    "Start with a cookie name and value, for example id=42; Path=/",
                  );
                const base = editing
                  ? { ...w.cookies, cookies: list.filter((x) => x !== editing) }
                  : w.cookies;
                w.cookies = await api.cookie(base, url, value.trim());
                reset();
                save();
              } catch (e) {
                warn(e.message);
              }
            }}
          >
            {editing ? "Save cookie" : "Add cookie"}
          </button>
          {issue && (
            <small role="alert" className="red">
              {issue}
            </small>
          )}
        </div>
      )}
      <details className="cookieTools">
        <summary>Cookie tools</summary>
        <p>
          Edit the Set-Cookie line to change Domain, Path, Expires, Secure,
          HttpOnly or SameSite.
        </p>
        <button
          onClick={async () => {
            try {
              const current = hit();
              if (!current) throw Error("Open a request first");
              const url = resolve(
                [{ key: "url", value: urlString(current.item.request.url) }],
                [
                  w.globals,
                  current.path[0].variable,
                  env()?.values || w.scratch,
                ],
              ).url;
              const keys = await api.cookieList(w.cookies, url);
              match(keys.join(", ") || "No matching cookies");
            } catch (e) {
              error(e);
            }
          }}
        >
          Check current URL
        </button>{" "}
        {matching}
        <div className="bar">
          <button
            onClick={() =>
              download(
                list.filter((x) => !expired(x)),
                "cookies.json",
              )
            }
          >
            Export cookies
          </button>
          <label
            className="button"
            tabIndex={0}
            onKeyDown={(e) => {
              if (e.key === "Enter" || e.key === " ") {
                e.preventDefault();
                e.currentTarget.querySelector("input").click();
              }
            }}
          >
            Import cookies
            <input
              hidden
              disabled={adding}
              type="file"
              accept=".json"
              onChange={(e) => importCookies(e.target.files[0])}
            />
          </label>
          <button
            disabled={adding}
            onClick={() => {
              if (w.cookies)
                w.cookies.cookies = list.filter((x) => !expired(x));
              match("");
              save();
            }}
          >
            Clear expired
          </button>
        </div>
      </details>
      <div className="jarList">
        {!!list.length && !visible.length && (
          <div className="blank">
            <Cookie />
            <strong>
              {list.length ? "No matching cookies" : "No saved cookies"}
            </strong>
            <button onClick={() => filter("")}>Clear search</button>
          </div>
        )}
        {Object.entries(Object.groupBy(visible, (v) => v.domain)).map(
          ([domain, group]) => (
            <details className="cookieDomain" open key={domain}>
              <summary>
                {domain} <span>{group.length}</span>
              </summary>
              <button
                className="removeDomain"
                disabled={adding}
                onClick={async () => {
                  if (await ask("Remove all cookies for " + domain + "?")) {
                    w.cookies.cookies = list.filter((x) => x.domain !== domain);
                    match("");
                    save();
                  }
                }}
              >
                Clear domain
              </button>
              {group.map((v) => (
                <div key={v.key + v.path} className="cookieItem">
                  <div>
                    <strong>{v.key}</strong>
                    <small>
                      {v.path} ·{" "}
                      {v.expires && v.expires !== "Infinity"
                        ? new Date(v.expires).toLocaleDateString()
                        : "Session"}{" "}
                      {v.secure ? " · Secure" : ""}
                      {v.httpOnly ? " · HTTP only" : ""}
                      {v.sameSite ? " · SameSite " + v.sameSite : ""}
                      {expired(v) ? " · Expired" : ""}
                    </small>
                  </div>
                  <Input
                    secret
                    label={"Value of " + v.key}
                    readOnly
                    value={v.value}
                    change={() => {}}
                  />
                  <button
                    disabled={adding}
                    onClick={() => {
                      setUrl(
                        (v.secure ? "https" : "http") +
                          "://" +
                          v.domain +
                          (v.path || "/"),
                      );
                      warn("");
                      edit(v);
                      change(line(v));
                      set(true);
                    }}
                  >
                    Edit
                  </button>
                  {icon(Trash2, "Delete cookie", async () => {
                    if (
                      !(await ask(
                        "Delete " + v.key + " from " + v.domain + "?",
                        "Delete cookie",
                        "Delete",
                      ))
                    )
                      return;
                    if (v === editing) reset();
                    match("");
                    list.splice(list.indexOf(v), 1);
                    save();
                  })}
                </div>
              ))}
            </details>
          ),
        )}
      </div>
      <footer>
        <span className="cookieCount">
          {visible.length} of {list.length} cookies
        </span>
        <button
          disabled={!list.length || adding}
          className="red"
          onClick={async () => {
            if (await ask("Clear all cookies for this workspace?")) {
              w.cookies = undefined;
              match("");
              save();
            }
          }}
        >
          Clear all
        </button>
        <i className="grow" />
        <button className="primary" onClick={() => show("")}>
          Done
        </button>
      </footer>
    </>
  );
}
function CompareSaved({ items }) {
  const [a, left] = useState(0),
    [b, right] = useState(1);
  const select = (value, set, label) => (
    <Drop
      aria-label={label}
      value={String(value)}
      onChange={(e) => set(Number(e.target.value))}
    >
      {items.map((r, i) => (
        <option key={i} value={String(i)}>
          {i + 1} · {r.name || r.code}
        </option>
      ))}
    </Drop>
  );
  return (
    <div className="bar">
      {select(a, left, "First example")}
      {select(b, right, "Second example")}
      <button
        disabled={a === b}
        onClick={() => {
          compareData = [items[a], items[b]].map((v) => ({
            code: v.code,
            headers: v.header,
            sent: v.originalRequest,
            time: v._relayTime,
            ms: v.responseTime ?? "—",
            bytes: v._relayBytes ?? new Blob([v.body || ""]).size,
            body: v.body || "",
            url: v.name,
          }));
          compareView = "Response";
          show("Compare");
        }}
      >
        Compare examples
      </button>
    </div>
  );
}
function TrashPanel() {
  const items = w.trash || [];
  async function purge(rows) {
    if (
      !(await ask(
        "Permanently delete " +
          (rows.length === 1
            ? name(rows[0].x)
            : rows.length + " items and their contents") +
          "? This cannot be undone.",
        "Delete permanently",
        "Delete",
      ))
    )
      return;
    for (const { x } of rows)
      for (const removed of [x, ...flatten(x).map((t) => t.item)]) {
        if (w.pending) delete w.pending["r:" + removed.id];
        originals.delete(removed);
        responses.delete(removed.id);
      }
    w.trash = items.filter((t) => !rows.includes(t));
    baseline();
    save();
  }
  if (!items.length)
    return (
      <div className="blank">
        <Trash2 />
        <strong>Trash is empty</strong>
        <p>Deleted requests and folders will appear here.</p>
      </div>
    );
  return (
    <>
      <div className="bar trashSummary">
        <strong>{items.length} deleted</strong>
        <i className="grow" />
        <button className="red" onClick={() => purge(items)}>
          <Trash2 />
          Delete all
        </button>
      </div>
      <div className="trashList">
        {items.map((row) => {
          const { x, parent } = row;
          const owner = [
            ...w.collections,
            looseRoot(),
            ...tree().map((v) => v.item),
          ].find((v) => v.id === parent);
          return (
            <div className="bar" key={x.id}>
              {x.request ? <Method m={x.request.method} /> : <Folder />}
              <strong title={name(x)}>{name(x)}</strong>
              <small>{owner && name(owner)}</small>
              <button
                onClick={() => {
                  (x.info
                    ? w.collections
                    : (owner || w.collections[0]).item
                  ).push(x);
                  items.splice(items.indexOf(row), 1);
                  save();
                }}
              >
                Restore
              </button>
              {icon(Trash2, "Delete " + name(x), () => purge([row]))}
            </div>
          );
        })}
      </div>
    </>
  );
}
function Modal() {
  if (!modal) return null;
  const x = selected;
  const context = tree().find((v) => v.item === x);
  async function submit() {
    if (!draft.trim()) return;
    if (modal.startsWith("Save request")) {
      const target =
        destination === looseRoot().id
          ? looseRoot()
          : w.collections
              .flatMap((c) => [c, ...flatten(c).map((t) => t.item)])
              .find((x) => x.id === destination && !x.request);
      const origin = tree()
        .find((t) => t.item === saveTarget)
        ?.path.at(-1);
      if (!target || !origin) return error("Select a destination");
      const fresh = pending(saveTarget.id)?.fresh;
      const copy = structuredClone(saveTarget);
      copy.name = draft.trim();
      if (!fresh) copy.id = uid();
      const index = origin.item.indexOf(saveTarget);
      if (fresh) {
        origin.item.splice(index, 1);
        delete w.pending["r:" + copy.id];
      }
      target.item.splice(
        fresh && target.item === origin.item ? index : target.item.length,
        0,
        copy,
      );
      try {
        await api.save(state);
      } catch (e) {
        target.item.splice(target.item.indexOf(copy), 1);
        if (fresh) {
          origin.item.splice(index, 0, saveTarget);
          w.pending["r:" + copy.id] = { fresh: true };
        }
        error(e);
        return;
      }
      w.collapsed[target.id] = false;
      const resume = pendingCloseSave;
      pendingCloseSave = undefined;
      show("");
      if (closing) finishClose(copy.id);
      else open(copy);
      resume?.(true);
      baseline();
      toast("Request saved");
      return;
    }
    if (modal === "Import") {
      try {
        await bring([parseImportText(draft)]);
      } catch (e) {
        error(e);
      }
      return;
    }
    if (modal === "New workspace") {
      responses.clear();
      fromHistory = false;
      view = "split";
      w = workspace(draft);
      state.spaces.push(w);
      state.active = w.id;
      result = null;
      select("Collections", false, false);
    }
    if (modal === "New collection") {
      const c = collection(draft);
      w.collections.push(c);
      create(c);
    }
    if (modal === "New environment") {
      selected = { name: draft, id: uid(), values: [] };
      w.envs.push(selected);
      w.env = selected.id;
      modal = "Variables";
      save();
      return;
    }
    if (modal === "New folder") {
      x.item.push({ id: uid(), name: draft, item: [] });
      w.collapsed[x.id] = false;
    }
    modal = "";
    save();
  }
  return (
    <Dialog.Root
      open
      key={modal}
      onOpenChange={(v) => {
        if (!v && !busy && !askState) show("");
      }}
    >
      <Dialog.Portal>
        <Dialog.Overlay className="dialogShade" />
        <div className="shade">
          <Dialog.Content
            onOpenAutoFocus={(e) => {
              const el = document.querySelector(
                "article input:not([hidden],[disabled],[type=hidden],[type=file],[type=checkbox]),article textarea:not([disabled])",
              );
              if (el) {
                e.preventDefault();
                el.focus({ preventScroll: true });
              }
            }}
            onCloseAutoFocus={(e) => {
              if (!modal && returnFocus?.isConnected) {
                e.preventDefault();
                returnFocus.focus({ preventScroll: true });
              }
            }}
            aria-describedby={undefined}
            onEscapeKeyDown={(e) => {
              if (
                busy ||
                askState ||
                document.querySelector(".popover,.suggest")
              )
                e.preventDefault();
            }}
            asChild
          >
            <article
              className={
                modal.replaceAll(" ", "-") + (runnerFull ? " runnerFull" : "")
              }
            >
              <ModalHeader x={x} />
              {notice && (
                <p role="alert" className="red">
                  {notice}
                </p>
              )}
              {modal.startsWith("Save request") && (
                <>
                  <h4>Request name</h4>
                  <input
                    aria-label="Save name"
                    value={draft}
                    onFocus={(e) => e.target.select()}
                    onChange={(e) => {
                      draft = e.target.value;
                      update();
                    }}
                    onKeyDown={(e) => {
                      if (e.key === "Enter") submit();
                    }}
                  />
                  <h4>Collection or folder</h4>
                  <Drop
                    aria-label="Destination"
                    value={destination}
                    onChange={(e) => {
                      destination = e.target.value;
                      update();
                    }}
                  >
                    <option value={looseRoot().id}>
                      Standalone · No collection
                    </option>
                    {w.collections
                      .flatMap((c) => [
                        { item: c, path: [] },
                        ...flatten(c).filter((t) => !t.item.request),
                      ])
                      .map(({ item, path }) => (
                        <option key={item.id} value={item.id}>
                          {[...path, item].map(name).join(" / ")}
                        </option>
                      ))}
                  </Drop>
                  <footer>
                    <button onClick={() => show("")}>Cancel</button>
                    <button
                      className="primary"
                      disabled={!draft.trim() || !destination}
                      onClick={submit}
                    >
                      Save
                    </button>
                  </footer>
                </>
              )}
              {modal.startsWith("New ") && (
                <>
                  <h4>Name</h4>
                  <input
                    autoFocus
                    placeholder="Name"
                    value={draft}
                    onChange={(e) => {
                      draft = e.target.value;
                      update();
                    }}
                    onKeyDown={(e) => e.key === "Enter" && submit()}
                  />
                  <footer>
                    <button onClick={() => show("")}>Cancel</button>
                    <button
                      disabled={!draft.trim()}
                      className="primary"
                      onClick={submit}
                    >
                      Create
                    </button>
                  </footer>
                </>
              )}
              {modal === "Full backup" && <FullBackup />}
              {modal === "Import" && <ImportPanel submit={submit} />}
              {modal === "Variables" && (
                <>
                  <div className="objectName">
                    {x.id ? (
                      field(x, "name", "Environment name")
                    ) : (
                      <strong>All collections in this workspace</strong>
                    )}
                  </div>
                  {x.id && <LocalColor id={x.id} />}
                  <VariableTools rows={x.values} />
                  <Pairs rows={x.values} secret add="Add variable" />
                  <footer>
                    {x.id && (
                      <>
                        <button
                          className="red"
                          onClick={async () => {
                            if (await ask("Delete environment?")) {
                              w.envs = w.envs.filter((t) => t !== x);
                              if (w.env === x.id) w.env = "";
                              modal = "";
                              save();
                            }
                          }}
                        >
                          Delete
                        </button>
                        <button
                          onClick={() => {
                            w.env = x.id;
                            modal = "";
                            save();
                          }}
                        >
                          Set active
                        </button>
                      </>
                    )}
                    <button
                      onClick={() =>
                        download(
                          {
                            ...x,
                            values: x.values.map((v) => ({
                              ...v,
                              value: "",
                              enabled: !v.disabled,
                            })),
                            _postman_variable_scope: x.id
                              ? "environment"
                              : "globals",
                          },
                          x.name + "-template.json",
                        )
                      }
                    >
                      Export keys only
                    </button>
                    <button
                      onClick={() =>
                        download(
                          {
                            ...x,
                            _postman_variable_scope: x.id
                              ? "environment"
                              : "globals",
                            values: x.values.map((v) => ({
                              ...v,
                              enabled: !v.disabled,
                            })),
                          },
                          x.name + ".json",
                        )
                      }
                    >
                      Export with values
                    </button>
                    <button className="primary" onClick={() => show("")}>
                      Done
                    </button>
                  </footer>
                </>
              )}
              {modal === "Settings" && (
                <ObjectSettings x={x} context={context} />
              )}
              {modal === "Cookies" && <CookiePanel />}
              {modal === "Saved responses" && x.response.length > 1 && (
                <CompareSaved items={x.response} />
              )}
              {modal === "Saved responses" &&
                x.response.map((v, i) => (
                  <div className="bar" key={i}>
                    <button
                      className="wide"
                      onClick={() => {
                        showExample(x, v);
                      }}
                    >
                      {v.code} · {v.name}
                    </button>
                    <button
                      onClick={async () => {
                        const name = await responseName(
                          v.name,
                          "Rename response",
                        );
                        if (name) {
                          v.name = name;
                          persistExamples(x);
                        }
                      }}
                    >
                      Rename
                    </button>
                    {icon(Trash2, "Remove example", async () => {
                      if (
                        !(await ask(
                          "Delete this saved response?",
                          "Delete response",
                          "Delete",
                        ))
                      )
                        return;
                      x.response.splice(i, 1);
                      persistExamples(x);
                      if (!x.response.length) show("");
                    })}
                  </div>
                ))}
              {modal === "Extract variable" && (
                <>
                  <p>
                    Save {x.path} to the active environment or add a
                    post-response script for future runs.
                  </p>
                  <input
                    autoFocus
                    placeholder="Variable name"
                    value={draft}
                    onChange={(e) => {
                      draft = e.target.value;
                      update();
                    }}
                  />
                  <footer>
                    <button
                      disabled={!draft.trim() || !env()}
                      onClick={() => {
                        const vals = env().values;
                        let v = vals.find((v) => v.key === draft);
                        if (!v) vals.push((v = { key: draft }));
                        try {
                          const data = JSON.parse(x.text);
                          v.value = typeof data === "string" ? data : x.text;
                        } catch {
                          v.value = x.text;
                        }
                        show("");
                        save();
                        toast("Environment updated");
                      }}
                    >
                      Save current value
                    </button>
                    <button
                      className="primary"
                      disabled={
                        !draft.trim() ||
                        !/^\$(?:\.[\w$]+|\[\d+\])+$/.test(x.path) ||
                        !tree().some((v) => v.item.id === x.id)
                      }
                      onClick={() => {
                        const target = tree().find(
                          (v) => v.item.id === x.id,
                        ).item;
                        target.event ??= [];
                        let ev = target.event.find((e) => e.listen === "test");
                        if (!ev)
                          target.event.push(
                            (ev = {
                              listen: "test",
                              script: { type: "text/javascript", exec: [] },
                            }),
                          );
                        const line =
                          "pm.environment.set(" +
                          JSON.stringify(draft) +
                          ", pm.response.json()" +
                          x.path.slice(1) +
                          ");";
                        ev.script.exec = [ev.script.exec || [], line].flat();
                        open(target);
                        choosePanel("Scripts");
                        toast("Post-response script added");
                      }}
                    >
                      Add extraction script
                    </button>
                  </footer>
                </>
              )}
              {modal === "Compare" && <Comparison />}
              {modal === "Runner" && <Runner />}
              {modal === "Run results" && <Results />}
              {modal === "Quick search" && <Quick />}
              {modal === "Preferences" && <Preferences />}
              {modal === "Code snippet" && snippet()}
              {modal === "Trash" && <TrashPanel />}
            </article>
          </Dialog.Content>
        </div>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
document.addEventListener("dragover", (e) => {
  if (e.dataTransfer?.types.includes("Files")) e.preventDefault();
});
document.addEventListener("drop", (e) => {
  if (e.defaultPrevented || !e.dataTransfer?.files.length) return;
  e.preventDefault();
  if (busy || askState || readingImport) return;
  const files = e.dataTransfer.files;
  if (modal === "Runner") {
    const input = document.querySelector("article.Runner input[type=file]");
    if (!input || files.length !== 1 || !/[.](csv|json)$/i.test(files[0].name))
      return toast("Drop one CSV or JSON file");
    input.files = files;
    input.dispatchEvent(new Event("change", { bubbles: true }));
    return;
  }
  if (modal && modal !== "Import") return;
  if (!modal) show("Import");
  readImport([...files]);
});
document.addEventListener("paste", (e) => {
  if (
    !w ||
    modal ||
    askState ||
    busy ||
    e.defaultPrevented ||
    e.target.closest?.("input,textarea,[contenteditable=true]")
  )
    return;
  const text = e.clipboardData?.getData("text/plain")?.trim();
  if (/^curl\s/i.test(text)) {
    e.preventDefault();
    importCurl(text);
  }
});
async function importCurl(s) {
  try {
    const req = await api.curl(s.trim());
    delete req.description;
    const c = looseRoot(),
      x = newRequest(req.name || "Imported request");
    (w.pending ??= {})["r:" + x.id] = { fresh: true };
    x.request = req;
    c.item.push(x);
    if (modal === "Import") {
      imports.delete(w);
      draft = "";
    }
    open(x);
    toast("Imported cURL request");
  } catch (e) {
    error(e);
  }
}
function snippet() {
  const r = hit().item.request,
    u = urlString(r.url),
    h = (r.header || [])
      .filter((x) => !x.disabled)
      .map((x) => [x.key, x.value]);
  const auth =
    r.auth ||
    hit()
      .path.slice()
      .reverse()
      .find((x) => x.auth)?.auth;
  const opts = Object.fromEntries(
    (auth?.[auth?.type] || []).map((x) => [x.key, x.value]),
  );
  if (!h.some(([k]) => k.toLowerCase() === "authorization")) {
    if (auth?.type === "bearer")
      h.push(["Authorization", "Bearer " + (opts.token || "")]);
    if (auth?.type === "oauth2" && opts.addTokenTo !== "queryParams")
      h.push([
        "Authorization",
        (opts.headerPrefix || "Bearer") + " " + (opts.accessToken || ""),
      ]);
  }
  if (auth?.type === "apikey" && opts.in !== "query")
    h.push([opts.key, opts.value]);
  const q = (v) => "'" + String(v).replaceAll("'", "'\\''") + "'";
  const text = [
    "curl -X " + r.method,
    q(u),
    ...h.map(([k, v]) => "-H " + q(k + ": " + v)),
    ...(["basic", "digest"].includes(auth?.type)
      ? [
          auth.type === "digest" ? "--digest" : "--basic",
          "-u " + q((opts.username || "") + ":" + (opts.password || "")),
        ]
      : []),
    ...(r.body?.mode === "urlencoded"
      ? r.body.urlencoded
          .filter((x) => !x.disabled)
          .map((x) => "--data-urlencode " + q(x.key + "=" + x.value))
      : []),
    ...(r.body?.mode === "formdata"
      ? r.body.formdata
          .filter((x) => !x.disabled && x.type !== "file")
          .map((x) => "--form-string " + q(x.key + "=" + x.value))
      : []),
    ...(r.body?.mode === "raw" ? ["--data-raw " + q(r.body.raw)] : []),
  ].join(" ");
  return (
    <>
      <p>
        cURL for a POSIX shell. May contain secrets. Variables remain
        placeholders. Files, scripts, signed auth and query auth are omitted.
      </p>
      <div className="bar">
        <strong>cURL</strong>
        <CopyText text={text} />
      </div>
      <Code language="text" value={text} height="180px" />
    </>
  );
}
let backingUp = false;
function FullBackup() {
  const [mode, choose] = useState(sourceTab === "import" ? "import" : "export");
  const [password, setPassword] = useState(""),
    [again, repeat] = useState("");
  const [working, setWorking] = useState(false),
    [progress, setProgress] = useState(null),
    [saved, setSaved] = useState(null);
  const importing = mode === "import";
  React.useEffect(() => api.onBackup(setProgress), []);
  const mismatch = !importing && again !== password;
  const canSubmit =
    !working &&
    !busy &&
    password.length >= 12 &&
    password.length <= 1024 &&
    !mismatch;
  async function submit(e) {
    e.preventDefault();
    if (!canSubmit || backingUp) return;
    notice = "";
    setSaved(null);
    setWorking(true);
    backingUp = true;
    setProgress(null);
    try {
      await api.save(state);
      const answer = await api.profileBackup(mode, password);
      if (!answer) return;
      setPassword("");
      repeat("");
      if (importing) {
        sessionStorage.setItem("justRestored", "yes");
        location.reload();
        return;
      }
      setSaved(answer);
    } catch (e) {
      error(e);
    } finally {
      backingUp = false;
      setWorking(false);
      setProgress(null);
    }
  }
  return (
    <>
      <div className="tabs">
        {["export", "import"].map((value) => (
          <button
            key={value}
            disabled={working}
            className={value === mode ? "on" : ""}
            aria-pressed={mode === value}
            onClick={() => {
              choose(value);
              setSaved(null);
              setPassword("");
              repeat("");
              notice = "";
              update();
            }}
          >
            {value === "export" ? "Export all data" : "Import backup"}
          </button>
        ))}
      </div>
      <form className="fullBackup" onSubmit={submit}>
        <h4>
          <LockKeyhole />
          {importing ? "Restore all workspaces" : "One encrypted file"}
        </h4>
        <p>
          {importing
            ? "Choose a trusted .relaybackup file. Review its contents before replacing your current workspaces."
            : "Includes all collections, environments, runners, drafts, saved credentials, cookies and history. Keep your password safe. It cannot be recovered."}
        </p>
        {!importing && (
          <div className="backupCounts">
            {[
              [state.spaces.length, "Workspaces"],
              [
                state.spaces.reduce((n, x) => n + x.collections.length, 0),
                "Collections",
              ],
              [
                state.spaces.reduce((n, x) => n + x.history.length, 0),
                "History entries",
              ],
            ].map(([n, label]) => (
              <span key={label}>
                <strong>{n.toLocaleString("en-US")}</strong>
                {label}
              </span>
            ))}
          </div>
        )}
        <small>
          External attachments and certificate files are not included. Reselect
          them after restoring.
        </small>
        <fieldset disabled={working}>
          <span className="backupLabel">Backup password</span>{" "}
          <Input
            placeholder="Backup password"
            autoComplete="new-password"
            label="Backup password"
            secret
            value={password}
            change={setPassword}
          />
          {!importing && (
            <>
              <span className="backupLabel">Confirm password</span>
              <Input
                placeholder="Confirm password"
                autoComplete="new-password"
                label="Confirm password"
                secret
                value={again}
                change={repeat}
              />
            </>
          )}
        </fieldset>
        <small role="status">
          {working
            ? progress
              ? "Processing history · " + progress.done + " / " + progress.total
              : "Waiting for file or processing…"
            : saved
              ? "Backup saved · " +
                saved.spaces +
                " workspaces · " +
                saved.count +
                " history entries"
              : password.length > 1024
                ? "Maximum 1,024 characters"
                : mismatch && again
                  ? "Passwords do not match"
                  : "Use at least 12 characters."}
        </small>
        {working && (
          <progress
            aria-label="Backup progress"
            max={progress?.total || 1}
            value={progress?.done}
          />
        )}
        <footer>
          <button type="button" disabled={working} onClick={() => show("")}>
            {saved ? "Done" : "Cancel"}
          </button>
          <button type="submit" className="primary" disabled={!canSubmit}>
            {importing ? (
              <>
                <Upload />
                Choose backup
              </>
            ) : (
              <>
                <Download />
                Save encrypted backup
              </>
            )}
          </button>
        </footer>
      </form>
    </>
  );
}
function Portable() {
  const [pass, pw] = useState(""),
    [working, set] = useState(false);
  async function transfer(file) {
    if (busy || working) return;
    set(true);
    try {
      if (file) {
        if (file.size > 257 * 1024 * 1024)
          throw Error("Workspace file too large");
        const { space, rows } = await unseal(
          new Uint8Array(await file.arrayBuffer()),
          pass,
        );
        if (
          !(await ask(
            "Import " +
              space.name +
              " as a new workspace with " +
              rows.length +
              " history entries? Only use trusted backups.",
            "Restore workspace",
            "Import copy",
          ))
        )
          return;
        await api.save(state);
        state = await api.portableRestore(space, rows);
        modal = "";
        switchWorkspace();
      } else {
        const space = structuredClone(w),
          rows = [];
        let total = 0;
        for (const entry of space.history) {
          const detail = await api.detail(entry.key);
          if (!detail) throw Error("Missing history entry");
          total += JSON.stringify(detail).length;
          if (total > 256 * 1024 * 1024)
            throw Error("Use a local database backup for large workspaces");
          rows.push(detail);
        }
        await download(
          await seal({ space, rows }, pass),
          "Requests-" + Date.now() + ".relay",
        );
      }
      pw("");
    } catch (e) {
      error(e);
    } finally {
      set(false);
    }
  }
  return (
    <details>
      <summary>Portable workspace</summary>
      <p>
        Includes history, scripts and secrets. Use a unique password of at least
        12 characters. Reselect local files after import.
      </p>
      <Input label="Archive password" secret value={pass} change={pw} />
      <div className="bar">
        <button
          disabled={busy || working || pass.length < 12}
          onClick={() => transfer()}
        >
          Export encrypted
        </button>
        <label>
          Import copy
          <input
            type="file"
            accept=".relay"
            disabled={busy || working || pass.length < 12}
            onChange={(e) => {
              const f = e.target.files[0];
              e.target.value = "";
              if (f) transfer(f);
            }}
          />
        </label>
      </div>
    </details>
  );
}
function Preferences() {
  const [updates, setUpdates] = useState(null);
  React.useEffect(() => {
    api.updates().then(setUpdates).catch(error);
    return api.onUpdates(setUpdates);
  }, []);
  const [tab, set] = useState("Workspace"),
    [usage, bytes] = useState(0);
  React.useEffect(() => {
    api.usage().then(bytes);
  }, []);
  const net = (w.network ??= {}),
    proxy = (net.proxy ??= {}),
    certs = (net.certificates ??= []);
  const checkbox = (o, k, s) => (
    <label className="option">
      <Switch.Root
        className="switch"
        checked={!!o[k]}
        onCheckedChange={(v) => {
          o[k] = v;
          save();
        }}
        aria-label={s}
      >
        <Switch.Thumb />
      </Switch.Root>
      {s}
    </label>
  );
  return (
    <>
      <div className="tabs">
        {["Workspace", "Network", "Storage", "Shortcuts"].map((k) => (
          <button
            key={k}
            className={tab === k ? "active" : ""}
            onClick={() => set(k)}
          >
            {k}
          </button>
        ))}
      </div>
      {tab === "Workspace" && (
        <>
          {updates && (
            <div className="bar">
              <strong>Requests {updates.version}</strong>
              <span>{updates.message}</span>
              {updates.enabled && (
                <button
                  onClick={() =>
                    api.updates(true).then(setUpdates).catch(error)
                  }
                >
                  Check now
                </button>
              )}
            </div>
          )}
          <button className="outline" onClick={() => show("Full backup")}>
            <Database />
            Full backup · all workspaces
          </button>
          <Portable />
          <details>
            <summary>OAuth tokens · {w.oauthTokens?.length || 0}</summary>
            {(w.oauthTokens || []).map((t) => (
              <div key={t.id} className="bar">
                <strong>{t.label}</strong>
                <span>
                  {w.envs.find((x) => x.id === t.patch.relayEnvironment)
                    ?.name || "No environment"}
                </span>
                <span>
                  {t.patch.expiresAt
                    ? (+t.patch.expiresAt < Date.now()
                        ? "Expired · "
                        : "Expires · ") +
                      new Date(+t.patch.expiresAt).toLocaleString()
                    : "Unknown expiry"}
                </span>
                <button
                  disabled={busy || authOperation}
                  onClick={async () => {
                    if (
                      await ask(
                        "Remove this profile from linked requests and saved drafts? History, cookies and provider sessions remain.",
                        "Sign out locally",
                        "Sign out",
                      )
                    ) {
                      syncTokens(w, t.id, null);
                      save();
                    }
                  }}
                >
                  Sign out locally
                </button>
              </div>
            ))}
          </details>
          <h4>Workspace name</h4>
          {field(w, "name")}
          <h4>Security</h4>
          {checkbox(
            w,
            "blockScripts",
            "Block requests and runners that use scripts",
          )}
          <h4>Layout</h4>
          {checkbox(w, "vertical", "Show response on the right")}
          {checkbox(w, "compact", "Compact rows")}
          {checkbox(
            w,
            "protect",
            "Confirm changes in environments named Production or Prod",
          )}
          <footer>
            <button
              disabled={state.spaces.length === 1}
              className="red"
              onClick={async () => {
                if (
                  await ask(
                    "Permanently remove " + w.name + " and all its data?",
                  )
                ) {
                  const ids = w.history.map((x) => x.key);
                  state.spaces = state.spaces.filter((x) => x !== w);
                  state.active = state.spaces[0].id;
                  switchWorkspace();
                  api.remove(ids);
                  show("");
                }
              }}
            >
              Remove workspace
            </button>
            <button onClick={() => show("New workspace")}>
              <Plus />
              New workspace
            </button>
          </footer>
        </>
      )}
      {tab === "Network" && (
        <>
          <h4>Proxy</h4>
          {checkbox(proxy, "enabled", "Route requests through a proxy")}
          {proxy.enabled && (
            <>
              <div className="bar">
                {pick(proxy, "protocol", [
                  { id: "", name: "HTTP" },
                  "socks5",
                  "socks5h",
                  "socks4",
                  "socks4a",
                ])}
                {field(proxy, "host", "Host")}
                {field(proxy, "port", "Port", "number")}
              </div>
              <div className="bar">
                {field(proxy, "username", "Username")}
                {field(proxy, "password", "Password", "password")}
              </div>
            </>
          )}
          <h4>OAuth network</h4>
          {proxy.enabled &&
            checkbox(
              net,
              "oauthProxy",
              "Use HTTP CONNECT proxy for OAuth token and revocation requests",
            )}
          <p>
            OAuth always verifies HTTPS. Matching client certificates apply to
            token, refresh and revocation endpoints. Only add a trusted CA for
            this workspace.
          </p>
          <div className="bar">
            <button
              onClick={async () => {
                const f = await api.file();
                if (f) {
                  net.oauthCA = f;
                  save();
                }
              }}
            >
              {net.oauthCA ? "Replace OAuth CA" : "Choose OAuth CA (PEM)"}
            </button>
            {net.oauthCA && (
              <>
                <span>{net.oauthCA.split(":").at(-1)}</span>
                <button
                  onClick={() => {
                    delete net.oauthCA;
                    save();
                  }}
                >
                  Remove OAuth CA
                </button>
              </>
            )}
          </div>
          <h4>Client certificates</h4>
          <p>
            Choose a PFX or a PEM certificate and key for a specific host.
            Reselect files after restarting Requests.
          </p>
          {certs.map((x, i) => (
            <div key={i}>
              <div className="bar">
                {checkbox(x, "enabled", "Enabled")}
                {field(x, "host", "api.example.com")}
                {field(x, "passphrase", "Passphrase", "password")}
                {icon(Trash2, "Remove certificate", () => {
                  certs.splice(i, 1);
                  save();
                })}
              </div>
              <div className="bar">
                {["cert", "key", "pfx"].map((k) => (
                  <button
                    key={k}
                    onClick={async () => {
                      const f = await api.file();
                      if (f) {
                        x[k] = f;
                        if (k === "pfx") {
                          delete x.key;
                          delete x.cert;
                        } else delete x.pfx;
                        save();
                      }
                    }}
                  >
                    <Upload />
                    {k.toUpperCase()} {x[k]?.split("/").pop()}
                  </button>
                ))}
              </div>
            </div>
          ))}
          <button
            onClick={() => {
              certs.push({ enabled: true });
              save();
            }}
          >
            <Plus />
            Add certificate
          </button>
        </>
      )}
      {tab === "Storage" && (
        <>
          <div className="bar">
            <button onClick={() => show("Full backup")}>
              <Download />
              Export all data
            </button>
            <button onClick={() => show("Full backup", "import")}>
              <Upload />
              Import full backup
            </button>
          </div>
          <h4>Local database · {size(usage)}</h4>
          <p>
            Backups contain all workspaces. Restore on this computer under the
            same user account and secure storage profile.
          </p>
          <div className="bar">
            <button
              className="outline"
              onClick={() =>
                api
                  .backup()
                  .then((ok) => ok && toast("Backup saved"))
                  .catch(error)
              }
            >
              Back up database
            </button>
            <button
              onClick={async () => {
                if (await ask("Replace all workspaces with a saved backup?"))
                  try {
                    if (await api.restore()) location.reload();
                  } catch (e) {
                    error(e);
                  }
              }}
            >
              Restore backup
            </button>
          </div>
          <h4>History</h4>
          {checkbox(
            w,
            "noBody",
            "Exclude response bodies from new history records",
          )}
          <label>
            Maximum records after each run{" "}
            {field(w, "limit", "Unlimited", "number")}
          </label>
          <button className="red" onClick={() => erase(w.history)}>
            Clear workspace history
          </button>
        </>
      )}
      {tab === "Shortcuts" &&
        Object.entries({
          "Undo / redo workspace edit": "Ctrl Z / Ctrl Y",
          "Send request": "Ctrl Enter",
          "New request": "Ctrl N",
          Import: "Ctrl O",
          Console: "Ctrl Alt C",
          "Focus request name": "F2",
          "Inspect variable / edit": "F2 / Enter",
          "Resize focused separator": "Arrows · Shift for larger steps",
          "Reset focused separator": "Enter",
          "Encode / decode URL selection": "Alt E / Alt D",
          "Switch to tab": "Ctrl 1–9",
          "Save request or runner": "Ctrl S",
          "Save request as": "Ctrl Shift S",
          "Variable suggestions": "Ctrl Space",
          "Duplicate request": "Ctrl D",
          "Next / previous tab": "Ctrl Tab / Ctrl Shift Tab",
          "Search workspace": "Ctrl K",
          "Focus URL": "Ctrl L",
          "New tab": "Ctrl T",
          "Close tab": "Ctrl W",
          "Reopen tab": "Ctrl Shift T",
          "Toggle sidebar": "Ctrl B",
          "Collection runner": "Ctrl R",
          Preferences: "Ctrl ,",
          "Find in code editor": "Ctrl F",
        }).map(([k, v]) => (
          <div className="bar step" key={k}>
            <strong>{k}</strong>
            <kbd>{v}</kbd>
          </div>
        ))}
    </>
  );
}
function RunStats({ rows }) {
  const s = stats(rows),
    status = Object.groupBy(rows, (x) => x.code || "Error");
  const batch = Math.max(1, Math.ceil(rows.length / 120)),
    buckets = Array.from({ length: Math.ceil(rows.length / batch) }, (_, i) =>
      stats(rows.slice(i * batch, (i + 1) * batch)),
    );
  return (
    <div className="runTable networkInfo">
      <details>
        <summary>Test results by name</summary>
        <table>
          <thead>
            <tr>
              <th>Test</th>
              <th>Pass</th>
              <th>Fail</th>
              <th>Skip</th>
            </tr>
          </thead>
          <tbody>
            {Object.entries(
              Object.groupBy(
                rows.flatMap((r) => r.testOutcomes || []),
                (t) => t[0],
              ),
            ).map(([key, values]) => (
              <tr key={key}>
                <td>{key}</td>
                {["passed", "failed", "skipped"].map((k) => (
                  <td key={k}>{values.filter((x) => x[1] === k).length}</td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </details>
      <div className="latency">
        {buckets.map((x, i) => (
          <i
            key={i}
            style={{
              height: Math.max(2, (100 * (+x.max || 0)) / (+s.max || 1)) + "%",
              background: x.errors ? "var(--red)" : "var(--accent)",
            }}
            title={"Peak " + x.max + " ms · " + x.errors + " failed"}
          />
        ))}
      </div>
      <small>
        Peak latency per {batch} request(s) in execution order · red indicates
        failures
      </small>
      <table>
        <thead>
          <tr>
            {[
              "Request",
              "Runs",
              "Failures",
              "Median",
              "P95",
              "Max",
              "Data",
            ].map((k) => (
              <th key={k}>{k}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {Object.values(Object.groupBy(rows, (x) => x.id)).map((group) => {
            const metrics = stats(group);
            return (
              <tr key={group[0].id}>
                <td>
                  {group[0].method} {group[0].name}
                </td>
                <td>{group.length}</td>
                <td>{metrics.errors}</td>
                <td>{metrics.median} ms</td>
                <td>{metrics.p95} ms</td>
                <td>{metrics.max} ms</td>
                <td>{size(metrics.bytes)}</td>
              </tr>
            );
          })}
        </tbody>
      </table>
      {Object.entries(status).map(([k, v]) => (
        <div key={k} className="bar timing">
          {k}
          <progress max={rows.length} value={v.length} />
          {v.length}
        </div>
      ))}
    </div>
  );
}
function Recovery() {
  return Object.values(w.interrupted || {}).map((info) => {
    const saved = w.runners.find((x) => x.id === info.runner);
    const rows = w.history.filter((x) => x.group === info.group);
    const completed = new Map();
    for (const x of rows) {
      if (!completed.has(x.iteration)) completed.set(x.iteration, new Set());
      completed.get(x.iteration).add(x.id);
    }
    let first = 1;
    while (
      first <= info.iterations &&
      info.order.every((id) => completed.get(first)?.has(id))
    )
      first++;
    const dismiss = () => {
      delete w.interrupted[info.group];
      save();
    };
    async function recoverRun() {
      if (
        !(await ask(
          "Start again at iteration " +
            first +
            " with current requests, saved data and credentials? Partial steps, including writes, may run again. Script state is reset.",
          "Recover interrupted run",
          "Run remaining iterations",
        ))
      )
        return;
      const data = convertRows(rangeRows(saved.data, saved.range), saved.types);
      const steps = Array.from(
        { length: info.iterations - first + 1 },
        (_, i) => ({
          iteration: i + first,
          all: true,
          data: data?.[i + first - 1] ?? data?.at(-1) ?? {},
        }),
      );
      run = structuredClone(saved);
      const before = live;
      await send(
        {
          ...run,
          name: run.name + " · recovered",
          order: info.order,
          data: undefined,
          range: "",
          iterations: 1,
        },
        steps,
      );
      const done = new Set(live.map((x) => x.iteration + ":" + x.id));
      if (
        live !== before &&
        live.length &&
        live.every((x) => !x.bad) &&
        steps.every((s) =>
          info.order.every((id) => done.has(s.iteration + ":" + id)),
        )
      )
        dismiss();
    }
    return (
      <div key={info.group}>
        <h4>Interrupted · {saved?.name || "Removed runner"}</h4>
        <p>
          {new Date(info.time).toLocaleString()} · {rows.length} results saved
        </p>
        {saved && first <= info.iterations && (
          <button disabled={busy} onClick={() => recoverRun().catch(error)}>
            Recover from iteration {first}
          </button>
        )}
        <button disabled={busy} onClick={dismiss}>
          Dismiss
        </button>
      </div>
    );
  });
}
function CompareRuns({ rows }) {
  const [id, choose] = useState("");
  const groups = React.useMemo(
    () =>
      Object.groupBy(
        w.history.filter(
          (x) =>
            x.runner &&
            x.runner === rows[0]?.runner &&
            x.group !== rows[0]?.group,
        ),
        (x) => x.group,
      ),
    [rows, w.history.length],
  );
  if (!Object.keys(groups).length) return null;
  const prev = groups[id];
  const summary = (x) => {
    const s = stats(x);
    return (
      x.length +
      " requests · " +
      s.errors +
      " failed · " +
      s.p95 +
      " ms p95 · " +
      size(s.bytes)
    );
  };
  return (
    <details>
      <summary>Compare runs</summary>
      <Drop
        aria-label="Previous run"
        value={id}
        onChange={(e) => choose(e.target.value)}
      >
        <option value="">Select run</option>
        {Object.entries(groups).map(([k, x]) => (
          <option key={k} value={k}>
            {new Date(x[0].time).toLocaleString()} · {x[0].label}
          </option>
        ))}
      </Drop>
      {prev && (
        <>
          <p>Previous · {summary(prev)}</p>
          <p>Current · {summary(rows)}</p>
        </>
      )}
    </details>
  );
}
function FailedExport({ errors }) {
  const [progress, set] = useState("");
  return (
    <button
      disabled={!!progress || busy}
      onClick={async () => {
        const failed = [
          ...new Map(errors.map((x) => [x.iteration, x])).values(),
        ];
        try {
          const data = [];
          for (const row of failed) {
            set("Reading " + (data.length + 1) + " / " + failed.length);
            const detail = await api.detail(row.key);
            if (!detail?.retryInput?.data)
              throw Error(
                "Missing original data for iteration " + row.iteration,
              );
            data.push(detail.retryInput.data);
          }
          await download(data, "failed-iterations.json");
        } catch (e) {
          error(e);
        } finally {
          set("");
        }
      }}
    >
      {progress || "Export failed data"}
    </button>
  );
}
function Results() {
  const first = live[0],
    saved = resultViews.get(first);
  const [charts, showCharts] = useState(false),
    [only, set] = useState(saved?.only || false),
    [query, setQuery] = useState(saved?.query || ""),
    [iteration, choose] = useState(saved?.iteration || ""),
    [page, showPage] = useState(saved?.page || 0);
  const [searchBody, include] = useState(saved?.searchBody || false);
  React.useLayoutEffect(() => {
    const table = document.querySelector("article .runTable");
    if (table && saved) table.scrollTop = saved.top;
  }, []);
  const bodySearch = useBodySearch(live, query, searchBody && !busy, api);
  const [widths, grip] = useColumns("run", [76, 80, 74, 96, 80]);
  const filtered = live.filter(
    (x) =>
      (!query ||
        (searchBody && bodySearch.keys.has(x.key)) ||
        [x.name, x.method, x.url, x.reason, x.code]
          .join(" ")
          .toLowerCase()
          .includes(query.toLowerCase())) &&
      (!only || x.bad) &&
      (!iteration || String(x.iteration) === iteration),
  );
  const summary = React.useMemo(
    () => (busy ? null : stats(filtered)),
    [busy, query, iteration, only, live, live.length, searchBody, bodySearch],
  );
  const pageSize = 100;
  const pages = Math.ceil(filtered.length / pageSize);
  const current = busy
    ? Math.max(0, pages - 1)
    : Math.min(page, Math.max(0, pages - 1));
  const errors = live.filter((x) => x.bad),
    tests = live.reduce((n, x) => n + (x.tests || 0), 0);
  return (
    <>
      <div className="metrics">
        {[
          ["Requests", live.length],
          ["Passed", live.length - errors.length],
          ["Failed", errors.length],
          ["Tests", tests],
          [
            "Avg. time",
            Math.round(
              live.reduce((n, x) => n + (x.ms || 0), 0) / (live.length || 1),
            ) + " ms",
          ],
        ].map(([k, v]) => (
          <div key={k}>
            {k}
            <strong>{v}</strong>
          </div>
        ))}
      </div>
      {busy && (
        <progress value={live.length} max={Math.max(1, running.planned)} />
      )}
      <div className="bar">
        <h4>
          {busy ? (paused ? "Paused" : "Running…") : "Results"} · {live.length}{" "}
          requests · {errors.length} failed
        </h4>
        <i className="grow" />
        <label>
          <input
            type="checkbox"
            checked={only}
            onChange={() => {
              set(!only);
              showPage(0);
            }}
          />
          Failed only
        </label>
        {busy &&
          running &&
          !paused &&
          running.phase !== "pausing" &&
          live.length > 0 && (
            <small>
              About{" "}
              {Math.max(
                0,
                Math.ceil(
                  (((Date.now() - running.started) / live.length) *
                    (running.planned - live.length)) /
                    1000,
                ),
              )}{" "}
              s left
            </small>
          )}
        {busy && (
          <div className="bar playback">
            {paused && <span>Paused · Resume or stop this run</span>}
            {!running.phase && <span>Starting…</span>}
            {running.phase === "pausing" && (
              <span>Pausing after the current operation…</span>
            )}
            <button
              disabled={!["ready", "running", "paused"].includes(running.phase)}
              onClick={() => {
                const action = paused ? "resume" : "pause";
                running.phase = paused ? "resuming" : "pausing";
                update();
                api[action]().catch(error);
              }}
            >
              {paused ? <Play /> : <Pause />}
              {paused ? "Resume" : "Pause"}
            </button>
            <button
              className="red"
              onClick={() => {
                running.cancelled = true;
                api.cancel();
              }}
            >
              <Square /> Stop
            </button>
          </div>
        )}
      </div>
      {!busy && <CompareRuns rows={live} />}
      <div className="bar runfilters">
        <button onClick={() => showCharts(!charts)}>
          {charts ? "Requests" : "Statistics"}
        </button>
        <Drop
          value={iteration}
          onChange={(e) => {
            choose(e.target.value);
            showPage(0);
          }}
        >
          <option value="">All iterations</option>
          {[...new Set(live.map((x) => x.iteration))].map((i) => (
            <option key={i} value={i}>
              {"Iteration " + i}
            </option>
          ))}
        </Drop>
        <input
          aria-label="Search run results"
          placeholder={
            searchBody
              ? "Search requests and bodies"
              : "Name, URL, status or error"
          }
          value={query}
          onChange={(e) => {
            setQuery(e.target.value);
            showPage(0);
          }}
        />
        {!busy && (
          <label className="bodySearch">
            <input
              type="checkbox"
              checked={searchBody}
              onChange={(e) => {
                include(e.target.checked);
                showPage(0);
              }}
            />
            Sent bodies
          </label>
        )}
        <span>
          {bodySearch.progress ||
            (filtered.length !== live.length
              ? filtered.length + " of " + live.length + " · filtered export"
              : live[0]?.environment)}
        </span>
        <i className="grow" />
        {!charts && pages > 1 && (
          <>
            <button
              aria-label="Previous results"
              disabled={busy || current === 0}
              onClick={() => showPage(current - 1)}
            >
              <ArrowLeft />
            </button>
            {current + 1} / {pages}
            <button
              aria-label="Next results"
              disabled={busy || current + 1 === pages}
              onClick={() => showPage(current + 1)}
            >
              <ArrowRight />
            </button>
          </>
        )}
      </div>
      {summary && filtered.length > 0 && (
        <div className="runSummary">
          <b>
            {(
              (100 * (filtered.length - summary.errors)) /
              filtered.length
            ).toFixed(1)}
            % passed
          </b>
          <span className="outcomes">
            <i
              style={{
                width:
                  (100 * (filtered.length - summary.errors)) / filtered.length +
                  "%",
              }}
            />
          </span>
          {charts && (
            <span>
              Min <b>{summary.min} ms</b>
            </span>
          )}
          <span>
            Median <b>{summary.median} ms</b>
          </span>
          <span>
            P95 <b>{summary.p95} ms</b>
          </span>
          {charts && (
            <span>
              P99 <b>{summary.p99} ms</b>
            </span>
          )}
          <span>
            Max <b>{summary.max} ms</b>
          </span>
          <span>{size(summary.bytes)}</span>
          {filtered.some((x) => x.attempt > 1) && (
            <span>
              Retries <b>{filtered.filter((x) => x.attempt > 1).length}</b>
            </span>
          )}
        </div>
      )}

      {charts ? (
        <RunStats rows={filtered} />
      ) : (
        <div
          className="runTable"
          style={{
            "--runColumns":
              widths[0] +
              "px minmax(180px,1fr) " +
              widths
                .slice(1)
                .map((w) => w + "px")
                .join(" "),
            "--runWidth": widths.reduce((sum, n) => sum + n, 0) + 266 + "px",
          }}
        >
          <div className="runLine">
            {[
              "Iteration",
              "Request",
              "Status",
              "Tests",
              "Duration",
              "Size",
            ].map((k, i) => (
              <span key={k}>
                {k}
                {i !== 1 && grip(i ? i - 1 : i, k)}
              </span>
            ))}
          </div>
          {filtered
            .slice(current * pageSize, (current + 1) * pageSize)
            .map((x) => (
              <button
                disabled={busy}
                className="entry runLine"
                key={x.key}
                onClick={(e) => {
                  resultViews.set(first, {
                    only,
                    query,
                    iteration,
                    page,
                    searchBody,
                    top: e.currentTarget.parentElement.scrollTop,
                  });
                  inspectEntry(x).catch(error);
                }}
                title={redact(x.url)}
              >
                <span>
                  {x.iteration}
                  {x.attempt > 1 && <small> · #{x.attempt}</small>}
                </span>
                <span className="runDetail">
                  <strong>
                    <Method m={x.method} />
                    {x.name}
                  </strong>
                  <small>{redact(x.url)}</small>
                  {x.reason && <small className="red">{x.reason}</small>}
                </span>
                <b
                  className={
                    !x.code || x.code >= 400
                      ? "red"
                      : x.code >= 300
                        ? "pendingRun"
                        : "green"
                  }
                >
                  {x.code || "Error"}
                </b>
                <span>{x.tests ? testSummary(x) : "—"}</span>
                <span>{x.ms ?? "–"} ms</span>
                <span>{size(x.bytes)}</span>
              </button>
            ))}
          {!filtered.length && (
            <p>
              {bodySearch.progress ||
                (busy ? "Waiting for results…" : "No matching results")}
            </p>
          )}
        </div>
      )}
      <footer>
        {!busy && !bodySearch.progress && run && (
          <>
            <button
              onClick={() => {
                run = structuredClone(run);
                show("Runner");
              }}
            >
              Edit runner
            </button>
            {!!filtered.some((x) => x.bad) && (
              <button
                onClick={() =>
                  retryFailed(filtered.filter((x) => x.bad)).catch(error)
                }
              >
                Retry failed
              </button>
            )}
            {filtered.some((x) => x.bad) && (
              <button
                onClick={() =>
                  retryFailed(
                    filtered.filter((x) => x.bad),
                    true,
                  ).catch(error)
                }
              >
                Retry iterations
              </button>
            )}
            {!!errors.length && (
              <button
                onClick={() => {
                  run = {
                    ...structuredClone(run),
                    id: uid(),
                    name: run.name + " · failed steps",
                    order: [
                      ...new Set(
                        filtered.filter((x) => x.bad).map((x) => x.id),
                      ),
                    ],
                  };
                  show("Runner");
                }}
              >
                Select failed steps
              </button>
            )}
          </>
        )}
        {!busy && !bodySearch.progress && filtered.some((x) => x.bad) && (
          <FailedExport errors={filtered.filter((x) => x.bad)} />
        )}
        <i className="grow" />
        <button
          disabled={busy || !!bodySearch.progress || !filtered.length}
          onClick={() =>
            download(
              () =>
                Papa.unparse(
                  filtered.map((x) => ({
                    runner: x.label,
                    collection: x.collection,
                    environment: x.environment,
                    timeUTC: x.time ? new Date(x.time).toISOString() : "",
                    iteration: x.iteration,
                    attempt: x.attempt || 1,
                    name: x.name,
                    method: x.method,
                    url: redact(x.url),
                    code: x.code,
                    outcome: x.bad ? "Failed" : "Passed",
                    ms: x.ms,
                    bytes: x.bytes,
                    tests: x.tests,
                    failures: x.failures,
                    skipped:
                      x.testOutcomes?.filter((t) => t[1] === "skipped")
                        .length || 0,
                    reason: redact(x.reason),
                    assertions: JSON.stringify(x.testOutcomes || [], (_, v) =>
                      redact(v),
                    ),
                  })),
                  { escapeFormulae: true },
                ),
              "results.csv",
            )
          }
        >
          Export CSV
        </button>
        <button
          disabled={busy || !!bodySearch.progress || !filtered.length}
          onClick={() =>
            download(
              () => htmlReport(filtered, live.length),
              "requests-report.html",
            )
          }
        >
          HTML report
        </button>
        <button
          disabled={busy || !!bodySearch.progress || !filtered.length}
          onClick={() => exportEntries(filtered)}
        >
          Export results
        </button>
      </footer>
    </>
  );
}
function Quick() {
  const [index, focus] = useState(0);
  React.useLayoutEffect(() => {
    document
      .querySelector(".Quick-search .entry.on")
      ?.scrollIntoView({ block: "nearest" });
  }, [index]);
  const items = [
    ...tree()
      .filter((x) => x.item.request)
      .map((x) => ({
        label: name(x.item),
        detail: name(x.path[0]) + " / " + urlString(x.item.request.url),
        action: () => open(x.item),
      })),
    ...w.envs.map((x) => ({
      label: x.name,
      detail: "Switch environment",
      action: () => {
        w.env = x.id;
        modal = "";
        save();
      },
    })),
    ...w.runners.map((x) => ({
      label: x.name,
      detail: "Runner",
      action: () => {
        run = structuredClone(x);
        show("Runner");
      },
    })),
  ].filter((x) =>
    (x.label + " " + x.detail).toLowerCase().includes(draft.toLowerCase()),
  );
  return (
    <>
      <input
        autoFocus
        placeholder="Search requests, environments and runners"
        value={draft}
        onChange={(e) => {
          focus(0);
          draft = e.target.value;
          update();
        }}
        onKeyDown={(e) => {
          if (e.key === "Enter") items[index]?.action();
          const size = Math.min(items.length, 100);
          if (size && ["ArrowDown", "ArrowUp"].includes(e.key)) {
            e.preventDefault();
            focus((index + (e.key === "ArrowDown" ? 1 : -1) + size) % size);
          }
        }}
      />
      {!items.length && <p>No results</p>}
      {items.slice(0, 100).map((x, i) => (
        <button
          key={i}
          className={"entry " + (index === i ? "on" : "")}
          onClick={x.action}
        >
          {x.label}
          <small>{x.detail}</small>
        </button>
      ))}
    </>
  );
}
function HistoryNotes({ entry }) {
  if (!entry) return null;
  return (
    <details className="historyNotes">
      <summary>Notes and tags {entry.favorite ? "★" : ""}</summary>
      <div className="bar">
        <button
          onClick={() => {
            entry.favorite = !entry.favorite;
            save();
          }}
        >
          {entry.favorite ? "Unfavorite" : "Favorite"}
        </button>
        {field(entry, "tags", "Tags")}
        {field(entry, "note", "Note")}
      </div>
    </details>
  );
}
function Comparison() {
  const [semantic, setSemantic] = useState(false),
    [ignore, setIgnore] = useState("");
  const formatted = (r) => {
    if (semantic)
      try {
        return canonical(r.body, ignore);
      } catch {}
    return pretty(r.body) || r.error || "";
  };
  const texts = compareData.map((r) =>
    compareView === "Response"
      ? formatted(r)
      : stringify(compareView === "Headers" ? r.headers : r.sent) || "",
  );
  const blocks = diffLines(texts[0], texts[1], { timeout: 800 }) || [
    { removed: true, value: texts[0] },
    { added: true, value: texts[1] },
  ];
  const rows = [];
  for (let i = 0; i < blocks.length; i++) {
    const b = blocks[i],
      left = b.added ? "" : b.value,
      right = b.removed
        ? blocks[i + 1]?.added
          ? blocks[++i].value
          : ""
        : b.value;
    rows.push(
      <div
        key={i}
        className={"diff " + (b.added || b.removed ? "changed" : "")}
      >
        <code>{left}</code>
        <code>{right}</code>
      </div>,
    );
  }
  return (
    <>
      <div className="bar">
        {compareView === "Response" && (
          <>
            <label className="option">
              <input
                type="checkbox"
                checked={semantic}
                onChange={(e) => setSemantic(e.target.checked)}
              />
              Compare JSON by key
            </label>
            {semantic && (
              <input
                placeholder="Ignore keys · id, timestamp"
                value={ignore}
                onChange={(e) => setIgnore(e.target.value)}
              />
            )}
          </>
        )}
        {["Response", "Headers", "Request"].map((k) => (
          <button
            key={k}
            className={k === compareView ? "on" : ""}
            onClick={() => {
              compareView = k;
              update();
            }}
          >
            {k}
          </button>
        ))}
      </div>
      <div className="split">
        {compareData.map((r, j) => (
          <section key={j}>
            <h4>
              {r.code} · {r.ms} ms · {size(r.bytes)} ·{" "}
              {r.time ? new Date(r.time).toLocaleString() : "No timestamp"}
            </h4>
            <p className="truncate">{redact(r.url)}</p>
          </section>
        ))}
      </div>
      {texts[0] === texts[1] && <p>No differences</p>}
      {rows}
    </>
  );
}
function size(n = 0) {
  return n < 1024
    ? n + " B"
    : n < 1048576
      ? (n / 1024).toFixed(1) + " KB"
      : (n / 1048576).toFixed(2) + " MB";
}
async function copySentCurl(r) {
  if (!r?.sent) throw Error("No saved request");
  const text = sentCurl(r);
  if (
    await ask(
      "This POSIX command includes resolved values and may contain cookies or credentials. Copy to the clipboard?",
      "Copy captured cURL",
      "Copy cURL",
    )
  ) {
    await navigator.clipboard.writeText(text);
    toast("cURL copied");
  }
}
async function replaySent(r) {
  if (!r?.sent) return;
  if (
    !(await ask(
      "Open the original URL, headers and body in a separate tab? Resolved values can include sensitive data. Review before sending.",
      "Prepare replay",
      "Open copy",
    ))
  )
    return;
  const req = structuredClone(r.sent);
  req.auth = { type: "noauth" };
  req.header = (req.header || []).filter(
    (h) =>
      !["host", "content-length", "connection", "transfer-encoding"].includes(
        h.key.toLowerCase(),
      ),
  );
  const copy = looseRoot();
  const x = { id: uid(), request: req, name: r.name + " · replay" };
  copy.item.push(x);
  open(x);
}
function SentRequest({ r }) {
  const [tab, pick] = useState(r.sent?.body ? "Body" : "Params"),
    [showAll, toggle] = useState(false);
  const sent = r.sent || {},
    body = sent.body,
    url = r.url || "",
    vars = r.variables || capturedVariables(r.snapshot?.request, sent, url);
  const [all, loadAll] = useState(false);
  const raw =
    tab === "Body"
      ? (body?.raw ?? JSON.stringify(body?.[body?.mode] ?? body, null, 2))
      : "";
  const clipped = !all && raw?.length > 256 * 1024;
  const display = clipped ? raw.slice(0, 128 * 1024) : raw;
  const headers = r.hops?.[0]?.request?.headers || sent.header || [];
  let params = [];
  try {
    params = [...new URL(showAll ? url : redact(url)).searchParams];
  } catch {}
  const values =
    tab === "Variables"
      ? vars.map((x) => [x.key, x.value, x.location])
      : tab === "Params"
        ? params
        : Array.isArray(headers)
          ? headers.map((x) =>
              Array.isArray(x) ? x : [x.key || x.name, x.value],
            )
          : Object.entries(headers);
  return (
    <section className="request sentPane">
      <div className="bar">
        <History />
        <strong>Sent request</strong>
        <small>{new Date(r.time).toLocaleString()}</small>
        <i className="grow" />
        {r.sent && (
          <button onClick={() => replaySent(r).catch(error)}>Open copy</button>
        )}
        {r.sent && (
          <button onClick={() => copySentCurl(r).catch(error)}>
            <Copy />
            Copy cURL
          </button>
        )}
        {icon(showAll ? EyeOff : Eye, "Toggle sent values", () =>
          toggle(!showAll),
        )}
        <button
          onClick={() => {
            fromHistory = false;
            result = responses.get(w.active);
            update();
          }}
        >
          Back to editor
        </button>
      </div>
      <div className="bar sentUrl">
        <Method m={r.method} />
        <code>{showAll ? url : redact(url)}</code>
      </div>
      <div className="bar sentTabs">
        {["Body", "Params", "Headers", "Variables", "Changes"].map((k) => (
          <button key={k} aria-pressed={tab === k} onClick={() => pick(k)}>
            {k}
          </button>
        ))}
      </div>
      <div className="sentData">
        {tab === "Changes" ? (
          <SentDiff row={r} reveal={showAll} />
        ) : tab === "Body" ? (
          <>
            {clipped && (
              <button onClick={() => loadAll(true)}>
                Showing first 128 Ki characters · Load full request
              </button>
            )}
            <pre>
              {raw ? (showAll ? display : redact(display)) : "No recorded body"}
            </pre>
          </>
        ) : values.length ? (
          values.map(([k, v, loc], i) => (
            <div className="pairLine" key={i}>
              <code>{k}</code>
              <span>
                {showAll
                  ? String(v)
                  : privateName.test(k)
                    ? "••••••"
                    : redact(String(v))}
              </span>
              <small>{loc}</small>
            </div>
          ))
        ) : (
          <p>No recorded {tab.toLowerCase()}</p>
        )}
      </div>
    </section>
  );
}
function Response() {
  const [full, showFull] = useState(false),
    [path, setPath] = useState(""),
    [mode, setMode] = useState("Pretty"),
    [revealed, reveal] = useState(false);
  const [child, chooseChild] = useState(-1),
    [format, setFormat] = useState("Auto"),
    [charset, setCharset] = useState("Auto");
  const r = result?.scriptRequests?.[child] || result;
  React.useEffect(() => reveal(false), [r]);
  const expand = icon(
    view === "response" ? Shrink : Expand,
    "Toggle response size",
    () => {
      view = view === "response" ? "split" : "response";
      update();
    },
  );
  if (!r)
    return (
      <>
        <div className="bar responseTitle">
          <strong>Response</strong>
          {expand}
        </div>
        <div className="empty" role="status">
          <Send />
          <strong>{busy ? "Sending request…" : "Ready to send"}</strong>
          {!busy && (
            <span>
              Press <kbd>Ctrl</kbd> + <kbd>Enter</kbd> to send this request
            </span>
          )}
        </div>
      </>
    );
  const content =
    r.headers?.find((h) => h.key.toLowerCase() === "content-type")?.value || "";
  const mime = content.split(";")[0].trim().toLowerCase();
  const kind =
    format === "Auto"
      ? /json/i.test(content) || /^\s*[\[{]/.test(r.body || "")
        ? "JSON"
        : /html/i.test(content)
          ? "HTML"
          : /xml/i.test(content)
            ? "XML"
            : "Text"
      : format;
  const isJson = kind === "JSON",
    isMarkup = ["HTML", "XML"].includes(kind);
  const bytes = () =>
    r.binary
      ? Uint8Array.fromBase64(r.binary)
      : new TextEncoder().encode(r.body || "");
  const decoded =
    charset === "Auto"
      ? r.body || ""
      : new TextDecoder(charset).decode(bytes());
  const canPreview =
    kind === "HTML" ||
    /^(image\/(png|jpeg|gif|webp)|audio\/[a-z0-9.+-]+|video\/[a-z0-9.+-]+|application\/pdf)$/.test(
      mime,
    );
  const hide = (k, v) =>
    !revealed &&
    typeof v === "string" &&
    /token|secret|password|authorization|cookie|api.?key|privatekey|signature/i.test(
      k,
    )
      ? "••••••"
      : v;
  const sent =
    resultTab === "Request"
      ? JSON.parse(JSON.stringify(r.sent || {}, hide))
      : {};
  if (!revealed)
    for (const h of [
      ...(sent.header || []),
      ...Object.values(sent.auth || {})
        .filter(Array.isArray)
        .flat(),
    ])
      if (
        h &&
        typeof h === "object" &&
        /authorization|token|key|cookie|pass|secret|value/i.test(h.key)
      )
        h.value = "••••••";
  const data = {
    get Details() {
      return stringify(details(r, revealed));
    },
    get Timing() {
      return stringify(details(r, false));
    },
    Request: revealed ? stringify(sent) : redact(stringify(sent)),
    get Visualize() {
      return stringify(r.visualizer?.data);
    },
    Headers: r.headers
      ?.map((h) => h.key + ": " + hide(h.key, h.value))
      .join("\n"),
    Cookies: revealed
      ? stringify(r.cookies || [])
      : "Reveal to inspect cookies",
    Console:
      [...(r.logs || []), r.scriptStack]
        .filter(Boolean)
        .map((x) => (revealed ? x : redact(x)))
        .join("\n") || "No logs",
    Tests:
      r.tests
        .map(
          (x) =>
            (x.skip ? "SKIP" : x.pass ? "PASS" : "FAIL") +
            "  " +
            x.name +
            " " +
            (x.error || ""),
        )
        .join("\n") || "No tests",
  };
  const limited =
    resultTab === "Body" && !full && r.body?.length > 2 * 1024 * 1024;
  let text =
      data[resultTab] ??
      (limited
        ? decoded.slice(0, 128 * 1024)
        : mode === "Hex"
          ? hex(bytes())
          : mode === "Raw" || !isJson
            ? decoded
            : pretty(decoded)) ??
      "",
    table,
    invalid;
  if (resultTab === "Body" && !limited && isMarkup && mode === "Pretty")
    try {
      text = markup(decoded, kind.toLowerCase(), path);
    } catch (e) {
      invalid = e.message;
    }
  let treeValue;
  if (
    resultTab === "Body" &&
    !limited &&
    isJson &&
    (path || mode === "Table" || mode === "Tree")
  )
    try {
      const original = parseDocument(decoded),
        obj = path
          ? JSONPath({ path, json: original, eval: false, wrap: false })
          : original;
      treeValue = obj;
      text = stringify(obj) ?? "No matching values";
      if (mode === "Table") {
        const rows = Array.isArray(obj) ? obj : [obj];
        table = rows.map((x) =>
          typeof x === "object" && x ? x : { value: x },
        );
      }
    } catch (e) {
      invalid = e.message;
    }
  const links =
    resultTab === "Body" && !limited && mode === "Pretty"
      ? [
          ...new Set(
            (decoded.match(/https?:\/\/[^\s<>"'\x60\\]+/gi) || []).slice(0, 40),
          ),
        ]
      : [];
  const cols = table ? [...new Set(table.flatMap((x) => Object.keys(x)))] : [];
  const body = resultTab === "Body";
  function inspect(tab) {
    resultTab = tab;
    reveal(false);
    update();
  }
  const searchable = body && !["Tree", "Table", "Preview"].includes(mode);
  const detected =
    content.match(/charset\s*=\s*["']?([\w-]+)/i)?.[1]?.toUpperCase() ||
    (/json/i.test(content) ? "UTF-8" : "Encoding");
  return (
    <>
      {fromHistory && child === -1 && (
        <div className="bar history">
          <History />
          <span className="snapshotLabel">Snapshot</span>
          <HistoryNotes entry={w.history.find((x) => x.key === focusedKey)} />
          {new Date(r.time).toLocaleString()}
          <strong title={revealed ? r.url : redact(r.url)}>
            {r.environment} / {r.method} {revealed ? r.url : redact(r.url)}
          </strong>
          <button
            onClick={() => {
              const n = structuredClone(
                r.snapshot || { request: r.sent, name: r.name },
              );
              n.id = uid();
              const c =
                w.collections.find((x) => name(x) === r.collection) ||
                w.collections[0];
              c.item.push(n);
              open(n);
            }}
          >
            Copy template
          </button>
          {view === "response" &&
            icon(RefreshCw, "Load sent request for replay", () =>
              replaySent(r).catch(error),
            )}
          {r.runner &&
            icon(ArrowLeft, "Back to run", () => {
              if (trail().past.at(-1)?.group === r.group) goBack();
              else reopenRun(r.group);
            })}
          {icon(Trash2, "Delete result", () =>
            erase(w.history.filter((x) => x.key === focusedKey)),
          )}
        </div>
      )}
      <div className="bar responseTitle">
        {result.scriptRequests?.length ? (
          <Drop
            aria-label="Exchange"
            value={child}
            onChange={(e) => {
              chooseChild(+e.target.value);
              resultTab = "Body";
              setMode("Pretty");
              setFormat("Auto");
              setCharset("Auto");
              setPath("");
              showFull(false);
              reveal(false);
            }}
          >
            <option value="-1">Main response</option>
            {result.scriptRequests.map((sub, i) => (
              <option value={i} key={i}>
                {"Script " +
                  (i + 1) +
                  " · " +
                  (sub.method || "HTTP") +
                  " " +
                  (sub.code || "Error")}
              </option>
            ))}
          </Drop>
        ) : (
          <strong>{r.example ? "Saved · " + r.example : "Response"}</strong>
        )}
        {hit()?.item.id === r.id && !!r.code && !r.omitted && !r.example && (
          <button
            className="saveExample"
            onClick={() => storeExample(hit().item, r)}
          >
            <Save /> Save response
          </button>
        )}
        <StatusMetric row={r} open={() => inspect("Details")} />
        <button
          title={r.time ? new Date(r.time).toISOString() : "Example"}
          onClick={() => {
            resultTab = "Details";
            reveal(false);
            update();
          }}
        >
          {r.time ? new Date(r.time).toLocaleTimeString() : "Example"}
        </button>
        <NetworkMetrics row={r} open={inspect} size={size} />
        {expand}
      </div>
      <div className="tabs">
        {[
          "Body",
          "Headers",
          "Cookies",
          "Tests",
          "Console",
          "Request",
          "Timing",
          "Details",
          ...(r.visualizer ? ["Visualize"] : []),
        ].map((k) => (
          <button
            key={k}
            aria-pressed={resultTab === k}
            className={resultTab === k ? "active" : ""}
            onClick={() => {
              resultTab = k;
              reveal(false);
              update();
            }}
          >
            {k}
            {k === "Headers" && r.headers?.length > 0 && (
              <small>{r.headers.length}</small>
            )}
            {k === "Tests" && r.tests.length > 0 && (
              <small
                className={
                  r.tests.some((x) => !x.pass && !x.skip) ? "red" : "green"
                }
              >
                {r.tests.filter((x) => x.pass && !x.skip).length}/
                {r.tests.length}
              </small>
            )}
          </button>
        ))}
        <i className="grow" />
        {!body &&
          ["Headers", "Cookies", "Request", "Details", "Console"].includes(
            resultTab,
          ) &&
          icon(revealed ? EyeOff : Eye, "Toggle sensitive fields", () =>
            reveal(!revealed),
          )}
        {searchable &&
          icon(Search, "Find in response (Ctrl+F)", () => {
            const node = document.querySelector(".output .cm-content");
            node?.focus();
            node?.dispatchEvent(
              new KeyboardEvent("keydown", {
                key: "f",
                code: "KeyF",
                ctrlKey: true,
                bubbles: true,
                cancelable: true,
              }),
            );
          })}
        <CopyText text={limited ? r.body : text} />
        {!r.omitted &&
          icon(
            Download,
            "Download response",
            () =>
              !r.omitted &&
              download(
                r.binary ? Uint8Array.fromBase64(r.binary) : r.body || "",
                isJson ? "response.json" : "response.bin",
              ),
          )}
      </div>
      {r.omitted && <p>Body omitted by history settings.</p>}
      {r.error && (
        <p role="alert" className="red">
          {r.error}
          <small style={{ display: "block" }}>{networkHint(r.error)}</small>
        </p>
      )}
      {r.decodingWarning && (
        <p className="red">
          Some bytes could not be decoded. Download the original response to
          inspect its encoding.
        </p>
      )}
      {limited && (
        <div className="bar bodyTools">
          <span>
            Large response · raw excerpt. Copy and download include the full
            body.
          </span>
          <button onClick={() => showFull(true)}>Load full body</button>
        </div>
      )}
      {body && !limited && (
        <div className="bar bodyTools">
          {(isJson || isMarkup) &&
            !["Raw", "Hex", "Preview"].includes(mode) && (
              <input
                placeholder={
                  isJson
                    ? "Filter with JSONPath  ·  $.data"
                    : "Filter with XPath · //item"
                }
                value={path}
                aria-label="Filter response"
                aria-invalid={!!invalid}
                onChange={(e) => setPath(e.target.value)}
              />
            )}
          {path && icon(X, "Clear response filter", () => setPath(""))}
          <i className="grow" />
          {isJson && path && !invalid && (
            <button
              onClick={() => {
                selected = { path, text, id: r.id };
                show("Extract variable");
              }}
            >
              Extract
            </button>
          )}
          <small>{content.split(";")[0]}</small>
          <div className="viewChoices">
            <Drop
              aria-label="Response format"
              display={format === "Auto" ? kind : format}
              value={format}
              onChange={(e) => {
                setFormat(e.target.value);
                setPath("");
                setMode("Pretty");
              }}
            >
              {["Auto", "JSON", "XML", "HTML", "Text"].map((v) => (
                <option key={v}>{v}</option>
              ))}
            </Drop>
            <Drop
              aria-label="Response encoding"
              display={charset === "Auto" ? detected : charset.toUpperCase()}
              value={charset}
              onChange={(e) => setCharset(e.target.value)}
            >
              {[
                "Auto",
                "utf-8",
                "utf-16le",
                "utf-16be",
                "windows-1252",
                "windows-1251",
                "shift_jis",
                "gb18030",
              ].map((v) => (
                <option key={v}>{v}</option>
              ))}
            </Drop>
            <Drop
              aria-label="Response view"
              value={mode}
              onChange={(e) => {
                setMode(e.target.value);
                if (["Hex", "Raw", "Preview"].includes(e.target.value))
                  setPath("");
              }}
            >
              {[
                "Pretty",
                "Raw",
                "Hex",
                ...(isJson ? ["Table", "Tree"] : []),
                ...(canPreview ? ["Preview"] : []),
              ].map((k) => (
                <option key={k}>{k}</option>
              ))}
            </Drop>
          </div>
        </div>
      )}
      {!!links.length && (
        <details>
          <summary>Open link as request · {links.length}</summary>
          {links.map((url) => (
            <button
              key={url}
              className="wide truncate"
              onClick={() => {
                const parent = hit()?.path.at(-1) || w.collections[0];
                if (!parent) return;
                const x = newRequest("Linked request");
                x.request.url = url;
                x.request.auth = { type: "noauth" };
                parent.item.push(x);
                (w.pending ??= {})["r:" + x.id] = { fresh: true };
                open(x);
              }}
            >
              {url}
            </button>
          ))}
        </details>
      )}
      {invalid && (
        <p role="alert" className="red">
          {invalid}
        </p>
      )}
      <div className="scroll output">
        {body && !r.omitted && !r.error && !r.body && !r.binary && (
          <div className="blankBody" role="status">
            {r.code === 204
              ? "204 · No content"
              : r.method === "HEAD"
                ? "HEAD · Headers only"
                : "Empty response body"}
          </div>
        )}
        {resultTab === "Visualize" && r.visualizer ? (
          <Visualizer item={r.visualizer} />
        ) : resultTab === "Tests" ? (
          <TestResults key={child} tests={r.tests} />
        ) : resultTab === "Headers" ? (
          <HeaderList
            row={r}
            show={revealed}
            saveValue={(key, value) =>
              addVariable(key, false, hit()?.path[0], undefined, value)
            }
          />
        ) : resultTab === "Timing" ? (
          <Timing row={r} />
        ) : body && mode === "Tree" && treeValue !== undefined ? (
          <JsonNode
            assign={(key, v) =>
              addVariable(
                key,
                false,
                hit()?.path[0],
                undefined,
                typeof v === "string" ? v : JSON.stringify(v),
              )
            }
            value={treeValue}
            path={path || "$"}
            select={setPath}
          />
        ) : body && mode === "Preview" ? (
          <Preview
            key={r.time + "-" + child}
            type={kind === "HTML" ? "text/html" : mime}
            text={decoded}
            binary={r.binary}
          />
        ) : body && table ? (
          <table>
            <thead>
              <tr>
                {cols.map((k) => (
                  <th key={k}>{k}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {table.map((x, i) => (
                <tr key={i}>
                  {cols.map((k) => (
                    <td key={k}>
                      {typeof x[k] === "object"
                        ? JSON.stringify(x[k])
                        : String(x[k] ?? "")}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        ) : (
          <Code
            language={
              body && mode === "Pretty"
                ? isJson
                  ? "json"
                  : kind === "XML"
                    ? "xml"
                    : kind === "HTML"
                      ? "html"
                      : "text"
                : resultTab === "Request"
                  ? "json"
                  : "text"
            }
            value={text}
          />
        )}
      </div>
    </>
  );
}
async function closeTab(id) {
  const change = pending(id),
    t = tree().find((y) => y.item.id === id);
  if (change && t) {
    const answer = await ask(
      "Save changes to " + name(t.item) + " before closing?",
      "Unsaved changes",
      "Save",
    );
    if (!answer) return;
    if (answer === true) return commit(t.item, true);
    const items = t.path.at(-1).item;
    items.splice(
      items.indexOf(t.item),
      1,
      ...(change.original ? [change.original] : []),
    );
    delete w.pending["r:" + id];
    if (change.fresh) responses.delete(id);
  }
  finishClose(id);
}
function finishClose(id) {
  w.tabs = w.tabs.filter((t) => t !== id);
  w.closed = [id, ...(w.closed || [])];
  if (id === w.active) {
    w.active = w.tabs.at(-1);
    result = responses.get(w.active);
    fromHistory = false;
    panel = w.lastPanels?.[w.active] || panels.get(w.active) || "Params";
  }
  save();
}
function switchWorkspace() {
  if (state.active === "+") {
    state.active = w.id;
    show("New workspace");
    return;
  }
  w = state.spaces.find((x) => x.id === state.active);
  result = null;
  responses.clear();
  panel = w.lastPanels?.[w.active] || "Params";
  fromHistory = false;
  filters = {};
  select("Collections", false, false);
  save();
}
function choosePanel(k) {
  panel = k;
  panels.set(w.active, k);
  (w.lastPanels ??= {})[w.active] = k;
  api.save(state).catch(error);
  update();
}
function leaveEnvironments() {
  if (trail().past.at(-1) && trail().past.at(-1).section !== "Environments")
    goBack();
  else select("Collections");
}
function toggleSidebar() {
  if (section === "Environments") {
    leaveEnvironments();
    return;
  }
  side = !side;
  state.hideSidebar = !side;
  save();
}
let runnerFull = false;
// Consume the first Escape before the dialog's dismiss listener runs.
window.addEventListener(
  "keydown",
  (e) => {
    if (
      e.key !== "Escape" ||
      !runnerFull ||
      askState ||
      e.isComposing ||
      document.querySelector(".popover,.suggest")
    )
      return;
    e.preventDefault();
    e.stopPropagation();
    runnerFull = false;
    update();
  },
  true,
);
function App() {
  const isRunner = ["Runner", "Run results"].includes(modal);
  if (!isRunner) runnerFull = false;
  React.useEffect(() => {
    if (runnerFull) {
      api.fullscreen(true);
      return () => {
        api.fullscreen(false);
      };
    }
  }, [runnerFull]);
  React.useEffect(() => {
    if (sessionStorage.getItem("justRestored")) {
      sessionStorage.removeItem("justRestored");
      toast("All workspaces restored");
    }
  }, []);
  React.useEffect(() => {
    api.appearance(!!state.light).catch(error);
  }, [state.light]);
  const directory = section === "Environments";
  const tabItems = new Map(tree().map((x) => [x.item.id, x.item]));
  const [, draw] = useState(0);
  redraw = draw;
  document.documentElement.dataset.theme = state.light ? "light" : "dark";
  const item = hit()?.item,
    r = item?.request,
    c = hit()?.path[0] || w.collections[0];
  remember(item);
  const counts = {
    Headers: r?.header?.length,
    Params:
      r?.url?.query?.length ??
      urlString(r?.url)
        .split("#")[0]
        .split("?")
        .slice(1)
        .join("?")
        .split("&")
        .filter(Boolean).length,
    Body: r?.body?.mode ? "•" : "",
    Scripts: item?.event?.length,
    Authorization: r?.auth?.type ? "•" : "",
  };
  return (
    <>
      <header className="top" inert={!!modal || busy}>
        <div className="logo">
          <Layers />
          Requests
        </div>
        <div className="navArrows">
          <button
            aria-label="Go back"
            title="Back (Alt+Left)"
            disabled={!trail().past.length}
            onClick={goBack}
          >
            <ArrowLeft />
          </button>
          <button
            aria-label="Go forward"
            title="Forward (Alt+Right)"
            disabled={!trail().future.length}
            onClick={goForward}
          >
            <ArrowRight />
          </button>
        </div>
        {busy ? (
          <span>{w.name}</span>
        ) : (
          pick(
            state,
            "active",
            state.spaces.concat({ id: "+", name: "+ New workspace" }),
            switchWorkspace,
          )
        )}
        <i className="grow" />
        <button className="quick" onClick={() => show("Quick search")}>
          <Search />
          <span>Search workspace</span>
          <kbd>Ctrl K</kbd>
        </button>
        <i className="grow" />
        <button onClick={() => show("Import")}>
          <ArrowDownToLine />
          Import
        </button>
        <button onClick={() => beginRunner(c)}>
          <Play />
          Runner
        </button>
        {icon(
          state.light ? Moon : Sun,
          state.light ? "Dark theme" : "Light theme",
          () => {
            state.light = !state.light;
            save();
          },
        )}
        {icon(Database, "Full backup", () => show("Full backup"))}
        {icon(Settings2, "Preferences", () => show("Preferences"))}
      </header>
      <main inert={!!modal} className={w.compact ? "compact" : ""}>
        <nav
          aria-label="Workspace"
          className={state.expandedNav ? "expandedNav" : ""}
        >
          {!directory && (
            <button
              aria-label="Toggle sidebar"
              title="Toggle sidebar (Ctrl+B)"
              aria-expanded={side}
              onClick={toggleSidebar}
            >
              {side ? <PanelLeftClose /> : <PanelLeftOpen />}
              {state.expandedNav && (side ? "Collapse" : "Expand")}
            </button>
          )}
          <button
            className="navToggle"
            aria-label="Expand navigation"
            aria-expanded={!!state.expandedNav}
            title={
              state.expandedNav ? "Collapse navigation" : "Expand navigation"
            }
            onClick={() => {
              state.expandedNav = !state.expandedNav;
              save();
            }}
          >
            {state.expandedNav ? <ChevronLeft /> : <ChevronRight />}
            {state.expandedNav && "Icons only"}
          </button>
          {[Layers, Boxes, History, Play].map((I, i) => {
            const s = ["Collections", "Environments", "History", "Runners"][i];
            return (
              <button
                key={s}
                title={s}
                aria-label={s}
                aria-pressed={section === s}
                onClick={() => {
                  if (s !== section || !side) select(s, true);
                }}
                className={section === s ? "on" : ""}
              >
                <I />
                {state.expandedNav && s}
              </button>
            );
          })}
          <i className="grow" />
          <button
            title="Cookies"
            aria-label="Cookies"
            onClick={() => show("Cookies")}
          >
            <Cookie />
            {state.expandedNav && "Cookies"}
          </button>
        </nav>
        {directory ? (
          <EnvironmentDirectory
            key={w.id}
            space={w}
            colors={state.envColors}
            save={save}
            open={(x) => {
              selected = x;
              show("Variables");
            }}
            create={() => show("New environment")}
            back={leaveEnvironments}
          />
        ) : (
          <>
            {side && <Side key={w.id + section} />}
            {side && <Splitter key={"tree-" + w.id + section} sidebar />}
            <div className="work">
              <div className="bar strip">
                <div
                  className="tabList"
                  onWheel={(e) => (e.currentTarget.scrollLeft += e.deltaY)}
                >
                  {w.tabs.map((id) => {
                    const x = tabItems.get(id);
                    return (
                      x && (
                        <div
                          className={
                            "tab " + (id === w.active ? "current" : "")
                          }
                          key={id}
                          onAuxClick={(e) => {
                            if (e.button === 1 && !w.pinned?.includes(x.id))
                              closeTab(id);
                          }}
                          onContextMenu={(e) => menu(e, x, true)}
                          draggable
                          onDragStart={() => (dragging = id)}
                          onDragOver={(e) => e.preventDefault()}
                          onDrop={() => {
                            if (typeof dragging !== "string") return;
                            w.tabs.splice(w.tabs.indexOf(dragging), 1);
                            w.tabs.splice(w.tabs.indexOf(id), 0, dragging);
                            dragging = null;
                            save();
                          }}
                        >
                          <button onClick={() => open(x)} title={name(x)}>
                            <Method m={x.request.method} />
                            <span>{name(x)}</span>
                          </button>
                          {pending(id) && (
                            <i className="unsaved" title="Unsaved changes" />
                          )}
                          {w.pinned?.includes(id) ? (
                            <Pin />
                          ) : (
                            icon(X, "Close tab", () => closeTab(id))
                          )}
                        </div>
                      )
                    );
                  })}
                  {icon(Plus, "New request", standaloneRequest)}
                </div>
                <TabFinder
                  key={w.id}
                  tabs={w.tabs.map((id) => tabItems.get(id)).filter(Boolean)}
                  active={w.active}
                  pinned={w.pinned}
                  pending={pending}
                  open={open}
                />
                <div className="environment">
                  {icon(Globe, "Manage environments", () =>
                    select("Environments"),
                  )}
                  <Production environment={env()} />
                  <Env />
                  {icon(SlidersHorizontal, "Edit environment", () => {
                    selected = env() || { name: "Globals", values: w.globals };
                    show("Variables");
                  })}
                </div>
              </div>
              {notice && !modal && (
                <div role="alert" className="bar red alert">
                  <CircleAlert />
                  {notice}
                  {icon(X, "Dismiss", () => {
                    notice = "";
                    update();
                  })}
                </div>
              )}
              <div
                className={"panes " + view + (w.vertical ? " vertical" : "")}
              >
                {fromHistory && result && view !== "response" ? (
                  <SentRequest key={focusedKey} r={result} />
                ) : (
                  r &&
                  view !== "response" && (
                    <section className="request" key={item.id}>
                      <div className="bar crumb">
                        {c.standalone ? (
                          <>
                            <FilePlus2 />
                            <span className="standaloneLabel">Standalone</span>
                            <ChevronRight />
                          </>
                        ) : (
                          <Folder />
                        )}
                        {hit()
                          .path.filter((x) => !x.standalone)
                          .map((x) => (
                            <React.Fragment key={x.id}>
                              <button
                                onClick={() => {
                                  selected = x;
                                  show("Settings");
                                }}
                              >
                                {name(x)}
                              </button>
                              <ChevronRight />
                            </React.Fragment>
                          ))}
                        {field(item, "name", "Request name")}
                        <button
                          title="Save request (Ctrl+S)"
                          aria-label="Save request"
                          onClick={() => commit(item)}
                        >
                          <Save /> Save
                        </button>
                        {icon(History, "Request history", () => {
                          select("History");
                          filters = { id: item.id };
                        })}
                        {!!item.response?.length && (
                          <button
                            className="savedExamples"
                            onClick={() => {
                              selected = item;
                              show("Saved responses");
                            }}
                          >
                            <BookOpen />
                            Saved responses · {item.response.length}
                          </button>
                        )}
                        {icon(CodeXml, "Generate code", () =>
                          show("Code snippet"),
                        )}
                        {icon(Ellipsis, "Request options", (e) =>
                          menu(e, item),
                        )}
                      </div>
                      <div className="bar address">
                        <div className="url">
                          <Drop
                            aria-label="HTTP method"
                            className={r.method}
                            value={r.method}
                            onChange={(e) => {
                              r.method = e.target.value;
                              save();
                            }}
                          >
                            {[
                              ...new Set([
                                "GET",
                                "POST",
                                "PUT",
                                "PATCH",
                                "DELETE",
                                "OPTIONS",
                                "HEAD",
                                "CONNECT",
                                "TRACE",
                                "PROPFIND",
                                r.method,
                              ]),
                            ].map((m) => (
                              <option key={m}>{m}</option>
                            ))}
                          </Drop>
                          <Input
                            label="Request URL"
                            placeholder="Enter URL or paste cURL"
                            options={vars()}
                            createVariable={addVariable}
                            value={urlString(r.url)}
                            change={(v) => {
                              if (/^curl\s/i.test(v)) {
                                importCurl(v);
                                return;
                              }
                              const old = r.url?.variable || [];
                              const variable = [
                                ...v.matchAll(/\/:([\w-]+)/g),
                              ].map(
                                ([, key]) =>
                                  old.find((x) => x.key === key) || {
                                    key,
                                    value: "",
                                  },
                              );
                              r.url = variable.length
                                ? { raw: v, variable }
                                : v;
                              save();
                            }}
                            onKeyDown={(e) => {
                              if (
                                e.altKey &&
                                ["e", "d"].includes(e.key.toLowerCase())
                              ) {
                                const t = e.target,
                                  a = t.selectionStart,
                                  b = t.selectionEnd;
                                if (b > a) {
                                  e.preventDefault();
                                  try {
                                    const v = (
                                      e.key.toLowerCase() === "e"
                                        ? encodeURIComponent
                                        : decodeURIComponent
                                    )(t.value.slice(a, b));
                                    t.setRangeText(v, a, b, "select");
                                    r.url =
                                      typeof r.url === "object"
                                        ? {
                                            raw: t.value,
                                            variable: r.url.variable,
                                          }
                                        : t.value;
                                    save();
                                  } catch {
                                    error(Error("Invalid URL encoding"));
                                  }
                                }
                                return;
                              }
                              if (e.key === "Enter" && !e.ctrlKey && !busy)
                                send().catch(error);
                            }}
                          />
                        </div>
                        <button
                          className="primary"
                          onClick={() =>
                            busy ? api.cancel() : send().catch(error)
                          }
                        >
                          {busy ? (
                            <>
                              <Square />
                              Cancel
                            </>
                          ) : (
                            <>
                              Send
                              <Send />
                            </>
                          )}
                        </button>
                      </div>
                      <div className="tabs">
                        {[
                          "Params",
                          "Authorization",
                          "Headers",
                          "Body",
                          "Scripts",
                          "Settings",
                        ].map((k) => (
                          <button
                            key={k}
                            aria-pressed={panel === k}
                            className={panel === k ? "active" : ""}
                            onClick={() => choosePanel(k)}
                          >
                            {k}
                            {!!counts[k] && (
                              <small aria-hidden={counts[k] === "•"}>
                                {counts[k]}
                              </small>
                            )}
                          </button>
                        ))}
                        <i className="grow" />
                        {icon(Cookie, "Manage cookies", () => show("Cookies"))}
                        {icon(
                          view === "editor" ? Shrink : Expand,
                          "Toggle editor size",
                          () => {
                            view = view === "editor" ? "split" : "editor";
                            update();
                          },
                        )}
                      </div>
                      <div className="scroll editor" key={panel}>
                        <Editor {...hit()} />
                      </div>
                    </section>
                  )
                )}
                {(r || fromHistory) && view === "split" && (
                  <Splitter key={"request-" + item?.id + Boolean(w.vertical)} />
                )}
                {view !== "editor" && (
                  <div className="response">
                    {!r && !result ? (
                      <div className="empty">
                        <button onClick={standaloneRequest}>
                          <Plus />
                          New request
                        </button>
                      </div>
                    ) : (
                      <Response key={result?.time} />
                    )}
                  </div>
                )}
              </div>
            </div>
          </>
        )}
      </main>
      <div className="bottom" inert={!!modal}>
        <span className="green">●</span>{" "}
        {apiDemo ? "Demo · Local API" : "Local workspace"}{" "}
        <button
          onClick={() => {
            if (result) {
              resultTab = "Console";
              view = "response";
              update();
            } else toast("Send a request to see console output");
          }}
        >
          <Terminal />
          Console
        </button>
        <i className="grow" />
        <History /> {w.history.length}{" "}
        {w.history.length === 1 ? "request" : "requests"}{" "}
        <div className="divider" />
        <LockKeyhole /> Encrypted locally{" "}
        {icon(w.vertical ? PanelTop : Columns2, "Switch layout", () => {
          w.vertical = !w.vertical;
          view = "split";
          save();
        })}
      </div>
      <Modal />
      {(!!preparing || readingImport) && (
        <div role="status" className="workingNotice">
          <progress />
          {preparing || "Reading import…"}
        </div>
      )}
      <Context />
      {askState && <ConfirmDialog />}
      {message && (
        <div role="status" className="toast">
          <CheckCircle2 />
          {message}
        </div>
      )}
    </>
  );
}
document.addEventListener("keydown", (e) => {
  if (backingUp) {
    e.preventDefault();
    return;
  }
  if (askState || (e.defaultPrevented && e.key !== "Escape")) return;
  if (
    !modal &&
    e.ctrlKey &&
    !e.altKey &&
    /^[zy]$/i.test(e.key) &&
    !e.target.closest?.("input,textarea,[contenteditable=true]")
  ) {
    e.preventDefault();
    undo(e.shiftKey || e.key.toLowerCase() === "y");
    return;
  }
  if (e.ctrlKey && e.key.toLowerCase() === "s" && !busy) {
    e.preventDefault();
    if (!modal && section === "Environments") return;
    if (!modal && hit()) e.shiftKey ? saveAs(hit().item) : commit(hit().item);
    else if (modal === "Settings" && selected.request) commit(selected);
    else if (["Settings", "Variables"].includes(modal))
      api
        .save(state)
        .then(() => toast("Saved locally"))
        .catch(error);
    else if (modal === "Runner")
      document.querySelector('[aria-label="Save runner"]')?.click();
    else if (modal.startsWith("Save request"))
      document.querySelector("article footer .primary")?.click();
    return;
  }
  if (modal) {
    if (
      e.key === "Escape" &&
      !busy &&
      !document.querySelector(".popover,.suggest")
    )
      show("");
    return;
  }
  if (e.key === "Escape") {
    if (
      section === "Environments" &&
      !e.defaultPrevented &&
      !e.target.closest?.("[role=dialog]")
    ) {
      leaveEnvironments();
      return;
    }
    contextMenu = null;
    if (!busy) {
      if (modal) show("");
      view = "split";
    }
    update();
    return;
  }
  if (e.key === "F2" && !busy) {
    e.preventDefault();
    document.querySelector(".crumb input")?.select();
    return;
  }
  if (!e.ctrlKey || busy || modal) return;
  if (fromHistory && e.key === "Enter") {
    e.preventDefault();
    return;
  }
  if (
    section === "Environments" &&
    ["enter", "w", "d", "r"].includes(e.key.toLowerCase())
  ) {
    e.preventDefault();
    return;
  }
  if (e.altKey && e.key.toLowerCase() === "c") {
    e.preventDefault();
    if (result) {
      resultTab = "Console";
      view = "response";
      update();
    }
    return;
  }
  if (/^[1-9]$/.test(e.key)) {
    const target = tree().find((t) => t.item.id === w.tabs[+e.key - 1]);
    if (target) {
      e.preventDefault();
      open(target.item);
    }
    return;
  }
  const k = e.key.toLowerCase(),
    x = hit()?.item;
  const action = {
    n: standaloneRequest,
    o: () => show("Import"),
    enter: () => x && send().catch(error),
    k: () => show("Quick search"),
    p: () => show("Quick search"),
    l: () => document.querySelector('[aria-label="Request URL"]')?.select(),
    t: () => {
      const old = tree().find((y) => y.item.id === w.closed?.[0]);
      if (e.shiftKey && old) open(old.item);
      else standaloneRequest();
    },
    d: () => {
      if (x) {
        const copy = structuredClone(x);
        copy.id = uid();
        copy.name = name(x) + " copy";
        hit().path.at(-1).item.push(copy);
        (w.pending ??= {})["r:" + copy.id] = { fresh: true };
        open(copy);
      }
    },
    tab: () => {
      if (w.tabs.length) {
        const id =
          w.tabs[
            (w.tabs.indexOf(w.active) + (e.shiftKey ? -1 : 1) + w.tabs.length) %
              w.tabs.length
          ];
        const next = tree().find((t) => t.item.id === id);
        if (next) open(next.item);
      }
    },
    w: () => x && closeTab(x.id),

    b: toggleSidebar,
    ",": () => show("Preferences"),
    r: () => beginRunner(hit()?.path[0] || w.collections[0]),
  }[k];
  if (action) {
    e.preventDefault();
    action();
  }
});
api
  .load()
  .then(async (data) => {
    const base = await api.demoBase();
    apiDemo = !!base;
    state = data || { spaces: [workspace("Personal workspace")] };
    if (base) {
      const { demoWorkspace, reconnectDemo } = await import("./demo.mjs");
      if (!data) state = { spaces: [demoWorkspace(base)], expandedNav: true };
      for (const space of state.spaces) reconnectDemo(space, base);
      section = "Environments";
      await api.save(state);
    }
    side = !state.hideSidebar;
    w = state.spaces.find((x) => x.id === state.active) || state.spaces[0];
    state.active = w.id;
    panel = w.lastPanels?.[w.active] || "Params";
    baseline();
    root.render(
      <Tooltip.Provider delayDuration={430}>
        <App />
      </Tooltip.Provider>,
    );
  })
  .catch((e) => {
    document.body.textContent = e.message;
  });

function networkHint(message) {
  for (const [pattern, hint] of [
    [
      /ENOTFOUND|EAI_AGAIN/i,
      "Check the resolved host, DNS and VPN connection.",
    ],
    [
      /ECONNREFUSED/i,
      "Check that the service is listening on this port and that the proxy is correct.",
    ],
    [
      /CERT|TLS|SSL|VERIFY_LEAF/i,
      "Check the certificate chain, host name and system clock in Network settings.",
    ],
    [
      /TIMEOUT|ETIMEDOUT|timed out/i,
      "Check the network and server logs before retrying. The request may have been processed.",
    ],
    [
      /ECONNRESET|socket hang up/i,
      "The server or proxy closed the connection. Check the server logs before retrying.",
    ],
    [
      /proxy|407/i,
      "Review proxy settings and credentials in Preferences → Network.",
    ],
  ])
    if (pattern.test(message)) return hint;
  return "";
}
