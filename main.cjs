require("./postman-compat.cjs");
const {
  app,
  BrowserWindow,
  utilityProcess,
  ipcMain,
  safeStorage,
} = require("electron");
const { DatabaseSync } = require("node:sqlite");
const path = require("node:path");
function windowIcon() {
  const file = path.join(__dirname, "requests.ico");
  if (process.platform !== "linux") return file;
  // The ICO contains a PNG. Read its directory entry instead of assuming a fixed offset.
  const ico = require("node:fs").readFileSync(file);
  const start = ico.readUInt32LE(18);
  return require("electron").nativeImage.createFromBuffer(
    ico.subarray(start, start + ico.readUInt32LE(14)),
  );
}
app.setName("Requests");
if (process.platform === "linux" && process.env.WSL_DISTRO_NAME)
  app.commandLine.appendSwitch("password-store", "gnome-libsecret");
app.on("second-instance", () => {
  if (win) {
    if (win.isMinimized()) win.restore();
    win.show();
    win.focus();
  }
});
const demo = process.argv.includes("--demo");
// Keep Chromium's Local State and the encrypted database in the same profile.
if (!process.env.RELAY_SMOKE) {
  const parent = app.getPath("appData");
  const suffix = demo ? " Demo" : "";
  const previous = path.join(parent, "Relay" + suffix);
  const dir = require("node:fs").existsSync(path.join(previous, "relay.db"))
    ? previous
    : path.join(parent, "Requests" + suffix);
  require("node:fs").mkdirSync(dir, { recursive: true });
  app.setPath("userData", dir);
}
if (process.env.RELAY_SMOKE)
  app.setPath("userData", path.resolve(process.env.RELAY_SMOKE));
let worker, win;
if (!app.requestSingleInstanceLock()) app.quit();
else
  app
    .whenReady()
    .then(async () => {
      const demoBase = demo ? await require("./demo.cjs")() : null;
      const db = new DatabaseSync(
        path.join(app.getPath("userData"), "relay.db"),
      );
      db.exec(
        "CREATE TABLE IF NOT EXISTS docs (id TEXT PRIMARY KEY, content BLOB)",
      );
      const version = app.getVersion();
      const previous = db.prepare("PRAGMA user_version").get().user_version;
      const buildId =
        require("node:crypto")
          .createHash("sha256")
          .update(version)
          .digest()
          .readUInt32LE() & 0x7fffffff;
      if (previous !== buildId) {
        if (db.prepare("SELECT 1 FROM docs WHERE id='state'").get()) {
          if (db.prepare("PRAGMA quick_check").get().quick_check !== "ok")
            throw Error("Workspace database integrity check failed");
          const dest = path.join(app.getPath("userData"), "before-update.db");
          const tmp = dest + "." + Date.now() + ".db";
          await require("node:sqlite").backup(db, tmp);
          require("node:fs").renameSync(tmp, dest);
        }
        db.exec("PRAGMA user_version=" + buildId);
      }

      const store = require("./storage.cjs").storage(
        db,
        safeStorage,
        app.getPath("userData"),
      );
      let closing = false,
        finished = false,
        transferring = false;
      function task(k, fn) {
        handle(k, (...args) => {
          if (closing || transferring) throw Error("Storage is busy");
          return store.queue(() => fn(...args));
        });
      }
      function handle(k, fn) {
        ipcMain.handle(k, (event, ...args) => {
          if (event.senderFrame !== win.webContents.mainFrame)
            throw Error("Unknown sender");
          return fn(...args);
        });
      }
      handle(
        "curl",
        (_) =>
          new Promise((resolve, reject) =>
            require("curl-to-postmanv2").convert(
              { type: "string", data: _ },
              (err, out) => {
                if (err || !out?.result)
                  return reject(
                    Error(
                      out?.reason || err?.message || "Invalid cURL command",
                    ),
                  );
                resolve(out.output[0].data);
              },
            ),
          ),
      );
      handle(
        "usage",
        () =>
          db
            .prepare(
              "SELECT coalesce(sum(length(content)),0) AS bytes FROM docs",
            )
            .get().bytes,
      );

      task("backup", async () => {
        const { filePath } = await require("electron").dialog.showSaveDialog(
          win,
          {
            defaultPath: "Requests-" + Date.now() + ".db",
            filters: [{ name: "Local backup", extensions: ["db"] }],
          },
        );
        if (!filePath) return false;
        if (
          !filePath.toLowerCase().endsWith(".db") ||
          require("node:fs").existsSync(filePath)
        )
          throw Error("Choose a new .db file");
        await store.snapshot(filePath);
        return true;
      });
      task("restore", async () => {
        if (worker || authorization)
          throw Error("Finish the current request first.");
        const { filePaths } = await require("electron").dialog.showOpenDialog(
          win,
          { filters: [{ name: "Local backup", extensions: ["db"] }] },
        );
        if (filePaths.length) return store.restore(filePaths[0]);
      });
      handle("profileBackup", async (mode, pass) => {
        if (worker || authorization || closing || transferring)
          throw Error("Finish the current operation first.");
        if (!["export", "import"].includes(mode))
          throw Error("Unknown backup action");
        const dialog = require("electron").dialog;
        const filters = [
          { name: "Encrypted full backup", extensions: ["relaybackup"] },
        ];
        transferring = true;
        try {
          return await store.queue(async () => {
            const importing = mode === "import";
            const file = importing
              ? (
                  await dialog.showOpenDialog(win, {
                    filters,
                    properties: ["openFile"],
                  })
                ).filePaths[0]
              : (
                  await dialog.showSaveDialog(win, {
                    filters,
                    defaultPath:
                      "Requests-" +
                      new Date().toISOString().slice(0, 10) +
                      ".relaybackup",
                  })
                ).filePath;
            if (!file) return null;
            if (!file.toLowerCase().endsWith(".relaybackup"))
              throw Error("Select a .relaybackup file");
            let last = 0;
            function progress(done, total) {
              if (Date.now() - last < 150 && done !== total) return;
              last = Date.now();
              win.webContents.send("backup-progress", { done, total });
            }
            if (!importing) return store.exportAll(file, pass, progress);
            const restored = await store.importAll(
              file,
              pass,
              async ({ spaces, count, created }) => {
                const { response } = await dialog.showMessageBox(win, {
                  type: "warning",
                  title: "Restore all workspaces",
                  message:
                    "Replace the current profile with " +
                    spaces +
                    " workspace(s) and " +
                    count +
                    " history entries?",
                  detail:
                    "Backup date: " +
                    new Date(created).toLocaleString() +
                    ". Only restore trusted files. Current data will be saved locally as before-restore.db. Reselect external attachments and certificates after restoring.",
                  buttons: ["Cancel", "Replace and restore"],
                  defaultId: 0,
                  cancelId: 0,
                });
                return response === 1;
              },
              progress,
            );
            if (restored) attachments.clear();
            return !!restored;
          });
        } finally {
          transferring = false;
        }
      });
      handle("pause", () => worker?.postMessage({ command: "pause" }));
      handle("resume", () => worker?.postMessage({ command: "resume" }));
      // Chromium schedules its first Local State write asynchronously on Windows.
      // Wait for that write before any user data can be encrypted with the new key.
      let ready = false;
      async function prepareStorage() {
        if (ready) return;
        if (
          !(await safeStorage.isAsyncEncryptionAvailable()) ||
          (process.platform === "linux" &&
            safeStorage.getSelectedStorageBackend() === "basic_text")
        )
          throw Error("Secure storage is unavailable");
        await safeStorage.encryptStringAsync("Requests startup check");
        if (process.platform !== "win32") {
          ready = true;
          return;
        }
        const file = path.join(app.getPath("userData"), "Local State");
        for (let attempt = 0; attempt < 150; attempt++) {
          try {
            const prefs = JSON.parse(
              await require("node:fs/promises").readFile(file, "utf8"),
            );
            if (prefs.os_crypt?.encrypted_key) {
              ready = true;
              return;
            }
          } catch (e) {
            if (e.code !== "ENOENT" && !(e instanceof SyntaxError)) throw e;
          }
          await new Promise((resolve) => setTimeout(resolve, 100));
        }
        throw Error(
          "Windows secure storage initialization did not finish. Close and reopen Requests.",
        );
      }
      handle("appearance", (light) => {
        win.setTitleBarOverlay({
          color: light ? "#f3f5f8" : "#17181a",
          symbolColor: light ? "#364154" : "#d0d2df",
        });
      });
      handle("demoBase", () => demoBase);

      task("load", () => store.load());
      task("save", store.checkpoint);
      task("record", store.record);
      task("detail", (id) => store.read("result/" + id));
      task("remove", store.discard);
      task("portableRestore", (space, rows) => {
        if (worker) throw Error("Wait for the current run");
        return store.portableRestore(space, rows);
      });
      handle("previewHeaders", ({ request, cookies, profile }) => {
        const { Requester } = require("postman-runtime"),
          { Request } = require("postman-collection");
        const jar = require("postman-request").jar;
        const cookieJar = cookies
          ? jar().constructor.deserializeSync(cookies)
          : jar();
        return new Promise((resolve, reject) =>
          Requester.dryRun(
            new Request(request),
            {
              cookieJar,
              protocolProfileBehavior: profile,
              implicitCacheControl: true,
              implicitTraceHeader: true,
            },
            (error, result) => {
              if (error) return reject(error);
              resolve(
                result.headers
                  .toJSON()
                  .filter((h) => h.system && !h.disabled)
                  .map((h) => ({
                    key: h.key,
                    value:
                      /^(content-type|content-length|user-agent|accept|accept-encoding|host|connection|cache-control|postman-token)$/i.test(
                        h.key,
                      )
                        ? h.value
                        : "••••••",
                  })),
              );
            },
          ),
        );
      });
      handle("cookieList", (cookies, url) => {
        const create = require("postman-request").jar;
        const jar = cookies
          ? create().constructor.deserializeSync(cookies)
          : create();
        return jar.getCookiesSync(url).map((c) => c.key);
      });
      handle("cookie", (cookies, url, text) => {
        const create = require("postman-request").jar;
        const jar = cookies
          ? create().constructor.deserializeSync(cookies)
          : create();
        jar.setCookieSync(text, url);
        return jar.serializeSync();
      });
      const attachments = new Map();
      handle("file", async () => {
        const { filePaths } = await require("electron").dialog.showOpenDialog(
          win,
          { properties: ["openFile"] },
        );
        if (filePaths.length) {
          const id =
            require("node:crypto").randomUUID() +
            "/" +
            path.basename(filePaths[0]);
          attachments.set(id, filePaths[0]);
          return id;
        }
      });
      const oauth = require("./oauth.cjs");
      let authorization;
      const oauthNetwork = (settings) => ({
        settings,
        files: Object.fromEntries(attachments),
      });
      handle("token", async (opts, settings) => {
        if (authorization) throw Error("Authorization already in progress");
        authorization = new AbortController();
        try {
          return await oauth(
            opts,
            undefined,
            authorization.signal,
            oauthNetwork(settings),
          );
        } finally {
          authorization = undefined;
        }
      });
      handle("discover", (issuer, settings) =>
        oauth.discover(issuer, oauthNetwork(settings)),
      );
      handle("cancelToken", () => authorization?.abort());
      handle("revoke", (opts, hint, settings) =>
        oauth.revoke(opts, hint, oauthNetwork(settings)),
      );
      handle("logout", (opts) => oauth.logout(opts));
      handle(
        "run",
        (data) =>
          new Promise((resolve, reject) => {
            if (transferring || closing || worker)
              return reject(Error("Already running"));
            data.files = Object.fromEntries(
              (data.sources || [])
                .filter((key) => attachments.has(key))
                .map((key) => [key, attachments.get(key)]),
            );
            const w = (worker = utilityProcess.fork(
              path.join(__dirname, "engine.cjs"),
            ));
            w.on("exit", () => {
              if (worker === w) worker = null;
              reject(Error("Run interrupted"));
            });
            w.on("message", (m) => {
              if (m.playback) {
                if (worker === w) win.webContents.send("playback", m.playback);
                return;
              }
              if (m.token) {
                win.webContents.send("token-update", m.token);
                return;
              }
              if (m.row) {
                win.webContents.send("row", m.row);
                return;
              }
              worker = null;
              w.kill();
              if (m.error) reject(Error(m.error));
              else resolve(m.result);
            });
            w.once("spawn", () => w.postMessage(data));
          }),
      );
      handle("fullscreen", (value) => win.setFullScreen(value === true));
      handle("cancel", () => worker?.kill());
      await prepareStorage();
      const layout = await store.read("window");
      const monitor =
        layout &&
        require("electron")
          .screen.getAllDisplays()
          .find(
            ({ workArea: a }) =>
              layout.x >= a.x &&
              layout.x < a.x + a.width - 150 &&
              layout.y >= a.y &&
              layout.y < a.y + a.height - 80,
          );
      win = new BrowserWindow({
        width: 1460,
        icon: windowIcon(),
        height: 940,
        ...(monitor
          ? {
              x: layout.x,
              y: layout.y,
              width: Math.min(layout.width, monitor.workArea.width),
              height: Math.min(layout.height, monitor.workArea.height),
            }
          : {}),
        minWidth: 1000,
        minHeight: 680,
        autoHideMenuBar: true,
        titleBarStyle: "hidden",
        titleBarOverlay: {
          color: "#17181a",
          symbolColor: "#d0d2df",
          height: 44,
        },
        backgroundColor: "#1e1f22",
        webPreferences: {
          preload: path.join(__dirname, "preload.cjs"),
          spellcheck: false,
          sandbox: true,
          contextIsolation: true,
          nodeIntegration: false,
        },
      });
      win.on("app-command", (event, command) => {
        if (command !== "browser-backward" && command !== "browser-forward")
          return;
        event.preventDefault();
        win.webContents.send(
          "navigate-workspace",
          command === "browser-forward" ? "forward" : "back",
        );
      });
      win.removeMenu();
      if (layout?.maximized) win.maximize();

      win.on("close", (event) => {
        if (finished) return;
        event.preventDefault();
        if (closing || transferring) return;
        closing = true;
        const bounds = {
          ...win.getNormalBounds(),
          maximized: win.isMaximized(),
        };
        store
          .queue(() => store.layout(bounds))
          .catch(() => console.warn("Window layout not saved"))
          .finally(() => {
            finished = true;
            win.close();
          });
      });
      handle(
        "updates",
        require("./updates.cjs")(app, win, demo || !!process.env.RELAY_SMOKE),
      );
      win.webContents.setWindowOpenHandler(() => ({ action: "deny" }));
      win.webContents.on("will-navigate", (e, url) => {
        if (url !== win.webContents.getURL()) e.preventDefault();
      });
      win.webContents.session.setPermissionRequestHandler((wc, p, cb) =>
        cb(false),
      );
      win.on("closed", () => {
        worker?.kill();
        app.quit();
      });
      await win.loadFile(path.join(__dirname, "dist/index.html"));
    })
    .catch((err) => {
      const reason =
        process.platform === "linux" &&
        /secure storage|keyring|secret service/i.test(err.message)
          ? "Unlock the Linux keyring and restart Requests. Run ./requests --check to verify desktop dependencies."
          : /ENOSPC|disk is full/i.test(err.message)
            ? "Free some disk space before reopening Requests."
            : "Check the profile folder permissions, available space and database integrity.";
      require("electron").dialog.showErrorBox(
        "Requests could not start",
        reason +
          " Keep relay.db and any before-update.db in " +
          app.getPath("userData") +
          " for recovery.",
      );
      app.quit();
    });
