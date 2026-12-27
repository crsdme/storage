import { autoUpdater } from "electron-updater";
import type { UpdateStatus } from "../../packages/contracts";

const { gt } = require("semver") as {
  gt: (a: string, b: string) => boolean;
};

export const current = process.env.STORAGE_BUILD_VERSION!;

let configured = false;
function configureUpdater() {
  if (configured) return;
  configured = true;
  autoUpdater.autoDownload = false;
  autoUpdater.autoInstallOnAppQuit = false;
  autoUpdater.allowPrerelease = current.includes("-");
  if (process.env.STORAGE_UPDATE_URL) {
    autoUpdater.setFeedURL({
      provider: "generic",
      url: process.env.STORAGE_UPDATE_URL,
    });
  }
}

function isOfflineError(error: unknown): boolean {
  const msg = String(error ?? "");
  return /ENOTFOUND|ECONNREFUSED|ETIMEDOUT|EAI_AGAIN|ERR_INTERNET_DISCONNECTED|ERR_NAME_NOT_RESOLVED|ERR_CONNECTION|404|No published versions|Cannot find latest/i.test(
    msg,
  );
}

export async function updateStatus(): Promise<UpdateStatus> {
  configureUpdater();
  try {
    const result = await autoUpdater.checkForUpdates();
    const next = result?.updateInfo?.version;
    if (next && gt(next, current)) {
      return { current, available: next, source: "remote" };
    }
    return { current };
  } catch (error) {
    if (isOfflineError(error)) return { current, offline: true };
    return { current, failed: true };
  }
}

export async function downloadUpdate(
  expectedVersion: string,
  onProgress?: (percent: number) => void,
): Promise<void> {
  configureUpdater();
  const check = await autoUpdater.checkForUpdates();
  const next = check?.updateInfo?.version;
  if (!next || next !== expectedVersion || !gt(next, current)) {
    throw Error("Update version mismatch");
  }
  const onDownloadProgress = (info: { percent?: number }) => {
    if (onProgress && typeof info.percent === "number") {
      onProgress(Math.min(100, Math.max(0, Math.round(info.percent))));
    }
  };
  autoUpdater.on("download-progress", onDownloadProgress);
  try {
    await autoUpdater.downloadUpdate();
    onProgress?.(100);
  } finally {
    autoUpdater.removeListener("download-progress", onDownloadProgress);
  }
}

export function installDownloadedUpdate() {
  autoUpdater.quitAndInstall(true, true);
}
