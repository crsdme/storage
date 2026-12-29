import { type BrowserWindow, dialog, ipcMain } from "electron";
import { home } from "../../packages/client";
import type { Session } from "../../packages/contracts";
import {
  isAutoBackupDue,
  readAutoBackupConfig,
  runAutoBackup,
  saveAutoBackupConfig,
} from "../server/auto-backup";
import type { DesktopState } from "./ipc";

const STARTUP_DELAY_MS = 60_000;
const CHECK_INTERVAL_MS = 15 * 60_000;

export function registerAutoBackupIpc(
  window: BrowserWindow,
  state: DesktopState,
  getSession: () => Session | undefined,
) {
  ipcMain.handle("storage:auto-backup-dir", async (e, reset: unknown) => {
    if (e.senderFrame !== window.webContents.mainFrame || state.stopping)
      throw Error("Unavailable / Недоступно");
    if (reset === true) return saveAutoBackupConfig(home, { dir: null, enabled: false });
    const picked = await dialog.showOpenDialog(window, {
      title: state.ru
        ? "Папка для автоматических бэкапов"
        : "Automatic backups folder",
      properties: ["openDirectory", "createDirectory"],
    });
    if (picked.canceled || !picked.filePaths[0]) {
      return readAutoBackupConfig(home);
    }
    return saveAutoBackupConfig(home, { dir: picked.filePaths[0] });
  });

  ipcMain.handle("storage:auto-backup-set", async (e, payload: unknown) => {
    if (e.senderFrame !== window.webContents.mainFrame || state.stopping)
      throw Error("Unavailable / Недоступно");
    if (!payload || typeof payload !== "object")
      throw Error("Unavailable / Недоступно");
    const p = payload as {
      enabled?: unknown;
      intervalHours?: unknown;
      keep?: unknown;
    };
    return saveAutoBackupConfig(home, {
      ...(typeof p.enabled === "boolean" ? { enabled: p.enabled } : {}),
      ...(typeof p.intervalHours === "number"
        ? { intervalHours: p.intervalHours }
        : {}),
      ...(typeof p.keep === "number" ? { keep: p.keep } : {}),
    });
  });

  ipcMain.handle("storage:auto-backup-run", async (e) => {
    if (
      e.senderFrame !== window.webContents.mainFrame ||
      state.stopping ||
      state.backingUp
    )
      throw Error("Unavailable / Недоступно");
    const session = getSession();
    if (!session) throw Error("Unavailable / Недоступно");
    state.backingUp = true;
    try {
      return await runAutoBackup(home, session);
    } finally {
      state.backingUp = false;
    }
  });
}

export function startAutoBackupScheduler(
  state: DesktopState,
  getSession: () => Session | undefined,
) {
  let stopped = false;

  async function tick() {
    if (stopped || state.stopping || state.backingUp) return;
    const session = getSession();
    if (!session) return;
    try {
      const config = await readAutoBackupConfig(home);
      if (!isAutoBackupDue(config)) return;
      state.backingUp = true;
      try {
        await runAutoBackup(home, session);
      } finally {
        state.backingUp = false;
      }
    } catch {
      // Error is already persisted in auto-backup config for UI display.
    }
  }

  const initial = setTimeout(() => void tick(), STARTUP_DELAY_MS);
  const interval = setInterval(() => void tick(), CHECK_INTERVAL_MS);
  initial.unref?.();
  interval.unref?.();

  return {
    stop() {
      stopped = true;
      clearTimeout(initial);
      clearInterval(interval);
    },
  };
}
