import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { withTempHome } from "./helpers/temp-home.mjs";

const { dir: home, env, cleanup: cleanupHome } = withTempHome(
  "storage-autobackup-home-",
);
const sandbox = mkdtempSync(join(tmpdir(), "storage-autobackup-work-"));
const backupsDir = join(sandbox, "backups");
const unrelatedDir = join(backupsDir, "keep-my-folder");
const cliPath = join(process.cwd(), "dist", "storage.mjs");

mkdirSync(unrelatedDir, { recursive: true });
writeFileSync(join(unrelatedDir, "note.txt"), "do not touch");

function cli(...args) {
  const out = execFileSync(process.execPath, [cliPath, ...args], {
    env,
    encoding: "utf8",
  }).trim();
  return out ? JSON.parse(out) : null;
}

try {
  const created = cli("add", "Auto-backup test card");
  assert.ok(created.id);

  const session = JSON.parse(readFileSync(join(home, "session.json"), "utf8"));
  const {
    isAutoBackupDue,
    readAutoBackupConfig,
    runAutoBackup,
    saveAutoBackupConfig,
  } = await import("../dist/auto-backup.mjs");

  // 1. Default config is disabled and not due.
  const initial = await readAutoBackupConfig(home);
  assert.equal(initial.enabled, false);
  assert.equal(initial.dir, null);
  assert.equal(isAutoBackupDue(initial), false);

  // 2. Rejects choosing a folder inside the library itself.
  const insideLib = join(home, "nested-backup");
  mkdirSync(insideLib, { recursive: true });
  await assert.rejects(
    saveAutoBackupConfig(home, { dir: insideLib }),
    /outside Storage/i,
  );

  // 3. Configure external folder, keep=2, interval=6h, enabled=true.
  const configured = await saveAutoBackupConfig(home, {
    dir: backupsDir,
    intervalHours: 6,
    keep: 2,
    enabled: true,
  });
  assert.equal(configured.enabled, true);
  assert.equal(configured.keep, 2);
  assert.equal(configured.intervalHours, 6);
  assert.equal(isAutoBackupDue(configured), true);

  // 4. Run 3 backups at distinct timestamps and verify rotation keeps only 2 latest.
  const t1 = new Date("2026-05-01T10:00:00.000Z");
  const t2 = new Date("2026-05-01T16:00:00.000Z");
  const t3 = new Date("2026-05-01T22:00:00.000Z");

  const r1 = await runAutoBackup(home, session, t1);
  assert.equal(r1.lastError, null);
  assert.equal(r1.lastReport?.verified, true);
  assert.equal(isAutoBackupDue(r1, t1.getTime() + 60_000), false);
  assert.equal(isAutoBackupDue(r1, t2.getTime()), true);

  await runAutoBackup(home, session, t2);
  const r3 = await runAutoBackup(home, session, t3);
  assert.equal(r3.lastError, null);
  assert.equal(r3.lastReport?.cards, 1);

  const dirs = readdirSync(backupsDir).sort();
  const managed = dirs.filter((d) => d.startsWith("Storage-AutoBackup-"));
  assert.equal(managed.length, 2, `Expected 2 rotated backups, got: ${managed}`);
  assert.equal(existsSync(join(unrelatedDir, "note.txt")), true);

  // 5. Reset clears dir and disables schedule.
  const reset = await saveAutoBackupConfig(home, { dir: null, enabled: false });
  assert.equal(reset.enabled, false);
  assert.equal(reset.dir, null);

  console.log("test-auto-backup passed");
} finally {
  try {
    cli("stop");
  } catch {}
  cleanupHome();
  rmSync(sandbox, { recursive: true, force: true });
}
