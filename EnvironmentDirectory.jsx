import { Drop } from "./controls.jsx";
import {
  Folder,
  FolderPlus,
  FolderInput,
  ChevronDown,
  ChevronRight,
  Trash2,
} from "lucide-react";
import React, { useState } from "react";
import {
  Pencil,
  Check,
  Plus,
  Search,
  Globe,
  ArrowLeft,
  Star,
  Boxes,
  X,
  ArrowUpDown,
  Copy,
} from "lucide-react";
import { uid } from "./model.mjs";
function folderOf(space, x) {
  return space.environmentFolders?.find((f) => f.members.includes(x.id));
}
export function environmentLabel(space, x) {
  const f = folderOf(space, x);
  return f ? f.name + " / " + x.name : x.name;
}
export function EnvironmentDirectory({
  space,
  back,
  open,
  create,
  save,
  colors,
}) {
  const [query, search] = useState(""),
    [edit, editing] = useState(""),
    [draft, type] = useState(""),
    [error, warn] = useState(""),
    [reverse, sort] = useState(false),
    [favorites, star] = useState(false);
  const [folderEdit, setFolderEdit] = useState(null),
    [dragged, drag] = useState(""),
    [over, hover] = useState(null);
  const collapsed = space.closedEnvGroups || [];
  React.useEffect(() => {
    function close(e) {
      for (const el of document.querySelectorAll(".groupColors[open]"))
        if (!el.contains(e.target)) el.open = false;
    }
    document.addEventListener("pointerdown", close, true);
    return () => document.removeEventListener("pointerdown", close, true);
  }, []);
  function fold(ids) {
    space.closedEnvGroups = ids;
    save();
  }
  function target(id, folder) {
    return {
      onDragOver: (e) => {
        if (!dragged) return;
        e.preventDefault();
        e.dataTransfer.dropEffect = "move";
        hover(id);
      },
      onDrop: (e) => {
        if (!dragged) return;
        e.preventDefault();
        move(dragged, folder);
        drag("");
        hover(null);
      },
    };
  }

  const folders = space.environmentFolders || [];
  function move(id, folder) {
    for (const f of folders) f.members = f.members.filter((v) => v !== id);
    folder?.members.push(id);
    space.closedEnvGroups = collapsed.filter((v) => v !== (folder?.id || ""));
    save();
  }
  function submitFolder(e) {
    e.preventDefault();
    const name = folderEdit.name.trim();
    if (
      !name ||
      folders.some(
        (f) =>
          f.id !== folderEdit.id && f.name.toLowerCase() === name.toLowerCase(),
      )
    )
      return warn("Enter a unique folder name.");
    const f = folders.find((f) => f.id === folderEdit.id);
    if (f) f.name = name;
    else
      (space.environmentFolders ??= []).push({ name, id: uid(), members: [] });
    setFolderEdit(null);
    warn("");
    search("");
    star(false);
    save();
  }
  const pinned = space.pinnedEnvironments || [];
  const active = space.envs.find((e) => e.id === space.env);
  const visible = space.envs
    .filter(
      (x) =>
        (!favorites || pinned.includes(x.id)) &&
        [environmentLabel(space, x), ...x.values.map((v) => v.key)].some((v) =>
          String(v || "")
            .toLowerCase()
            .includes(query.trim().toLowerCase()),
        ),
    )
    .sort(
      (a, b) =>
        Number(pinned.includes(b.id)) - Number(pinned.includes(a.id)) ||
        (reverse ? -1 : 1) *
          a.name.localeCompare(b.name, undefined, {
            numeric: true,
            sensitivity: "base",
          }),
    );
  function start(x) {
    type(x.name);
    editing(x.id);
    warn("");
  }
  function commit(x) {
    const next = draft.trim();
    if (!next) return warn("Enter a name.");
    if (
      space.envs.some(
        (y) => y !== x && y.name.toLowerCase() === next.toLowerCase(),
      )
    )
      return warn("Choose a unique name.");
    x.name = next;
    editing("");
    warn("");
    save();
  }
  function duplicate(x) {
    let n = 1,
      name = x.name + " copy";
    while (space.envs.some((y) => y.name === name))
      name = x.name + " copy " + ++n;
    const item = { id: uid(), name, values: structuredClone(x.values) };
    space.envs.push(item);
    folderOf(space, x)?.members.push(item.id);
    star(false);
    search("");
    save();
    start(item);
  }
  return (
    <aside className="directory" aria-label="Environment manager">
      <div className="bar dirHeading">
        <h1>Environments</h1>
        <span>{space.envs.length}</span>
        <i className="grow" />
        <button onClick={back}>
          <ArrowLeft /> Requests
        </button>
        <button
          onClick={() => open({ name: "Globals", values: space.globals })}
        >
          <Globe />
          Globals
        </button>
        <button onClick={() => setFolderEdit({ name: "" })}>
          <FolderPlus /> New folder
        </button>
        <button className="primary" onClick={create}>
          <Plus />
          New environment
        </button>
      </div>
      <div className="bar dirTools">
        <div className="search">
          <Search />
          <input
            placeholder="Find an environment, folder or variable"
            aria-label="Find environment"
            value={query}
            onChange={(e) => search(e.target.value)}
          />
          {query && (
            <button aria-label="Clear search" onClick={() => search("")}>
              <X />
            </button>
          )}
        </div>
        <button aria-pressed={favorites} onClick={() => star(!favorites)}>
          <Star />
          Favorites
        </button>
        <i className="grow" />
        <span className="currentEnv" title={active?.name}>
          <span className="activeDot" />
          {active?.name || "No environment"}
        </span>
      </div>
      {folderEdit && (
        <form className="bar folderEditor" onSubmit={submitFolder}>
          <Folder />
          {error && (
            <small role="alert" className="red">
              {error}
            </small>
          )}
          <input
            autoFocus
            aria-label="Folder name"
            placeholder="Folder name"
            maxLength={100}
            value={folderEdit.name}
            onKeyDown={(e) => {
              if (e.key === "Escape") {
                e.stopPropagation();
                setFolderEdit(null);
                warn("");
              }
            }}
            onChange={(e) =>
              setFolderEdit({ ...folderEdit, name: e.target.value })
            }
          />
          <button className="primary">
            {folderEdit.id ? "Rename folder" : "Create folder"}
          </button>
          <button
            type="button"
            onClick={() => {
              setFolderEdit(null);
              warn("");
            }}
          >
            Cancel
          </button>
        </form>
      )}
      <div className="directoryList">
        <div className="dirRow dirLegend">
          <i />
          <button onClick={() => sort(!reverse)}>
            Name <ArrowUpDown />
          </button>
          <span>Variables</span>
          <span>Keys</span>
          <span>Selection</span>
          <span>Actions</span>
        </div>
        {!visible.length && (
          <p>
            {space.envs.length
              ? "No matching environments."
              : "Create an environment or import a Postman environment file."}
          </p>
        )}
        {[...folders, null].map((f) => {
          const rows = visible.filter(
            (x) => (folderOf(space, x) || null) === f,
          );
          if (
            !rows.length &&
            ((!f && !dragged) ||
              favorites ||
              (query && !f.name.toLowerCase().includes(query.toLowerCase())))
          )
            return null;
          const id = f?.id || "",
            closed = !query && collapsed.includes(id);
          return (
            <React.Fragment key={id}>
              {folders.length > 0 && (
                <div
                  className={
                    "bar folderGroup" + (over === id ? " dropHere" : "")
                  }
                  {...target(id, f)}
                >
                  <button
                    aria-expanded={!closed}
                    onClick={() =>
                      fold(
                        closed
                          ? collapsed.filter((x) => x !== id)
                          : [...collapsed, id],
                      )
                    }
                  >
                    {closed ? <ChevronRight /> : <ChevronDown />}
                    <Folder style={{ color: f?.color }} />{" "}
                    {f?.name || "Ungrouped"} <small>{rows.length}</small>
                  </button>
                  <i className="grow" />
                  {f && (
                    <>
                      <details
                        className="groupColors"
                        onKeyDown={(e) => {
                          if (e.key === "Escape") {
                            e.preventDefault();
                            e.stopPropagation();
                            e.currentTarget.open = false;
                            e.currentTarget.querySelector("summary").focus();
                          }
                        }}
                      >
                        <summary
                          title="Folder color"
                          aria-label={"Color folder " + f.name}
                        >
                          <i style={{ background: f.color || "var(--dim)" }} />
                        </summary>
                        <div className="bar">
                          {Object.entries({
                            Default: "",
                            Blue: "#468fed",
                            Teal: "#1ca599",
                            Green: "#51ad55",
                            Amber: "#db921f",
                            Red: "#e35960",
                            Violet: "#9569dd",
                          }).map(([label, color]) => (
                            <button
                              key={label}
                              aria-label={label + " group color"}
                              aria-pressed={(f.color || "") === color}
                              onClick={(e) => {
                                f.color = color;
                                e.currentTarget.closest("details").open = false;
                                save();
                              }}
                            >
                              <i
                                style={{ background: color || "var(--dim)" }}
                              />
                            </button>
                          ))}
                        </div>
                      </details>
                      <button
                        className="icon"
                        aria-label={"Rename folder " + f.name}
                        onClick={() => setFolderEdit({ ...f })}
                      >
                        <Pencil />
                      </button>
                      <button
                        className="icon"
                        title="Remove folder and keep environments"
                        aria-label={"Ungroup " + f.name}
                        onClick={() => {
                          space.environmentFolders = folders.filter(
                            (x) => x !== f,
                          );
                          save();
                        }}
                      >
                        <Trash2 />
                      </button>
                    </>
                  )}
                </div>
              )}
              {!closed && !rows.length && (
                <p className="folderHint">
                  Use Move to folder or drag an environment here.
                </p>
              )}
              {!closed &&
                rows.map((x) => {
                  const on = x.id === space.env,
                    pin = pinned.includes(x.id);
                  return (
                    <div
                      key={x.id}
                      className={"dirRow" + (on ? " isActive" : "")}
                      onContextMenu={(e) => {
                        if (e.target.closest("input,button")) return;
                        e.preventDefault();
                        const btn =
                          e.currentTarget.querySelector(".moveFolder");
                        if (btn) btn.click();
                        else open(x);
                      }}
                      draggable={!!folders.length && edit !== x.id}
                      onDragStart={(e) => {
                        e.dataTransfer.effectAllowed = "move";
                        e.dataTransfer.setData("application/x-relay-env", x.id);
                        drag(x.id);
                      }}
                      onDragEnd={() => {
                        drag("");
                        hover(null);
                      }}
                      {...target(id, f)}
                    >
                      <button
                        className="icon"
                        aria-label={"Favorite " + x.name}
                        aria-pressed={pin}
                        onClick={() => {
                          space.pinnedEnvironments = pin
                            ? pinned.filter((id) => id !== x.id)
                            : [...pinned, x.id];
                          save();
                        }}
                      >
                        <Star fill={pin ? "currentColor" : "none"} />
                      </button>
                      {edit === x.id ? (
                        <div className="renameEnv">
                          <div className="bar">
                            <input
                              aria-label="Environment name"
                              autoFocus
                              onFocus={(e) => {
                                e.target.select();
                                e.target.scrollIntoView({ block: "nearest" });
                              }}
                              value={draft}
                              aria-invalid={!!error}
                              onChange={(e) => {
                                type(e.target.value);
                                warn("");
                              }}
                              onKeyDown={(e) => {
                                if (e.nativeEvent.isComposing) return;
                                if (e.key === "Enter" || e.key === "Escape") {
                                  e.preventDefault();
                                  e.stopPropagation();
                                  if (e.key === "Enter") commit(x);
                                  else editing("");
                                }
                              }}
                            />
                            <button
                              className="icon"
                              aria-label="Save name"
                              onClick={() => commit(x)}
                            >
                              <Check />
                            </button>
                            <button
                              className="icon"
                              aria-label="Cancel rename"
                              onClick={() => editing("")}
                            >
                              <X />
                            </button>
                          </div>
                          {error && (
                            <small role="alert" className="red">
                              {error}
                            </small>
                          )}
                        </div>
                      ) : (
                        <button
                          className="wide"
                          title={x.name}
                          onClick={() => open(x)}
                          onKeyDown={(e) => {
                            if (e.key === "F2") {
                              e.stopPropagation();
                              start(x);
                            }
                          }}
                        >
                          {colors?.[x.id] ? (
                            <i
                              className="envDot"
                              style={{ background: colors[x.id] }}
                            />
                          ) : (
                            <Boxes />
                          )}
                          <span>{x.name}</span>
                        </button>
                      )}
                      <span>{x.values.length}</span>
                      <span className="keyList">
                        {x.values
                          .slice(0, 3)
                          .map((v) => v.key)
                          .join(" · ")}
                        {x.values.length > 3 ? " …" : ""}
                      </span>
                      <button
                        className="activateEnv"
                        aria-pressed={on}
                        aria-label={(on ? "Deactivate " : "Activate ") + x.name}
                        onClick={() => {
                          space.env = on ? "" : x.id;
                          save();
                        }}
                      >
                        {on ? (
                          <>
                            <Check />
                            Active
                          </>
                        ) : (
                          "Set active"
                        )}
                      </button>
                      <div className="bar">
                        {folders.length > 0 && (
                          <Drop
                            className="moveFolder"
                            display={<FolderInput />}
                            aria-label={"Move to folder " + x.name}
                            value={id}
                            onChange={(e) =>
                              move(
                                x.id,
                                folders.find((y) => y.id === e.target.value),
                              )
                            }
                          >
                            <option value="">Ungrouped</option>
                            {folders.map((y) => (
                              <option key={y.id} value={y.id}>
                                {y.name}
                              </option>
                            ))}
                          </Drop>
                        )}
                        <button
                          className="icon"
                          title="Rename (F2)"
                          aria-label={"Rename " + x.name}
                          onClick={() => start(x)}
                        >
                          <Pencil />
                        </button>
                        <button
                          className="icon"
                          title="Duplicate environment"
                          aria-label={"Duplicate " + x.name}
                          onClick={() => duplicate(x)}
                        >
                          <Copy />
                        </button>
                      </div>
                    </div>
                  );
                })}
            </React.Fragment>
          );
        })}
      </div>
      <div className="dirFooter">
        {visible.length} of {space.envs.length} environments · Select a name to
        edit variables · F2 to rename
      </div>
    </aside>
  );
}
