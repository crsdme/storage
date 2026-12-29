import { createHash, randomUUID } from "node:crypto";
import {
  mkdir,
  readdir,
  readFile,
  rename,
  rm,
  writeFile,
} from "node:fs/promises";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import type { AutoBackupConfig, Session } from "../../packages/contracts";
import { backupAndVerify } from "./backup";
import { assertOutsideLibrary } from "./file-export";

const VALID_INTERVALS = new Set([6, 12, 24, 168]);
const BACKUP_DIR_PATTERN =
  /^Storage-AutoBackup-\d{4}-\d{2}-\d{2}_\d{2}-\d{2}-\d{2}(?:-\d+)?$/;

const DEFAULT_CONFIG: AutoBackupConfig = {
  enabled: false,
  dir: null,
  intervalHours: 24,
  keep: 5,
  lastRunAt: null,
  lastError: null,
  lastReport: null,
};

function configFile(home: string) {
  const base = process.env.LOCALAPPDATA || tmpdir();
  const profile = createHash("sha256").update(home.toLowerCase()).digest("hex");
  return join(base, "Storage", "auto-backups", profile + ".json");
}

function normalizeConfig(raw: unknown): AutoBackupConfig {
  if (!raw || typeof raw !== "object") return { ...DEFAULT_CONFIG };
  const obj = raw as Record<string, unknown>;
  const intervalHours =
    typeof obj.intervalHours === "number" && VALID_INTERVALS.has(obj.intervalHours)
      ? obj.intervalHours
      : DEFAULT_CONFIG.intervalHours;
  const keep =
    typeof obj.keep === "number" &&
    Number.isInteger(obj.keep) &&
    obj.keep >= 1 &&
    obj.keep <= 50
      ? obj.keep
      : DEFAULT_CONFIG.keep;
  const dir = typeof obj.dir === "string" && obj.dir.trim() ? obj.dir.trim() : null;
  const enabled = Boolean(obj.enabled) && Boolean(dir);
  const lastRunAt =
    typeof obj.lastRunAt === "string" ? obj.lastRunAt : null;
  const lastError =
    typeof obj.lastError === "string" ? obj.lastError : null;
  const lastReport =
    obj.lastReport && typeof obj.lastReport === "object"
      ? (obj.lastReport as AutoBackupConfig["lastReport"])
      : null;
  return { enabled, dir, intervalHours, keep, lastRunAt, lastError, lastReport };
}

async function writeConfig(home: string, config: AutoBackupConfig) {
  const file = configFile(home);
  await mkdir(dirname(file), { recursive: true });
  const tmp = file + "." + randomUUID();
  try {
    await writeFile(tmp, JSON.stringify(config, null, 2) + "\n", {
      flag: "wx",
    });
    await rename(tmp, file);
  } finally {
    await rm(tmp, { force: true });
  }
}

export async function readAutoBackupConfig(
  home: string,
): Promise<AutoBackupConfig> {
  try {
    const text = await readFile(configFile(home), "utf8");
    return normalizeConfig(JSON.parse(text));
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === "ENOENT") {
      return { ...DEFAULT_CONFIG };
    }
    return { ...DEFAULT_CONFIG };
  }
}

export async function saveAutoBackupConfig(
  home: string,
  patch: Partial<Pick<AutoBackupConfig, "enabled" | "dir" | "intervalHours" | "keep">>,
): Promise<AutoBackupConfig> {
  const current = await readAutoBackupConfig(home);
  let nextDir = current.dir;
  if ("dir" in patch) {
    nextDir = patch.dir ? await assertOutsideLibrary(home, patch.dir) : null;
  }
  const nextInterval =
    patch.intervalHours !== undefined && VALID_INTERVALS.has(patch.intervalHours)
      ? patch.intervalHours
      : current.intervalHours;
  const nextKeep =
    patch.keep !== undefined &&
    Number.isInteger(patch.keep) &&
    patch.keep >= 1 &&
    patch.keep <= 50
      ? patch.keep
      : current.keep;
  const nextEnabled =
    nextDir === null
      ? false
      : patch.enabled !== undefined
        ? Boolean(patch.enabled)
        : current.enabled;
  const next: AutoBackupConfig = {
    ...current,
    dir: nextDir,
    intervalHours: nextInterval,
    keep: nextKeep,
    enabled: nextEnabled,
  };
  await writeConfig(home, next);
  return next;
}

export function isAutoBackupDue(config: AutoBackupConfig, now = Date.now()) {
  if (!config.enabled || !config.dir) return false;
  if (!config.lastRunAt) return true;
  const last = Date.parse(config.lastRunAt);
  if (!Number.isFinite(last)) return true;
  return now - last >= config.intervalHours * 3600_000;
}

function autoBackupName(now = new Date()) {
  const pad = (n: number) => String(n).padStart(2, "0");
  return (
    "Storage-AutoBackup-" +
    `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}_` +
    `${pad(now.getHours())}-${pad(now.getMinutes())}-${pad(now.getSeconds())}`
  );
}

async function uniqueBackupDest(dir: string, now: Date) {
  const base = autoBackupName(now);
  const existing = new Set(await readdir(dir));
  if (!existing.has(base)) return join(dir, base);
  for (let i = 2; i < 1000; i++) {
    const candidate = `${base}-${i}`;
    if (!existing.has(candidate)) return join(dir, candidate);
  }
  throw Error("Too many backups in the same second.");
}

export async function rotateAutoBackups(dir: string, keep: number) {
  const entries = await readdir(dir, { withFileTypes: true });
  const managed = entries
    .filter((entry) => entry.isDirectory() && BACKUP_DIR_PATTERN.test(entry.name))
    .map((entry) => entry.name)
    .sort((a, b) => b.localeCompare(a));
  const removed: string[] = [];
  for (const name of managed.slice(keep)) {
    const full = join(dir, name);
    await rm(full, { recursive: true, force: true, maxRetries: 3 });
    removed.push(name);
  }
  return removed;
}

export async function runAutoBackup(
  home: string,
  session: Session,
  now = new Date(),
): Promise<AutoBackupConfig> {
  const current = await readAutoBackupConfig(home);
  if (!current.dir) {
    throw Error(
      "Choose a backup folder first. / Сначала выберите папку для бэкапов.",
    );
  }
  try {
    const root = await assertOutsideLibrary(home, current.dir);
    const dest = await uniqueBackupDest(root, now);
    const report = await backupAndVerify(home, dest, session);
    await rotateAutoBackups(root, current.keep);
    const updated: AutoBackupConfig = {
      ...current,
      dir: root,
      lastRunAt: now.toISOString(),
      lastError: null,
      lastReport: report,
    };
    await writeConfig(home, updated);
    return updated;
  } catch (error) {
    const message =
      error instanceof Error && error.message ? error.message : String(error);
    const failed: AutoBackupConfig = {
      ...current,
      lastError: message,
    };
    await writeConfig(home, failed).catch(() => {});
    throw error;
  }
}
