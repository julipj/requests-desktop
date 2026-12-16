const { contextBridge, ipcRenderer } = require("electron");
contextBridge.exposeInMainWorld("relay", {
  onBackup(fn) {
    const cb = (_, s) => fn(s);
    ipcRenderer.on("backup-progress", cb);
    return () => ipcRenderer.removeListener("backup-progress", cb);
  },
  onUpdates(fn) {
    const cb = (_, s) => fn(s);
    ipcRenderer.on("update-status", cb);
    return () => ipcRenderer.removeListener("update-status", cb);
  },
  ...Object.fromEntries(
    [
      "load",
      "appearance",
      "demoBase",
      "updates",
      "cookie",
      "previewHeaders",
      "cookieList",
      "portableRestore",
      "curl",
      "fullscreen",
      "pause",
      "resume",
      "usage",
      "profileBackup",
      "backup",
      "restore",
      "file",
      "save",
      "run",
      "cancel",
      "record",
      "detail",
      "remove",
      "token",
      "discover",
      "cancelToken",
      "revoke",
      "logout",
    ].map((k) => [k, (...args) => ipcRenderer.invoke(k, ...args)]),
  ),
  onNavigate: (fn) =>
    ipcRenderer.on("navigate-workspace", (_, direction) => fn(direction)),
  onPlayback: (fn) => ipcRenderer.on("playback", (_, phase) => fn(phase)),
  onToken: (fn) => ipcRenderer.on("token-update", (_, update) => fn(update)),
  listen: (fn) => ipcRenderer.on("row", (_, row) => fn(row)),
});
