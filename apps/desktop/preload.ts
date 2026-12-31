import { contextBridge, ipcRenderer, webFrame } from "electron";
import type { DesktopBridge } from "../../packages/contracts";
import { IPC, type SnapBridge } from "../../packages/contracts/ipc";

const desktop: DesktopBridge = {
  checkUpdate: () => ipcRenderer.invoke(IPC.update, "check"),
  installUpdate: (version) =>
    ipcRenderer.invoke(IPC.update, "install", version),
  openUpdates: () => ipcRenderer.invoke(IPC.update, "folder"),
  readSettings: () => ipcRenderer.invoke(IPC.settings),
  chooseLibrary: (transfer) =>
    ipcRenderer.invoke(IPC.chooseLibrary, transfer),
  chooseWorkspace: (reset) => ipcRenderer.invoke(IPC.workspace, reset),
  chooseFileExportDir: (reset) =>
    ipcRenderer.invoke(IPC.fileExportDir, reset),
  chooseInboxDir: () => ipcRenderer.invoke(IPC.inboxDir),
  runFileExport: () => ipcRenderer.invoke(IPC.fileExportRun),
  createBackup: () => ipcRenderer.invoke(IPC.backup),
  chooseAutoBackupDir: (reset) =>
    ipcRenderer.invoke(IPC.autoBackupDir, reset),
  setAutoBackup: (patch) =>
    ipcRenderer.invoke(IPC.autoBackupSet, patch),
  runAutoBackupNow: () => ipcRenderer.invoke(IPC.autoBackupRun),
  checkLibrary: () => ipcRenderer.invoke(IPC.checkLibrary),
  resize: (side, width) => ipcRenderer.send(IPC.resize, side, width),
  setLogin: (enabled) => ipcRenderer.invoke(IPC.login, enabled),
  setQuickCapture: (patch) =>
    ipcRenderer.invoke(IPC.quickCapture, patch),
  version: process.versions.electron,
  setDirty: (value) => ipcRenderer.send(IPC.editing, value),
  setLocale: (lang) => ipcRenderer.send(IPC.language, lang),
  onOpenSettings: (open) => {
    const listener = () => open();
    ipcRenderer.on(IPC.openSettings, listener);
    return () => ipcRenderer.removeListener(IPC.openSettings, listener);
  },
  onQuickCapture: (open) => {
    const listener = (
      _e: unknown,
      draft?: { text?: string; kind?: "note" | "task"; files?: unknown[] },
    ) => open(draft as Parameters<typeof open>[0]);
    ipcRenderer.on(IPC.quickCapture, listener);
    return () =>
      ipcRenderer.removeListener(IPC.quickCapture, listener);
  },
  onUpdateProgress: (cb) => {
    const listener = (_e: unknown, percent: number | null) => cb(percent);
    ipcRenderer.on(IPC.updateProgress, listener);
    return () =>
      ipcRenderer.removeListener(IPC.updateProgress, listener);
  },
  openExternal: (href) => ipcRenderer.invoke(IPC.openExternal, href),
  openPath: (target) => ipcRenderer.invoke(IPC.openPath, target),
  chooseLocalPath: (kind) =>
    ipcRenderer.invoke(IPC.chooseLocalPath, kind),
  copyImage: (png) => ipcRenderer.invoke(IPC.copyImage, png),
  copyText: (text) => ipcRenderer.send(IPC.copyText, text),
  notify: (title, body) => ipcRenderer.send(IPC.notify, title, body),
};

const snap: SnapBridge = {
  submit: (payload) => ipcRenderer.invoke(IPC.snapSubmit, payload),
  captureScreen: () => ipcRenderer.invoke(IPC.snapCapture),
  close: () => ipcRenderer.invoke(IPC.snapClose),
  openMain: (payload) => ipcRenderer.invoke(IPC.snapOpenMain, payload),
  onShown: (cb) => {
    const listener = (_: unknown, data?: unknown) => cb(data);
    ipcRenderer.on(IPC.snapShown, listener);
    return () => ipcRenderer.removeListener(IPC.snapShown, listener);
  },
  onClosing: (cb) => {
    const listener = () => cb();
    ipcRenderer.on(IPC.snapClosing, listener);
    return () => ipcRenderer.removeListener(IPC.snapClosing, listener);
  },
};

contextBridge.exposeInMainWorld("storageDesktop", desktop);
contextBridge.exposeInMainWorld("storageSnap", snap);
ipcRenderer.on(IPC.trimMemory, () => {
  webFrame.clearCache();
});
