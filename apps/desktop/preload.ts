import { contextBridge, ipcRenderer, webFrame } from "electron";
import type { DesktopBridge } from "../../packages/contracts";
const desktop: DesktopBridge = {
  checkUpdate: () => ipcRenderer.invoke("storage:update", "check"),
  installUpdate: (version) =>
    ipcRenderer.invoke("storage:update", "install", version),
  openUpdates: () => ipcRenderer.invoke("storage:update", "folder"),
  readSettings: () => ipcRenderer.invoke("storage:settings"),
  chooseLibrary: (transfer) =>
    ipcRenderer.invoke("storage:choose-library", transfer),
  chooseWorkspace: (reset) => ipcRenderer.invoke("storage:workspace", reset),
  chooseFileExportDir: (reset) =>
    ipcRenderer.invoke("storage:file-export-dir", reset),
  chooseInboxDir: () => ipcRenderer.invoke("storage:inbox-dir"),
  runFileExport: () => ipcRenderer.invoke("storage:file-export-run"),
  createBackup: () => ipcRenderer.invoke("storage:backup"),
  chooseAutoBackupDir: (reset) =>
    ipcRenderer.invoke("storage:auto-backup-dir", reset),
  setAutoBackup: (patch) =>
    ipcRenderer.invoke("storage:auto-backup-set", patch),
  runAutoBackupNow: () => ipcRenderer.invoke("storage:auto-backup-run"),
  checkLibrary: () => ipcRenderer.invoke("storage:check-library"),
  resize: (side, width) => ipcRenderer.send("storage:resize", side, width),
  setLogin: (enabled) => ipcRenderer.invoke("storage:login", enabled),
  setQuickCapture: (patch) =>
    ipcRenderer.invoke("storage:quick-capture", patch),
  version: process.versions.electron,
  setDirty: (value) => ipcRenderer.send("storage:editing", value),
  setLocale: (lang) => ipcRenderer.send("storage:language", lang),
  onOpenSettings: (open) => {
    const listener = () => open();
    ipcRenderer.on("storage:open-settings", listener);
    return () => ipcRenderer.removeListener("storage:open-settings", listener);
  },
  onQuickCapture: (open) => {
    const listener = (
      _e: unknown,
      draft?: { text?: string; kind?: "note" | "task"; files?: unknown[] },
    ) => open(draft as Parameters<typeof open>[0]);
    ipcRenderer.on("storage:quick-capture", listener);
    return () =>
      ipcRenderer.removeListener("storage:quick-capture", listener);
  },
  onUpdateProgress: (cb) => {
    const listener = (_e: unknown, percent: number | null) => cb(percent);
    ipcRenderer.on("storage:update-progress", listener);
    return () =>
      ipcRenderer.removeListener("storage:update-progress", listener);
  },
  openExternal: (href) => ipcRenderer.invoke("storage:open-external", href),
  openPath: (target) => ipcRenderer.invoke("storage:open-path", target),
  chooseLocalPath: (kind) =>
    ipcRenderer.invoke("storage:choose-local-path", kind),
  copyImage: (png) => ipcRenderer.invoke("storage:copy-image", png),
  copyText: (text) => ipcRenderer.send("storage:copy-text", text),
  notify: (title, body) => ipcRenderer.send("storage:notify", title, body),
};
contextBridge.exposeInMainWorld("storageDesktop", desktop);
contextBridge.exposeInMainWorld("storageSnap", {
  submit: (payload: unknown) =>
    ipcRenderer.invoke("storage:snap-submit", payload),
  captureScreen: () => ipcRenderer.invoke("storage:snap-capture"),
  close: () => ipcRenderer.invoke("storage:snap-close"),
  openMain: (payload?: unknown) =>
    ipcRenderer.invoke("storage:snap-open-main", payload),
  onShown: (cb: () => void) => {
    const listener = () => cb();
    ipcRenderer.on("storage:snap-shown", listener);
    return () => ipcRenderer.removeListener("storage:snap-shown", listener);
  },
  onClosing: (cb: () => void) => {
    const listener = () => cb();
    ipcRenderer.on("storage:snap-closing", listener);
    return () => ipcRenderer.removeListener("storage:snap-closing", listener);
  },
});
ipcRenderer.on("storage:trim-memory", () => {
  webFrame.clearCache();
});
