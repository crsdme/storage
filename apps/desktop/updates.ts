import { createServer, type Server } from "node:http";
import { createReadStream, existsSync, readFileSync, statSync } from "node:fs";
import { basename, join } from "node:path";
import { autoUpdater } from "electron-updater";
import type { UpdateStatus } from "../../packages/contracts";

const { gt } = require("semver") as {
  gt: (a: string, b: string) => boolean;
};

export const current = process.env.STORAGE_BUILD_VERSION!;
export const localUpdatesDir = join(
  process.env.LOCALAPPDATA!,
  "Storage",
  "Updates",
);

let baseConfigured = false;
let localServer: Server | undefined;
let localUrl: string | undefined;

function readLocalNewerVersion(): string | null {
  try {
    const ymlPath = join(localUpdatesDir, "latest.yml");
    if (!existsSync(ymlPath)) return null;
    const raw = readFileSync(ymlPath, "utf8");
    const ver = /^version:\s*['"]?([^\s'"]+)['"]?/m.exec(raw)?.[1];
    const file = /^path:\s*['"]?([^\r\n'"]+)['"]?/m.exec(raw)?.[1]?.trim();
    if (!ver || !file || !gt(ver, current)) return null;
    if (!existsSync(join(localUpdatesDir, basename(file)))) return null;
    return ver;
  } catch {
    return null;
  }
}

async function ensureLocalFeedUrl(): Promise<string> {
  if (localUrl) return localUrl;
  localServer = createServer((req, res) => {
    const rawPath = (req.url || "/").split("?")[0].replace(/^\/+/, "");
    const name = basename(decodeURIComponent(rawPath));
    if (
      !name ||
      name !== decodeURIComponent(rawPath) ||
      !/^(latest\.yml|Storage-.*-Setup\.exe(\.blockmap)?)$/i.test(name)
    ) {
      res.writeHead(404).end();
      return;
    }
    const target = join(localUpdatesDir, name);
    if (!existsSync(target)) {
      res.writeHead(404).end();
      return;
    }
    const { size } = statSync(target);
    res.writeHead(200, {
      "Content-Type": name.endsWith(".yml")
        ? "text/yaml; charset=utf-8"
        : "application/octet-stream",
      "Content-Length": size,
    });
    createReadStream(target).pipe(res);
  });
  await new Promise<void>((resolve) =>
    localServer!.listen(0, "127.0.0.1", () => resolve()),
  );
  const addr = localServer.address();
  const port = typeof addr === "object" && addr ? addr.port : 0;
  localUrl = `http://127.0.0.1:${port}`;
  return localUrl;
}

async function configureUpdater(): Promise<"local" | "remote"> {
  if (!baseConfigured) {
    baseConfigured = true;
    autoUpdater.autoDownload = false;
    autoUpdater.autoInstallOnAppQuit = false;
    autoUpdater.allowPrerelease = current.includes("-");
  }
  if (readLocalNewerVersion()) {
    const url = await ensureLocalFeedUrl();
    autoUpdater.setFeedURL({ provider: "generic", url });
    return "local";
  }
  if (process.env.STORAGE_UPDATE_URL) {
    autoUpdater.setFeedURL({
      provider: "generic",
      url: process.env.STORAGE_UPDATE_URL,
    });
  } else {
    autoUpdater.setFeedURL({
      provider: "github",
      owner: "crsdme",
      repo: "storage",
    });
  }
  return "remote";
}

function isOfflineError(error: unknown): boolean {
  const msg = String(error ?? "");
  return /ENOTFOUND|ECONNREFUSED|ETIMEDOUT|EAI_AGAIN|ERR_INTERNET_DISCONNECTED|ERR_NAME_NOT_RESOLVED|ERR_CONNECTION|404|No published versions|Cannot find latest/i.test(
    msg,
  );
}

export async function updateStatus(): Promise<UpdateStatus> {
  const source = await configureUpdater();
  try {
    const result = await autoUpdater.checkForUpdates();
    const next = result?.updateInfo?.version;
    if (next && gt(next, current)) {
      return { current, available: next, source };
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
  await configureUpdater();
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
