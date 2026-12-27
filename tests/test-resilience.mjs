import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { randomUUID } from "node:crypto";
import {
  existsSync,
  readdirSync,
  readFileSync,
  writeFileSync,
} from "node:fs";
import { join, resolve } from "node:path";
import { setTimeout as sleep } from "node:timers/promises";
import { PGlite } from "@electric-sql/pglite";
import { library } from "../dist/library.mjs";
import { backupAndVerify, check, restore } from "../dist/backup.mjs";
import { withTempHome } from "./helpers/temp-home.mjs";

const scaleIdx = process.argv.indexOf("--scale");
const scaleCount =
  scaleIdx !== -1 && Number(process.argv[scaleIdx + 1]) > 0
    ? Number(process.argv[scaleIdx + 1])
    : 10_000;

async function startServer(home) {
  const endpoint = join(home, "session.json");
  const child = spawn(process.execPath, [resolve("dist/storage.mjs"), "serve"], {
    env: { ...process.env, STORAGE_HOME: home, STORAGE_IDLE_MS: "120000" },
    stdio: ["ignore", "pipe", "pipe"],
    windowsHide: true,
  });
  let stderr = "";
  child.stderr.on("data", (buf) => {
    stderr += buf.toString();
  });
  for (let i = 0; i < 160; i++) {
    if (child.exitCode !== null)
      throw Error(`Server exited early (${child.exitCode}): ${stderr}`);
    if (existsSync(endpoint)) {
      try {
        const session = JSON.parse(readFileSync(endpoint, "utf8"));
        const res = await fetch(session.origin + "/api", {
          method: "POST",
          headers: { Authorization: "Bearer " + session.agentKey },
          body: JSON.stringify({ op: "ping" }),
        });
        if (res.ok && (await res.json()).home === home) {
          return { child, session };
        }
      } catch {}
    }
    await sleep(100);
  }
  child.kill("SIGKILL");
  throw Error("Timed out starting test server: " + stderr);
}

async function stopServer(child, session) {
  if (child.exitCode !== null) return;
  try {
    await fetch(session.origin + "/api", {
      method: "POST",
      headers: { Authorization: "Bearer " + session.key },
      body: JSON.stringify({ op: "stop" }),
      signal: AbortSignal.timeout(15000),
    });
  } catch {}
  for (let i = 0; i < 60 && child.exitCode === null; i++) await sleep(100);
  if (child.exitCode === null) child.kill("SIGKILL");
}

async function agentCall(session, op, arg, actor = "MCP") {
  const res = await fetch(session.origin + "/api", {
    method: "POST",
    headers: { Authorization: "Bearer " + session.agentKey },
    body: JSON.stringify({ op, arg, actor }),
  });
  if (!res.ok) throw Error(`agent ${op} failed: ${await res.text()}`);
  return res.json();
}

async function uploadBytes(session, buf) {
  const res = await fetch(session.origin + "/objects", {
    method: "PUT",
    headers: {
      Authorization: "Bearer " + session.agentKey,
      "Content-Length": String(buf.length),
    },
    body: buf,
  });
  if (!res.ok) throw Error(`upload failed: ${await res.text()}`);
  return res.json();
}

// 1. Large library test (10,000 by default; 100,000 with --scale 100000).
{
  const { dir, cleanup } = withTempHome("storage-scale-");
  let lib;
  try {
    lib = await library(dir);
    const data = await lib.exportData();
    const targetName = `Needle target ${scaleCount - 1}`;
    for (let i = 0; i < scaleCount; i++) {
      const id = randomUUID();
      const name = i === scaleCount - 1 ? targetName : `Item ${i}`;
      const body = "Offline local library stress entry.";
      data.cards.push({
        id,
        data: {
          id,
          name,
          folder: "inbox",
          body,
          type: 32,
          time: i,
          files: [],
          steps: [],
          due: "",
          remind: "",
          author: "CLI",
        },
        txt: `${name} ${body}`.toLowerCase(),
      });
    }
    const tRestore = performance.now();
    await lib.restoreData(data);
    const restoreMs = Math.round(performance.now() - tRestore);
    await lib.close();

    const tOpen = performance.now();
    lib = await library(dir);
    const openMs = Math.round(performance.now() - tOpen);

    const tSync = performance.now();
    const snap = await lib.run("sync", {});
    const syncMs = Math.round(performance.now() - tSync);
    assert.equal(snap.items.length, scaleCount);

    const tSearch = performance.now();
    const hits = await lib.run("search", { query: targetName, limit: 5 });
    const searchMs = Math.round(performance.now() - tSearch);
    assert.ok(hits.some((h) => h.name === targetName));

    const first = snap.items[0];
    const afterPut = await lib.run("put", {
      item: { ...first, name: "Updated at scale" },
      rev: snap.rev,
      delta: true,
    });
    assert.deepEqual(afterPut.changedIds, [first.id]);
    const delta = await lib.run("sync", { rev: snap.rev, delta: true });
    assert.deepEqual(delta.changedIds, [first.id]);

    if (scaleIdx !== -1) {
      console.log(
        JSON.stringify({
          scaleCount,
          restoreMs,
          openMs,
          syncMs,
          searchMs,
          rssMiB: Math.round(process.memoryUsage().rss / 1048576),
        }),
      );
    }
  } finally {
    await lib?.close();
    cleanup();
  }
}

// 2. Concurrent multi-agent writes, idempotent requestIds, object dedup, crash recovery & offline backup/restore.
{
  const { dir, cleanup } = withTempHome("storage-concurrent-");
  const backupBox = withTempHome("storage-concurrent-backup-");
  const restoredBox = withTempHome("storage-concurrent-restored-");
  let server;
  try {
    server = await startServer(dir);
    const { session } = server;
    const sharedPayload = Buffer.from("Shared attachment payload across agents");
    const uniquePayloads = Array.from({ length: 6 }, (_, i) =>
      Buffer.from(`Agent ${i} unique binary payload ${randomUUID()}`),
    );

    // 6 concurrent agents uploading same + unique objects and adding cards, plus duplicate requestId races.
    const sharedReqId = randomUUID();
    const workers = Array.from({ length: 6 }, async (_, i) => {
      const actor = i % 2 === 0 ? "MCP" : "CLI";
      const [sharedObj, uniqueObj] = await Promise.all([
        uploadBytes(session, sharedPayload),
        uploadBytes(session, uniquePayloads[i]),
      ]);
      const added = await agentCall(
        session,
        "add",
        {
          name: `Agent card ${i}`,
          body: `Written concurrently by ${actor} #${i}`,
          requestId: randomUUID(),
        },
        actor,
      );
      const imported = await agentCall(
        session,
        "import",
        {
          name: `Agent files ${i}`,
          files: [
            { name: "shared.txt", hash: sharedObj.hash, size: sharedObj.size },
            { name: `u-${i}.txt`, hash: uniqueObj.hash, size: uniqueObj.size },
          ],
          requestId: randomUUID(),
        },
        actor,
      );
      // Race the exact same requestId from all 6 agents simultaneously.
      const deduped = await agentCall(
        session,
        "add",
        {
          name: "Idempotent shared card",
          body: "Must exist exactly once",
          requestId: sharedReqId,
        },
        actor,
      );
      return { added, imported, deduped };
    });

    const results = await Promise.all(workers);
    const uniqueDedupIds = new Set(results.map((r) => r.deduped.id));
    assert.equal(uniqueDedupIds.size, 1);

    const listed = await agentCall(session, "search", {
      query: "Idempotent shared card",
      limit: 10,
    });
    assert.equal(
      listed.filter((x) => x.name === "Idempotent shared card").length,
      1,
    );

    // Create a half-written staging file, then SIGKILL the server process (simulate power loss / crash).
    const orphanPart = join(dir, "staging", `storage-${randomUUID()}.part`);
    writeFileSync(orphanPart, "partial crash bytes");
    const crashChild = server.child;
    const exited = new Promise((resolve) => crashChild.once("exit", resolve));
    crashChild.kill("SIGKILL");
    await exited;
    assert.ok(crashChild.exitCode !== null || crashChild.signalCode !== null);

    // Restart server on the same library after crash: orphan staging file must be cleaned and all data intact.
    server = await startServer(dir);
    assert.deepEqual(readdirSync(join(dir, "staging")), []);
    const postCrashReport = await check(dir, server.session);
    assert.equal(postCrashReport.missing.length, 0);
    assert.equal(postCrashReport.corrupt.length, 0);
    assert.ok(postCrashReport.referenced >= 7);

    // Verify all 13 cards (6 added + 6 imported + 1 idempotent) survived the crash.
    for (let i = 0; i < 6; i++) {
      const card = await agentCall(server.session, "read", {
        id: results[i].added.id,
      });
      assert.equal(card.name, `Agent card ${i}`);
    }

    // Offline backup, verification, and restore into a clean directory.
    const backupDir = join(backupBox.dir, "snap");
    const backupInfo = await backupAndVerify(dir, backupDir, server.session);
    assert.equal(backupInfo.cards, 13);
    assert.ok(backupInfo.objects >= 7);
    await stopServer(server.child, server.session);
    server = undefined;

    const restoredDir = join(restoredBox.dir, "lib");
    await restore(backupDir, restoredDir);
    const restoredServer = await startServer(restoredDir);
    try {
      const restoredCheck = await check(restoredDir, restoredServer.session);
      assert.equal(restoredCheck.missing.length, 0);
      assert.equal(restoredCheck.corrupt.length, 0);
      assert.equal(restoredCheck.referenced, postCrashReport.referenced);
      const card = await agentCall(restoredServer.session, "read", {
        id: results[0].imported.id,
      });
      assert.equal(card.files.length, 2);
    } finally {
      await stopServer(restoredServer.child, restoredServer.session);
    }
  } finally {
    if (server) await stopServer(server.child, server.session);
    cleanup();
    backupBox.cleanup();
    restoredBox.cleanup();
  }
}

// 3. Schema migration from legacy folders table (without notes/favorite) + legacy base64 attachments.
{
  const { dir, cleanup } = withTempHome("storage-schema-migration-");
  let lib;
  try {
    const legacy = new PGlite(join(dir, "db"));
    await legacy.exec(`
      CREATE TABLE folders(id uuid primary key, name text not null, parent uuid references folders(id));
      CREATE TABLE cards(id uuid primary key, data jsonb not null, txt text not null);
      CREATE TABLE events(seq serial primary key, summary jsonb not null, previous jsonb, request_id uuid unique, payload jsonb);
    `);
    const folderId = randomUUID();
    const cardId = randomUUID();
    await legacy.query("insert into folders(id,name,parent) values($1,$2,null)", [
      folderId,
      "Legacy folder",
    ]);
    await legacy.query("insert into cards values($1,$2,$3)", [
      cardId,
      JSON.stringify({
        id: cardId,
        name: "Legacy card",
        body: "Before migration",
        folder: folderId,
        type: 32,
        files: [
          {
            name: "legacy.txt",
            url:
              "data:text/plain;base64," +
              Buffer.from("Migrated offline content").toString("base64"),
          },
        ],
      }),
      "legacy card before migration",
    ]);
    await legacy.close();

    lib = await library(dir);
    const snap = await lib.run("sync", {});
    assert.equal(snap.folders.length, 1);
    assert.equal(snap.folders[0][1], "Legacy folder");
    const migrated = snap.items.find((c) => c.id === cardId);
    assert.ok(migrated);
    assert.equal(migrated.files[0].url, undefined);
    assert.equal(
      readFileSync(lib.store.path(migrated.files[0].hash), "utf8"),
      "Migrated offline content",
    );
    // Verify new folder columns (notes, favorite) work after ALTER TABLE migration.
    const updated = await lib.run("updateFolder", {
      row: [folderId, "Legacy folder"],
      before: ["Legacy folder"],
      beforeNotes: "",
      notes: "Folder note after migration",
      favorite: true,
      rev: snap.rev,
    });
    assert.equal(updated.folderNotes[folderId], "Folder note after migration");
    assert.ok(updated.favoriteFolders.includes(folderId));
  } finally {
    await lib?.close();
    cleanup();
  }
}
