import { type BrowserWindow, dialog, ipcMain, shell } from "electron";
import { existsSync } from "node:fs";
import { isAbsolute, normalize } from "node:path";
import { IPC } from "../../packages/contracts";

export function registerSidebarIpc(window: BrowserWindow) {
  ipcMain.handle(IPC.openPath, async (event, target: unknown) => {
    if (
      event.senderFrame !== window.webContents.mainFrame ||
      typeof target !== "string"
    )
      throw Error("Invalid path. / Недопустимый путь.");
    const cleaned = target.trim();
    if (!cleaned || cleaned.length > 1000 || !isAbsolute(cleaned))
      throw Error("Absolute local path required. / Нужен абсолютный локальный путь.");
    const resolved = normalize(cleaned);
    if (!existsSync(resolved))
      throw Error("Path not found. / Путь не найден.");
    const err = await shell.openPath(resolved);
    if (err) throw Error(err);
  });

  ipcMain.handle(IPC.chooseLocalPath, async (event, kind: unknown) => {
    if (event.senderFrame !== window.webContents.mainFrame)
      throw Error("Unknown window");
    const isFile = kind === "file";
    const result = await dialog.showOpenDialog(window, {
      properties: [isFile ? "openFile" : "openDirectory"],
    });
    if (result.canceled || !result.filePaths.length) return null;
    return result.filePaths[0] ?? null;
  });
}
