const fs = require("node:fs"),
  path = require("node:path");
function updates(app, win, demo) {
  const file =
    process.resourcesPath && path.join(process.resourcesPath, "app-update.yml");
  let status = {
    version: app.getVersion(),
    enabled: false,
    message: "Updates require a signed distribution build.",
  };
  if (
    demo ||
    !app.isPackaged ||
    process.platform !== "win32" ||
    !file ||
    !fs.existsSync(file)
  )
    return () => status;
  const data = require("js-yaml").load(fs.readFileSync(file, "utf8"));
  if (
    data?.provider !== "generic" ||
    !/^https:\/\//.test(data.url) ||
    !data.publisherName?.length
  )
    return () => status;
  const { autoUpdater: u } = require("electron-updater");
  u.autoDownload = true;
  u.autoInstallOnAppQuit = true;
  u.allowDowngrade = false;
  u.allowPrerelease = false;
  u.logger = null;
  let working = false;
  function set(message, done = false) {
    status = { ...status, enabled: true, message };
    if (done) working = false;
    if (!win.isDestroyed()) win.webContents.send("update-status", status);
  }
  u.on("error", () =>
    set("Update failed. Check connectivity and publisher verification.", true),
  );
  u.on("update-available", () => set("Update found. Downloading…"));
  u.on("update-not-available", () => set("Up to date.", true));
  u.on("download-progress", (p) =>
    set("Downloading update · " + Math.floor(p.percent) + "%"),
  );
  u.on("update-downloaded", () =>
    set("Verified update ready. It will install when you quit."),
  );
  function check() {
    if (!working) {
      working = true;
      set("Checking for updates…");
      u.checkForUpdates().catch(() =>
        set("Could not check for updates.", true),
      );
    }
  }
  set("Automatic updates enabled.");
  setTimeout(check, 12000).unref();
  setInterval(check, 6 * 3600000).unref();
  return (manual) => {
    if (manual === true) check();
    return status;
  };
}
module.exports = updates;
