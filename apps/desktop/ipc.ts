import { app, type BrowserWindow, dialog, ipcMain, shell } from "electron";
import { mkdir } from "node:fs/promises";
import { join } from "node:path";
import { home } from "../../packages/client";
import { existingLibrary } from "../../packages/client/location";
import { savedWorkspace, saveWorkspace } from "../../packages/client/workspace";
import { mcpConfig } from "../mcp/config";
import { inspectUpdate, updateStatus, updatesFolder } from "./updates";
import type { PanelWidths } from "../../packages/contracts";

export type DesktopState = {
  widths: PanelWidths;
  nextLibrary?: { path: string; transfer: boolean };
  installer?: string;
  stopping: boolean;
  dirty: boolean;
  ru: boolean;
};

export function registerDesktopIpc(
  window: BrowserWindow,
  script: string,
  state: DesktopState,
  remember: () => void,
  refreshTray: () => void,
) {
  const loginOptions = {
    path: process.execPath,
    args: ["--hidden"],
    name: "Storage.Desktop",
  };
  ipcMain.handle("storage:open-external", async (event, href: unknown) => {
    if (
      event.senderFrame !== window.webContents.mainFrame ||
      typeof href !== "string"
    )
      throw Error("Invalid link. / Недопустимая ссылка.");
    const url = new URL(href);
    if (!["http:", "https:"].includes(url.protocol))
      throw Error("Invalid link. / Недопустимая ссылка.");
    await shell.openExternal(url.href);
  });
  ipcMain.handle("storage:update", async (e, action, version) => {
    if (
      e.senderFrame !== window.webContents.mainFrame ||
      state.stopping ||
      !app.isPackaged
    )
      throw Error("Unavailable");
    if (action === "check") return updateStatus();
    if (action === "folder") {
      await mkdir(updatesFolder, { recursive: true });
      if (await shell.openPath(updatesFolder)) throw Error("Unavailable");
      return;
    }
    if (action !== "install" || state.dirty || state.nextLibrary)
      throw Error("Unavailable");
    const checked = await inspectUpdate();
    if (!checked || checked.version !== version || state.stopping)
      throw Error("Invalid update");
    if (
      dialog.showMessageBoxSync(window, {
        message:
          (state.ru
            ? "Закрыть Storage и запустить установщик "
            : "Close Storage and start setup for ") +
          checked.version +
          "?",
        detail: state.ru
          ? "Отключите MCP. Для переносной версии будет создана отдельная установка."
          : "Disconnect MCP. Portable builds will be installed separately.",
        buttons: state.ru ? ["Отмена", "Установить"] : ["Cancel", "Install"],
        defaultId: 0,
        cancelId: 0,
      }) !== 1
    )
      return;
    const ready = await inspectUpdate(true);
    if (
      !ready ||
      ready.version !== version ||
      state.stopping ||
      state.dirty ||
      state.nextLibrary
    )
      throw Error("Update changed");
    state.installer = ready.path;
    app.quit();
  });
  ipcMain.handle("storage:settings", async (e) => {
    if (e.senderFrame !== window.webContents.mainFrame)
      throw Error("Unknown window");
    return {
      widths: state.widths,
      packaged: app.isPackaged,
      mcpConfig: mcpConfig(script),
      libraryPath: home,
      workspace: await savedWorkspace(),
      canSelectLibrary: !process.env.STORAGE_HOME,
      login:
        app.isPackaged && app.getLoginItemSettings(loginOptions).openAtLogin,
    };
  });
  ipcMain.handle("storage:workspace", async (e, reset) => {
    if (e.senderFrame !== window.webContents.mainFrame || state.stopping)
      throw Error("Unavailable / Недоступно");
    if (reset === true) await saveWorkspace(null);
    else {
      const result = await dialog.showOpenDialog(window, {
        title: state.ru ? "Папка выгрузки MCP" : "MCP export folder",
        properties: ["openDirectory", "createDirectory"],
      });
      if (!result.canceled) await saveWorkspace(result.filePaths[0]);
    }
    return savedWorkspace();
  });
  ipcMain.handle("storage:choose-library", async (e, transfer = false) => {
    if (
      e.senderFrame !== window.webContents.mainFrame ||
      process.env.STORAGE_HOME ||
      state.stopping
    )
      throw Error("Unavailable / Недоступно");
    const result = await dialog.showOpenDialog(window, {
      title: transfer
        ? state.ru
          ? "Куда перенести библиотеку?"
          : "Choose a destination folder"
        : state.ru
          ? "Выберите библиотеку Storage"
          : "Choose a Storage library",
      properties: ["openDirectory"],
    });
    if (result.canceled || state.stopping) return;
    const path = transfer
      ? join(result.filePaths[0], "Storage Library")
      : existingLibrary(result.filePaths[0]);
    if (path.toLowerCase() === home.toLowerCase()) return;
    if (
      dialog.showMessageBoxSync(window, {
        message: transfer
          ? state.ru
            ? "Скопировать библиотеку и перезапустить Storage?"
            : "Copy the library and restart Storage?"
          : state.ru
            ? "Перезапустить Storage с другой библиотекой?"
            : "Restart Storage with another library?",
        detail:
          path +
          "\n" +
          (transfer
            ? state.ru
              ? "Исходная библиотека и необработанные файлы Inbox останутся на месте. Обновите настройки MCP после переноса."
              : "The original library and unprocessed Inbox files stay here. Refresh MCP settings after moving."
            : state.ru
              ? "Файлы останутся на месте. Обновите настройки MCP после переключения."
              : "Files stay in place. Refresh your MCP configuration after switching."),
        buttons: state.ru ? ["Отмена", "Перезапустить"] : ["Cancel", "Restart"],
        defaultId: 0,
        cancelId: 0,
      }) !== 1
    )
      return;
    state.nextLibrary = { path, transfer };
    app.quit();
  });
  ipcMain.handle("storage:login", (e, enabled) => {
    if (
      e.senderFrame !== window.webContents.mainFrame ||
      !app.isPackaged ||
      typeof enabled !== "boolean"
    )
      throw Error("Unexpected login request");
    app.setLoginItemSettings({ ...loginOptions, openAtLogin: enabled });
    return app.getLoginItemSettings(loginOptions).openAtLogin;
  });
  ipcMain.on(
    "storage:resize",
    (e, side: keyof PanelWidths, value: number | null) => {
      if (
        e.senderFrame !== window.webContents.mainFrame ||
        (side !== "left" && side !== "right")
      )
        return;
      if (value === null) delete state.widths[side];
      else if (
        typeof value === "number" &&
        Number.isInteger(value) &&
        value >= 190 &&
        value <= 540
      )
        state.widths[side] = value;
      remember();
    },
  );
  ipcMain.on("storage:editing", (e, value) => {
    if (
      e.senderFrame === window.webContents.mainFrame &&
      typeof value === "boolean"
    )
      state.dirty = value;
  });
  ipcMain.on("storage:language", (e, value) => {
    if (e.senderFrame === window.webContents.mainFrame) {
      state.ru = value === "ru";
      refreshTray();
    }
  });
}
