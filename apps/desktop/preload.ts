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
  checkLibrary: () => ipcRenderer.invoke("storage:check-library"),
  resize: (side, width) => ipcRenderer.send("storage:resize", side, width),
  setLogin: (enabled) => ipcRenderer.invoke("storage:login", enabled),
  setQuickCapture: (enabled) =>
    ipcRenderer.invoke("storage:quick-capture", enabled),
  version: process.versions.electron,
  setDirty: (value) => ipcRenderer.send("storage:editing", value),
  setLocale: (lang) => ipcRenderer.send("storage:language", lang),
  onOpenSettings: (open) => {
    const listener = () => open();
    ipcRenderer.on("storage:open-settings", listener);
    return () => ipcRenderer.removeListener("storage:open-settings", listener);
  },
  onQuickCapture: (open) => {
    const listener = () => open();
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
  copyImage: (png) => ipcRenderer.invoke("storage:copy-image", png),
};
contextBridge.exposeInMainWorld("storageDesktop", desktop);
ipcRenderer.on("storage:trim-memory", () => {
  webFrame.clearCache();
});
