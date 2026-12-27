import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { randomUUID } from "node:crypto";
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  realpathSync,
  rmSync,
  statSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { withTempHome } from "./helpers/temp-home.mjs";

const { dir: home, env, cleanup: cleanupHome } = withTempHome(
  "storage-e2-home-",
);
const sandbox = mkdtempSync(join(tmpdir(), "storage-e2-work-"));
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

async function api(session, op, arg = {}) {
  const res = await fetch(session.origin + "/api", {
    method: "POST",
    headers: { Authorization: "Bearer " + session.key },
    body: JSON.stringify({ op, arg }),
  });
  if (!res.ok) throw Error(await res.text());
  return res.json();
}

try {
  // Start local server and read session for setting up fileLayout.
  cli("status");
  const session = JSON.parse(readFileSync(join(home, "session.json"), "utf8"));

  const fixtures = join(sandbox, "fixtures");
  mkdirSync(fixtures, { recursive: true });
  const rootBytes = Buffer.from("Root file contents — кириллица\n", "utf8");
  const report1Bytes = Buffer.from("%PDF-1.4 report one\n", "utf8");
  const report2Bytes = Buffer.from("%PDF-1.4 report two (different)\n", "utf8");
  const conBytes = Buffer.from("Windows reserved name content", "utf8");
  const badCharsBytes = Buffer.from([0x01, 0x02, 0x03, 0xfe, 0xff]);

  const fRoot = join(fixtures, "root-note.txt");
  const fReport1 = join(fixtures, "report.pdf");
  const fReport2Dir = join(fixtures, "dup");
  mkdirSync(fReport2Dir, { recursive: true });
  const fReport2 = join(fReport2Dir, "report.pdf");
  const fCon = join(fixtures, "con-src.txt");
  const fBad = join(fixtures, "bad-src.bin");

  writeFileSync(fRoot, rootBytes);
  writeFileSync(fReport1, report1Bytes);
  writeFileSync(fReport2, report2Bytes);
  writeFileSync(fCon, conBytes);
  writeFileSync(fBad, badCharsBytes);

  const cRoot = cli("import", fRoot, "--group", "Root item");
  const cRep1 = cli("import", fReport1, "--group", "Report 1");
  const cRep2 = cli("import", fReport2, "--group", "Report 2");
  const cCon = cli("import", fCon, "--group", "Reserved");
  const cBad = cli("import", fBad, "--group", "Bad chars");

  // Create nested fileLayout folders including an empty folder and invalid Windows chars.
  const workId = randomUUID();
  const reportsId = randomUUID();
  const emptyId = randomUUID();
  const badFolderId = randomUUID();
  await api(session, "fileLayout", {
    version: 0,
    folders: [
      { id: workId, name: "Work" },
      { id: reportsId, name: "Reports", parent: workId },
      { id: emptyId, name: "Empty Folder", parent: workId },
      { id: badFolderId, name: "Bad:Name*?" },
    ],
  });

  // Assign attachments to fileLayout containers and set tricky filenames.
  let snap = await api(session, "sync");
  const updateCard = async (id, patchFile) => {
    const card = snap.items.find((c) => c.id === id);
    const next = { ...card, files: card.files.map(patchFile) };
    const res = await api(session, "put", { item: next, rev: snap.rev });
    snap = { ...snap, rev: res.rev };
  };
  await updateCard(cRep1.id, (f) => ({ ...f, container: reportsId }));
  await updateCard(cRep2.id, (f) => ({ ...f, container: reportsId }));
  await updateCard(cCon.id, (f) => ({
    ...f,
    name: "CON.txt",
    container: workId,
  }));
  await updateCard(cBad.id, (f) => ({
    ...f,
    name: "a:b?c.txt",
    container: badFolderId,
  }));
  // cRoot stays in root (no container).
  assert.ok(cRoot.id);

  // Test preference persistence and inside-library guard.
  const { savedFileExportDir, saveFileExportDir } = await import(
    "../dist/file-export.mjs"
  );
  const exportDir = join(sandbox, "drive-export");
  mkdirSync(exportDir, { recursive: true });
  const insideDir = join(home, "nested-inside");
  mkdirSync(insideDir, { recursive: true });

  await assert.rejects(
    saveFileExportDir(home, home),
    /outside Storage/i,
  );
  await assert.rejects(
    saveFileExportDir(home, insideDir),
    /outside Storage/i,
  );
  const saved = await saveFileExportDir(home, exportDir);
  assert.equal(saved, realpathSync(exportDir));
  assert.equal(await savedFileExportDir(home), realpathSync(exportDir));
  await saveFileExportDir(home, null);
  assert.equal(await savedFileExportDir(home), null);

  // CLI guard against exporting inside the library.
  assert.match(cliFails("export-files", home), /outside Storage/i);
  assert.match(cliFails("export-files", insideDir), /outside Storage/i);

  // First export.
  const first = cli("export-files", exportDir);
  assert.equal(first.folders, 4);
  assert.equal(first.files, 5);
  assert.equal(first.written, 5);
  assert.equal(first.unchanged, 0);

  // Verify directory tree and exact bytes.
  assert.deepEqual(readFileSync(join(exportDir, "root-note.txt")), rootBytes);
  assert.equal(
    statSync(join(exportDir, "Work", "Empty Folder")).isDirectory(),
    true,
  );
  assert.deepEqual(
    readFileSync(join(exportDir, "Work", "_CON.txt")),
    conBytes,
  );
  assert.deepEqual(
    readFileSync(join(exportDir, "Bad_Name__", "a_b_c.txt")),
    badCharsBytes,
  );

  // Both same-named report.pdf files must exist with exact original bytes.
  const repA = join(exportDir, "Work", "Reports", "report.pdf");
  const repB = join(exportDir, "Work", "Reports", "report (2).pdf");
  assert.equal(existsSync(repA), true);
  assert.equal(existsSync(repB), true);
  const exportedReports = [readFileSync(repA), readFileSync(repB)].sort(
    Buffer.compare,
  );
  const expectedReports = [report1Bytes, report2Bytes].sort(Buffer.compare);
  assert.deepEqual(exportedReports, expectedReports);

  // Second export (idempotent update): no errors, nothing rewritten.
  const second = cli("export-files", exportDir);
  assert.equal(second.folders, 4);
  assert.equal(second.files, 5);
  assert.equal(second.written, 0);
  assert.equal(second.unchanged, 5);
  assert.deepEqual(readFileSync(join(exportDir, "root-note.txt")), rootBytes);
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
