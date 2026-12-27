import { execFileSync } from "node:child_process";
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { randomUUID } from "node:crypto";
import assert from "node:assert/strict";
import { withTempHome } from "./helpers/temp-home.mjs";

const { dir: home, env: baseEnv, cleanup } = withTempHome("storage-b1-");
const env = { ...baseEnv, STORAGE_IDLE_MS: "20000" };

const cli = (...args) =>
  JSON.parse(
    execFileSync(process.execPath, ["core/storage.mjs", ...args], {
      env,
      encoding: "utf8",
    }),
  );

cli("add", "Seed card", "--body", "Seed body");
const session = JSON.parse(readFileSync(join(home, "session.json"), "utf8"));

async function rawApi(key, op, arg = {}) {
  const res = await fetch(session.origin + "/api", {
    method: "POST",
    headers: {
      Authorization: "Bearer " + key,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({ op, arg }),
  });
  const text = await res.text();
  let json;
  try {
    json = JSON.parse(text);
  } catch {
    json = { error: text };
  }
  return { status: res.status, ok: res.ok, data: json };
}

let currentRev = 0;
async function uiApi(op, arg = {}) {
  const payload =
    op === "put" && arg.rev === undefined ? { ...arg, rev: currentRev } : arg;
  const res = await rawApi(session.key, op, payload);
  if (!res.ok) {
    throw new Error(`${op} failed (${res.status}): ${JSON.stringify(res.data)}`);
  }
  if (typeof res.data?.rev === "number") currentRev = res.data.rev;
  return res.data;
}

async function uploadAttachment(name, content) {
  const res = await fetch(session.origin + "/objects", {
    method: "PUT",
    headers: { Authorization: "Bearer " + session.key },
    body: Buffer.from(content, "utf8"),
  });
  assert.equal(res.status, 200);
  const meta = await res.json();
  return { name, ...meta };
}

function listObjects() {
  const dir = join(home, "objects");
  return readdirSync(dir)
    .sort()
    .map((name) => {
      const st = statSync(join(dir, name));
      return { name, size: st.size, mtimeMs: st.mtimeMs };
    });
}

try {
  const sync0 = await uiApi("sync", { rev: 0 });
  const folderA = randomUUID();
  const folderB = randomUUID();
  const folderDeleted = randomUUID();

  const layoutRes = await uiApi("fileLayout", {
    version: sync0.fileLayout?.version ?? 0,
    folders: [
      { id: folderA, name: "Folder A" },
      { id: folderB, name: "Folder B" },
    ],
  });
  const layoutVersion = layoutRes.fileLayout.version;

  const att1 = await uploadAttachment("doc1.txt", "content-one");
  const att2 = await uploadAttachment("doc2.txt", "content-two");
  const att3 = await uploadAttachment("doc3.txt", "content-three");

  const card1Id = randomUUID();
  const card2Id = randomUUID();

  await uiApi("put", {
    item: {
      id: card1Id,
      name: "Card 1",
      body: "Body 1",
      folder: "inbox",
      type: 31,
      done: false,
      star: false,
      pin: false,
      due: "",
      remind: "",
      files: [{ ...att1, container: folderA }, att2],
    },
  });
  const revAfterCard1 = currentRev;

  await uiApi("put", {
    item: {
      id: card2Id,
      name: "Card 2",
      body: "Body 2",
      folder: "inbox",
      type: 31,
      done: false,
      star: false,
      pin: false,
      due: "",
      remind: "",
      files: [att3],
    },
  });
  const revAfterCard2 = currentRev;

  const objectsBefore = listObjects();

  // 1. Agent key must be denied
  const agentDenied = await rawApi(session.agentKey, "moveFiles", {
    container: folderB,
    fileLayoutVersion: layoutVersion,
    files: [{ cardId: card1Id, index: 0, rev: revAfterCard2 }],
  });
  assert.equal(agentDenied.ok, false);
  assert.match(String(agentDenied.data?.error ?? ""), /Access denied/i);

  // 2. Reject stale fileLayoutVersion
  const staleLayout = await rawApi(session.key, "moveFiles", {
    container: folderB,
    fileLayoutVersion: layoutVersion - 1,
    files: [{ cardId: card1Id, index: 0, rev: revAfterCard2 }],
  });
  assert.equal(staleLayout.ok, false);

  // 3. Reject deleted/missing destination folder
  const missingFolder = await rawApi(session.key, "moveFiles", {
    container: folderDeleted,
    fileLayoutVersion: layoutVersion,
    files: [{ cardId: card1Id, index: 0, rev: revAfterCard2 }],
  });
  assert.equal(missingFolder.ok, false);

  // 4. Reject duplicate refs and out-of-range index
  const dupRefs = await rawApi(session.key, "moveFiles", {
    container: folderB,
    fileLayoutVersion: layoutVersion,
    files: [
      { cardId: card1Id, index: 0, rev: revAfterCard2 },
      { cardId: card1Id, index: 0, rev: revAfterCard2 },
    ],
  });
  assert.equal(dupRefs.ok, false);

  const badIndex = await rawApi(session.key, "moveFiles", {
    container: folderB,
    fileLayoutVersion: layoutVersion,
    files: [{ cardId: card1Id, index: 5, rev: revAfterCard2 }],
  });
  assert.equal(badIndex.ok, false);

  // 5. Move 1 of 2 attachments from Card 1 and attachment from Card 2 in one transaction
  const movedSnap = await uiApi("moveFiles", {
    container: folderB,
    fileLayoutVersion: layoutVersion,
    files: [
      { cardId: card1Id, index: 0, rev: revAfterCard2 },
      { cardId: card2Id, index: 0, rev: revAfterCard2 },
    ],
  });

  // No objects copied or rewritten on disk
  assert.deepEqual(listObjects(), objectsBefore);

  const c1Moved = movedSnap.items.find((c) => c.id === card1Id);
  const c2Moved = movedSnap.items.find((c) => c.id === card2Id);
  assert.equal(c1Moved.files[0].container, folderB);
  assert.equal(c1Moved.files[1].container, undefined); // untouched
  assert.equal(c2Moved.files[0].container, folderB);

  // Single operation in history; single-card undo is disabled
  assert.equal(movedSnap.undo, null);
  const opEvents = movedSnap.events.slice(0, 2);
  assert.equal(opEvents.length, 2);
  assert.ok(opEvents[0].operationId);
  assert.equal(opEvents[0].operationId, opEvents[1].operationId);
  assert.equal(opEvents[0].batchFileMove, true);
  assert.equal(opEvents[1].batchFileMove, true);

  const singleUndo = await rawApi(session.key, "undo", { rev: currentRev });
  assert.equal(singleUndo.ok, false);

  // 6. Review & undo the whole operation together
  const review1 = await uiApi("operation", { seq: opEvents[0].seq });
  assert.equal(review1.canUndo, true);
  assert.equal(review1.events.length, 2);

  const undoneSnap = await uiApi("undoOperation", {
    seq: opEvents[0].seq,
    count: review1.events.length,
    rev: currentRev,
  });
  const c1Restored = undoneSnap.items.find((c) => c.id === card1Id);
  const c2Restored = undoneSnap.items.find((c) => c.id === card2Id);
  assert.equal(c1Restored.files[0].container, folderA);
  assert.equal(c1Restored.files[1].container, undefined);
  assert.equal(c2Restored.files[0].container, undefined);

  // 7. Reject transaction atomically when one card has stale rev
  const staleCardMove = await rawApi(session.key, "moveFiles", {
    container: folderB,
    fileLayoutVersion: layoutVersion,
    files: [
      { cardId: card1Id, index: 0, rev: revAfterCard1 }, // stale!
      { cardId: card2Id, index: 0, rev: currentRev }, // fresh
    ],
  });
  assert.equal(staleCardMove.ok, false);
  const afterStale = await uiApi("sync", { rev: 0 });
  assert.equal(
    afterStale.items.find((c) => c.id === card2Id).files[0].container,
    undefined,
    "Fresh card must not be modified when another card in the batch is stale",
  );

  // 8. Undo must NOT overwrite a newer edit on any card in the operation
  const moved2 = await uiApi("moveFiles", {
    container: folderB,
    fileLayoutVersion: layoutVersion,
    files: [
      { cardId: card1Id, index: 0, rev: currentRev },
      { cardId: card2Id, index: 0, rev: currentRev },
    ],
  });
  const op2Seq = moved2.events[0].seq;
  const c1Current = moved2.items.find((c) => c.id === card1Id);

  // Newer edit to Card 1
  await uiApi("put", {
    item: { ...c1Current, body: "Fresh body edit" },
  });

  const reviewStale = await uiApi("operation", { seq: op2Seq });
  assert.equal(reviewStale.canUndo, false);

  const undoBlocked = await rawApi(session.key, "undoOperation", {
    seq: op2Seq,
    count: 2,
    rev: currentRev,
  });
  assert.equal(undoBlocked.ok, false);

  const afterBlockedUndo = await uiApi("sync", { rev: 0 });
  assert.equal(
    afterBlockedUndo.items.find((c) => c.id === card1Id).body,
    "Fresh body edit",
  );
  assert.equal(
    afterBlockedUndo.items.find((c) => c.id === card1Id).files[0].container,
    folderB,
  );
  assert.equal(
    afterBlockedUndo.items.find((c) => c.id === card2Id).files[0].container,
    folderB,
  );

  // 9. Move to root ("") and undo even after original folder is deleted
  const movedToRoot = await uiApi("moveFiles", {
    container: "",
    fileLayoutVersion: layoutVersion,
    files: [{ cardId: card2Id, index: 0, rev: currentRev }],
  });
  assert.equal(
    movedToRoot.items.find((c) => c.id === card2Id).files[0].container,
    undefined,
  );
  const rootOpSeq = movedToRoot.events[0].seq;

  // Delete folderB from layout, then undo moving from folderB -> root
  await uiApi("fileLayout", {
    version: layoutVersion,
    folders: [{ id: folderA, name: "Folder A" }],
  });
  const undoneDeletedOrigin = await uiApi("undoOperation", {
    seq: rootOpSeq,
    count: 1,
    rev: currentRev,
  });
  assert.equal(
    undoneDeletedOrigin.items.find((c) => c.id === card2Id).files[0].container,
    undefined,
    "Undoing into a deleted file folder must safely keep attachment at root",
  );
} finally {
  try {
    await rawApi(session.key, "shutdown", {});
  } catch {}
  cleanup();
}
