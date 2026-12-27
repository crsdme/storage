import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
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

const { dir: home, env, cleanup: cleanupHome } = withTempHome("storage-e1-home-");
const sandbox = mkdtempSync(join(tmpdir(), "storage-e1-work-"));
const cliPath = join(process.cwd(), "dist", "storage.mjs");

function cli(...args) {
  const out = execFileSync(process.execPath, [cliPath, ...args], {
    env,
    encoding: "utf8",
  }).trim();
  return out ? JSON.parse(out) : null;
}

function cliFails(...args) {
  let failed = false;
  let stderr = "";
  try {
    execFileSync(process.execPath, [cliPath, ...args], {
      env,
      encoding: "utf8",
      stdio: ["ignore", "pipe", "pipe"],
    });
  } catch (error) {
    failed = true;
    stderr = String(error.stderr || error.message);
  }
  assert.equal(failed, true, `Expected CLI to fail: ${args.join(" ")}`);
  return stderr;
}

function snapshotObjects(root) {
  const result = new Map();
  const objectsDir = join(root, "objects");
  if (!existsSync(objectsDir)) return result;
  for (const sub of readdirSync(objectsDir, { withFileTypes: true })) {
    if (!sub.isDirectory()) continue;
    for (const file of readdirSync(join(objectsDir, sub.name), {
      withFileTypes: true,
    })) {
      if (!file.isFile()) continue;
      const full = join(objectsDir, sub.name, file.name);
      result.set(file.name, Buffer.from(readFileSync(full)));
    }
  }
  return result;
}

function sha256(buf) {
  return createHash("sha256").update(buf).digest("hex");
}

try {
  // 1. Seed temporary library with cards and binary/text attachments.
  const fixtures = join(sandbox, "fixtures");
  mkdirSync(fixtures, { recursive: true });
  const textBytes = Buffer.from("Резервная копия Storage\nLine 2\n", "utf8");
  const binBytes = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 1, 2, 3, 255]);
  const textFile = join(fixtures, "note.txt");
  const binFile = join(fixtures, "sample.bin");
  writeFileSync(textFile, textBytes);
  writeFileSync(binFile, binBytes);

  const task = cli(
    "add",
    "Prepare release backup",
    "--task",
    "--body",
    "Verify backup and restore flow",
    "--step",
    "Create backup",
    "--step",
    "Verify checksums",
  );
  const imported = cli("import", textFile, binFile, "--group", "Archive bundle");
  assert.equal(imported.files, 2);

  // Capture source state before backup.
  const objectsBefore = snapshotObjects(home);
  assert.equal(objectsBefore.size, 2);
  const textHash = sha256(textBytes);
  const binHash = sha256(binBytes);
  assert.deepEqual(objectsBefore.get(textHash), textBytes);
  assert.deepEqual(objectsBefore.get(binHash), binBytes);
  const checkBefore = cli("check");
  assert.equal(checkBefore.referenced, 2);
  assert.deepEqual(checkBefore.missing, []);
  assert.deepEqual(checkBefore.corrupt, []);

  // 2. Verified backup (check + backup + verify with temporary restore).
  const backupDir = join(sandbox, "backup-verified");
  const report = cli("backup", backupDir, "--verify");
  assert.equal(report.verified, true);
  assert.equal(report.dest, backupDir);
  assert.equal(report.cards, 2);
  assert.equal(report.objects, 2);
  assert.equal(report.unreferenced, 0);

  // 3. Standalone verify command.
  const verified = cli("verify", backupDir);
  assert.equal(verified.verified, true);
  assert.equal(verified.cards, 2);
  assert.equal(verified.objects, 2);

  // 4. JSON export command.
  const exportFile = join(sandbox, "library-export.json");
  const exported = cli("export", exportFile);
  assert.equal(exported.file, exportFile);
  assert.equal(exported.cards, 2);
  const parsedExport = JSON.parse(readFileSync(exportFile, "utf8"));
  assert.equal(parsedExport.version, 1);
  assert.equal(parsedExport.cards.length, 2);
  assert.match(cliFails("export", join(home, "inside.json")), /outside the source/i);

  // 5. Restore into a clean directory and verify cards + attachment bytes.
  const restoredDir = join(sandbox, "restored-library");
  const restoredInfo = cli("restore", backupDir, restoredDir);
  assert.equal(restoredInfo.cards, 2);
  assert.equal(restoredInfo.objects, 2);

  const { library } = await import("../dist/library.mjs");
  const restoredLib = await library(restoredDir);
  try {
    const snap = await restoredLib.run("sync");
    assert.equal(snap.items.length, 2);
    const restoredTask = snap.items.find((c) => c.id === task.id);
    assert.equal(restoredTask.name, "Prepare release backup");
    assert.equal(restoredTask.steps.length, 2);
    const restoredBundle = snap.items.find((c) => c.id === imported.id);
    assert.equal(restoredBundle.files.length, 2);
    assert.deepEqual(
      readFileSync(restoredLib.store.path(textHash)),
      textBytes,
    );
    assert.deepEqual(
      readFileSync(restoredLib.store.path(binHash)),
      binBytes,
    );
  } finally {
    await restoredLib.close();
  }

  // 6. Verify source library was not modified.
  const objectsAfter = snapshotObjects(home);
  assert.equal(objectsAfter.size, objectsBefore.size);
  for (const [hash, bytes] of objectsBefore) {
    assert.deepEqual(objectsAfter.get(hash), bytes);
  }
  const checkAfter = cli("check");
  assert.deepEqual(checkAfter, checkBefore);

  // 7. Negative verification cases on backup copy.
  const backupObjPath = join(backupDir, "objects", textHash.slice(0, 2), textHash);
  writeFileSync(backupObjPath, Buffer.from("corrupted bytes"));
  assert.match(cliFails("verify", backupDir), /Object checksum mismatch/);
  rmSync(backupObjPath);
  assert.match(cliFails("verify", backupDir), /Missing object/);
  writeFileSync(backupObjPath, textBytes);
  writeFileSync(join(backupDir, "library.json"), '{"version":1,"tampered":true}');
  assert.match(cliFails("verify", backupDir), /Backup checksum mismatch/);

  // 8. Negative case: corrupted source library blocks backup --verify before creating dest.
  const sourceObjPath = join(home, "objects", binHash.slice(0, 2), binHash);
  writeFileSync(sourceObjPath, Buffer.from("broken source"));
  const blockedBackup = join(sandbox, "backup-blocked");
  assert.match(
    cliFails("backup", blockedBackup, "--verify"),
    /Library integrity check failed/,
  );
  assert.equal(existsSync(blockedBackup), false);
} finally {
  try {
    execFileSync(process.execPath, [cliPath, "stop"], {
      env,
      stdio: "ignore",
    });
  } catch {}
  cleanupHome();
  rmSync(sandbox, { recursive: true, force: true });
}
