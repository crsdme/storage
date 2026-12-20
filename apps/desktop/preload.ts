import { contextBridge, ipcRenderer } from "electron";
import type { DesktopBridge } from "../../packages/contracts";
const desktop: DesktopBridge = {
  readSettings: () => ipcRenderer.invoke("storage:settings"),
  resize: (side, width) => ipcRenderer.send("storage:resize", side, width),
  setLogin: (enabled) => ipcRenderer.invoke("storage:login", enabled),
  version: process.versions.electron,
  setDirty: (value) => ipcRenderer.send("storage:editing", value),
  setLocale: (lang) => ipcRenderer.send("storage:language", lang),
  onOpenSettings: (open) => {
    const listener = () => open();
    ipcRenderer.on("storage:open-settings", listener);
    return () => ipcRenderer.removeListener("storage:open-settings", listener);
  },
  openExternal: (href) => ipcRenderer.invoke("storage:open-external", href),
};
contextBridge.exposeInMainWorld("storageDesktop", desktop);
