import { execFileSync } from "node:child_process";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { setTimeout as sleep } from "node:timers/promises";
import assert from "node:assert/strict";
import { withTempHome } from "./helpers/temp-home.mjs";

const { dir: home, env: baseEnv, cleanup } = withTempHome("storage-watch-");
const env = { ...baseEnv, STORAGE_IDLE_MS: "20000" };
const watchDir = mkdtempSync(join(tmpdir(), "storage-watch-ext-"));

const cli = (...args) =>
  JSON.parse(
    execFileSync(process.execPath, ["core/storage.mjs", ...args], {
      env,
      encoding: "utf8",
    }),
  );

cli("add", "Seed", "--body", "Seed");
const session = JSON.parse(readFileSync(join(home, "session.json"), "utf8"));

async function rawApi(token, op, arg = {}) {
  const res = await fetch(session.origin + "/api", {
    method: "POST",
    headers: {
      Authorization: "Bearer " + token,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({ op, arg }),
  });
  return { status: res.status, text: await res.text() };
}

try {
  // 1. Agent cannot call setInboxDir.
  const denied = await rawApi(session.agentKey, "setInboxDir", { path: watchDir });
  assert.equal(denied.status, 400);
  assert.match(denied.text, /Access denied/i);

  // 2. Rejects folder inside library home.
  const insideDir = join(home, "nested-bad");
  mkdirSync(insideDir, { recursive: true });
  const badRes = await rawApi(session.key, "setInboxDir", { path: insideDir });
  assert.equal(badRes.status, 400);
  assert.match(badRes.text, /outside Storage/i);

  // 3. Set custom Watch folder outside library.
  const okRes = await rawApi(session.key, "setInboxDir", { path: watchDir });
  assert.equal(okRes.status, 200);
  const okJson = JSON.parse(okRes.text);
  assert.equal(okJson.inbox.custom, true);
  assert.equal(okJson.inbox.path.toLowerCase(), watchDir.toLowerCase());

  // 4. Drop a file into the custom Watch folder -> automatically imported into library.
  const samplePath = join(watchDir, "scan-001.txt");
  writeFileSync(samplePath, "Watched folder content 123", "utf8");

  let importedCard = null;
  for (let i = 0; i < 30; i++) {
    await sleep(300);
    const syncRes = await rawApi(session.key, "sync", {});
    const snap = JSON.parse(syncRes.text);
    importedCard = snap.items.find((c) => c.name === "scan-001.txt");
    if (importedCard) break;
  }
  assert.ok(importedCard, "File from custom Watch folder was not auto-imported");
  assert.equal(importedCard.author, "Inbox");
  assert.equal(importedCard.files.length, 1);
  assert.equal(importedCard.files[0].name, "scan-001.txt");
  // Original stays untouched.
  assert.equal(readFileSync(samplePath, "utf8"), "Watched folder content 123");

  // 5. Reset back to default Inbox folder.
  const resetRes = await rawApi(session.key, "setInboxDir", { path: null });
  assert.equal(resetRes.status, 200);
  const resetJson = JSON.parse(resetRes.text);
  assert.equal(resetJson.inbox.custom, false);
  assert.equal(resetJson.inbox.path.toLowerCase(), join(home, "Inbox").toLowerCase());

  const check = cli("check");
  assert.deepEqual(check.missing, []);
  assert.deepEqual(check.corrupt, []);
  assert.equal(check.referenced, 1);

  console.log("Custom Watch folder (set, auto-import, outside-library guard, reset) passed");
} finally {
  try {
    cli("stop");
  } catch {}
  rmSync(watchDir, { recursive: true, force: true });
  cleanup();
}
