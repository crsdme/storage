import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { withTempHome } from "./helpers/temp-home.mjs";

const { dir: home, env, cleanup } = withTempHome("storage-list-views-");
const cliPath = join(process.cwd(), "dist", "storage.mjs");

function cli(...args) {
  return execFileSync(process.execPath, [cliPath, ...args], {
    env,
    encoding: "utf8",
  }).trim();
}

async function uiCall(session, op, arg, key = session.key) {
  const res = await fetch(session.origin + "/api", {
    method: "POST",
    headers: { Authorization: "Bearer " + key },
    body: JSON.stringify({ op, arg, actor: "You" }),
  });
  const text = await res.text();
  let body = text;
  try {
    body = JSON.parse(text);
  } catch {}
  return { ok: res.ok, status: res.status, body };
}

try {
  const seed = JSON.parse(cli("add", "Views seed"));
  assert.ok(seed.id);

  const session = JSON.parse(readFileSync(join(home, "session.json"), "utf8"));

  // 1. Agent key cannot saveListViews.
  const denied = await uiCall(
    session,
    "saveListViews",
    { folder: "inbox", views: [{ id: "v1", name: "List", kind: "list" }] },
    session.agentKey,
  );
  assert.equal(denied.ok, false);

  // 2. Save multiple views (List + Table + 2 different Kanbans) for Inbox.
  const views = [
    { id: "v-list", name: "List", kind: "list" },
    {
      id: "v-table",
      name: "Table",
      kind: "table",
      sortBy: "title",
      sortDir: "asc",
      visibleProps: ["status", "due", "color"],
    },
    { id: "v-kanban-status", name: "By Status", kind: "board", groupBy: "status" },
    { id: "v-kanban-color", name: "By Color", kind: "board", groupBy: "color" },
  ];

  const saved = await uiCall(session, "saveListViews", { folder: "inbox", views });
  assert.equal(saved.ok, true, JSON.stringify(saved.body));
  assert.equal(saved.body.listViews.inbox.length, 4);

  // 3. Snapshot returns persisted listViews.
  const snap = await uiCall(session, "sync", {});
  assert.equal(snap.ok, true);
  assert.deepEqual(
    snap.body.listViews.inbox.map((v) => v.id),
    ["v-list", "v-table", "v-kanban-status", "v-kanban-color"],
  );

  // 4. Duplicate view ID is rejected.
  const dup = await uiCall(session, "saveListViews", {
    folder: "inbox",
    views: [
      { id: "same", name: "A", kind: "list" },
      { id: "same", name: "B", kind: "table" },
    ],
  });
  assert.equal(dup.ok, false);

  console.log("passed");
} finally {
  cleanup();
}
