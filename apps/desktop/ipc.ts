import {
  app,
  type BrowserWindow,
  clipboard,
  ClipboardItem as ElectronClipboardItem,
  dialog,
  ipcMain,
  nativeImage,
  Notification,
  shell,
} from "electron";
import { join } from "node:path";
import { home } from "../../packages/client";
import { existingLibrary } from "../../packages/client/location";
import { savedWorkspace, saveWorkspace } from "../../packages/client/workspace";
import {
  exportFilesTree,
  savedFileExportDir,
  saveFileExportDir,
} from "../server/file-export";
import { readAutoBackupConfig } from "../server/auto-backup";
import { registerAutoBackupIpc } from "./auto-backup-scheduler";
import { registerSidebarIpc } from "./sidebar-ipc";
import { mcpConfig } from "../mcp/config";
import { downloadUpdate, updateStatus } from "./updates";
import type { QuickCaptureConfig } from "./quick-capture";
import type { PanelWidths, Session } from "../../packages/contracts";

export type DesktopState = {
  widths: PanelWidths;
  nextLibrary?: { path: string; transfer: boolean };
  installUpdate?: boolean;
  stopping: boolean;
  backingUp?: boolean;
  checkingLibrary?: boolean;
  exportingFiles?: boolean;
  dirty: boolean;
  ru: boolean;
};

function backupFolderName(now = new Date()) {
  const pad = (n: number) => String(n).padStart(2, "0");
  return (
    "Storage Backup " +
    `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}_` +
    `${pad(now.getHours())}-${pad(now.getMinutes())}-${pad(now.getSeconds())}`
  );
}

export function registerDesktopIpc(
  window: BrowserWindow,
  script: string,
  state: DesktopState,
  remember: () => void,
  refreshTray: () => void,
  getSession: () => Session | undefined,
  quickCapture?: {
    status: () => QuickCaptureConfig;
    setEnabled: (enabled: boolean) => QuickCaptureConfig;
    update: (patch: {
      enabled?: boolean;
      accelerator?: string;
    }) => QuickCaptureConfig;
  },
) {
  const loginOptions = {
    path: process.execPath,
    args: ["--hidden"],
    name: "Storage.Desktop",
  };
  registerSidebarIpc(window);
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
  ipcMain.on("storage:copy-text", (event, text: unknown) => {
    if (event.senderFrame !== window.webContents.mainFrame) return;
    if (typeof text === "string" && text.length) clipboard.writeText(text);
  });
  ipcMain.handle("storage:copy-image", async (event, data: unknown) => {
    if (event.senderFrame !== window.webContents.mainFrame)
      throw Error("Unknown window");
    if (
      !(data instanceof Uint8Array) ||
      data.byteLength === 0 ||
      data.byteLength > 64 * 1024 * 1024
    )
      throw Error("Invalid image. / Недопустимое изображение.");
    const bytes = Uint8Array.from(data);
    const image = nativeImage.createFromBuffer(Buffer.from(bytes));
    if (image.isEmpty())
      throw Error("Invalid image. / Недопустимое изображение.");
    await clipboard.write([
      new ElectronClipboardItem({
        "image/png": new Blob([bytes], { type: "image/png" }),
      }),
    ]);
  });
  ipcMain.handle("storage:update", async (e, action, version) => {
    if (
      e.senderFrame !== window.webContents.mainFrame ||
      state.stopping ||
      !app.isPackaged
    )
      throw Error("Unavailable");
    if (action === "check") return updateStatus();
    if (action !== "install" || state.dirty || state.nextLibrary)
      throw Error("Unavailable");
    const status = await updateStatus();
    if (!status.available || status.available !== version || state.stopping)
      throw Error("Invalid update");
    const sendProgress = (pct: number | null) => {
      if (window.isDestroyed()) return;
      window.setProgressBar(
        pct === null ? -1 : Math.max(0, Math.min(1, pct / 100)),
      );
      window.webContents.send("storage:update-progress", pct);
    };
    try {
      sendProgress(0);
      await downloadUpdate(version, sendProgress);
    } finally {
      sendProgress(null);
    }
    if (state.stopping || state.dirty || state.nextLibrary)
      throw Error("Update cancelled");
    state.installUpdate = true;
    app.quit();
  });
  ipcMain.on("storage:notify", (e, title: unknown, body: unknown) => {
    if (e.senderFrame !== window.webContents.mainFrame) return;
    if (!Notification.isSupported()) return;
    const t = String(title ?? "").slice(0, 160);
    const b = String(body ?? "").slice(0, 300);
    if (!t) return;
    const n = new Notification({ title: t, body: b });
    n.on("click", () => {
      if (!window.isDestroyed()) {
        if (window.isMinimized()) window.restore();
        window.show();
        window.focus();
      }
    });
    n.show();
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
      fileExportDir: await savedFileExportDir(home),
      autoBackup: await readAutoBackupConfig(home),
      canSelectLibrary: !process.env.STORAGE_HOME,
      login:
        app.isPackaged && app.getLoginItemSettings(loginOptions).openAtLogin,
      quickCapture: quickCapture?.status(),
    };
  });
  ipcMain.handle("storage:quick-capture", async (e, payload: unknown) => {
    if (e.senderFrame !== window.webContents.mainFrame || !quickCapture)
      throw Error("Unavailable / Недоступно");
    if (typeof payload === "boolean") return quickCapture.setEnabled(payload);
    if (payload && typeof payload === "object") {
      const p = payload as { enabled?: unknown; accelerator?: unknown };
      return quickCapture.update({
        ...(typeof p.enabled === "boolean" ? { enabled: p.enabled } : {}),
        ...(typeof p.accelerator === "string"
          ? { accelerator: p.accelerator }
          : {}),
      });
    }
    throw Error("Unavailable / Недоступно");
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
  ipcMain.handle("storage:file-export-dir", async (e, reset) => {
    if (e.senderFrame !== window.webContents.mainFrame || state.stopping)
      throw Error("Unavailable / Недоступно");
    if (reset === true) return saveFileExportDir(home, null);
    const result = await dialog.showOpenDialog(window, {
      title: state.ru
        ? "Папка выгрузки файлов"
        : "Files export folder",
      properties: ["openDirectory", "createDirectory"],
    });
    if (!result.canceled) await saveFileExportDir(home, result.filePaths[0]);
    return savedFileExportDir(home);
  });
  ipcMain.handle("storage:inbox-dir", async (e) => {
    if (e.senderFrame !== window.webContents.mainFrame || state.stopping)
      throw Error("Unavailable / Недоступно");
    const result = await dialog.showOpenDialog(window, {
      title: state.ru
        ? "Выберите папку «Входящие» (Watch folder)"
        : "Choose Watch folder (Inbox)",
      properties: ["openDirectory", "createDirectory"],
    });
    return result.canceled ? null : result.filePaths[0];
  });
  ipcMain.handle("storage:file-export-run", async (e) => {
    const session = getSession();
    if (
      e.senderFrame !== window.webContents.mainFrame ||
      state.stopping ||
      state.exportingFiles ||
      !session
    )
      throw Error("Unavailable / Недоступно");
    const dest = await savedFileExportDir(home);
    if (!dest)
      throw Error(
        "Choose an export folder first. / Сначала выберите папку выгрузки.",
      );
    state.exportingFiles = true;
    window.setProgressBar(2);
    try {
      return await exportFilesTree(home, dest, session);
    } finally {
      state.exportingFiles = false;
      if (!window.isDestroyed()) window.setProgressBar(-1);
    }
  });
  ipcMain.handle("storage:backup", async (e) => {
    const session = getSession();
    if (
      e.senderFrame !== window.webContents.mainFrame ||
      state.stopping ||
      state.backingUp ||
      !session
    )
      throw Error("Unavailable / Недоступно");
    const result = await dialog.showOpenDialog(window, {
      title: state.ru
        ? "Выберите папку для резервной копии"
        : "Choose a folder for the backup",
      properties: ["openDirectory", "createDirectory"],
    });
    if (result.canceled || state.stopping) return null;
    const dest = join(result.filePaths[0], backupFolderName());
    state.backingUp = true;
    window.setProgressBar(2);
    try {
      const { backupAndVerify } = await import("../server/backup");
      return await backupAndVerify(home, dest, session);
    } finally {
      state.backingUp = false;
      if (!window.isDestroyed()) window.setProgressBar(-1);
    }
  });
  ipcMain.handle("storage:check-library", async (e) => {
    const session = getSession();
    if (
      e.senderFrame !== window.webContents.mainFrame ||
      state.stopping ||
      state.checkingLibrary ||
      !session
    )
      throw Error("Unavailable / Недоступно");
    state.checkingLibrary = true;
    window.setProgressBar(2);
    try {
      const { check } = await import("../server/backup");
      return await check(home, session);
    } finally {
      state.checkingLibrary = false;
      if (!window.isDestroyed()) window.setProgressBar(-1);
    }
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
  registerAutoBackupIpc(window, state, getSession);
}
