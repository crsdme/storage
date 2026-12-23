import { PGlite } from "@electric-sql/pglite";
import { library } from "../dist/library.mjs";
import { mkdtempSync, readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { randomUUID } from "node:crypto";
import assert from "node:assert/strict";
import { setTimeout as sleep } from "node:timers/promises";
import { scheduler, windowsAlert } from "../dist/reminders.mjs";
import { rmSync } from "node:fs";
if (process.platform === "win32") {
  const { stdout } = await windowsAlert("Sample <title> & text", true);
  assert.match(stdout, /placement="appLogoOverride".*icon\.png/);
  assert.match(stdout, /Sample &lt;title&gt; &amp; text/);
}
const home = mkdtempSync(join(tmpdir(), "Storage migration "));
const legacy = new PGlite(join(home, "db"));
await legacy.exec(`CREATE TABLE cards(id uuid primary key,data jsonb not null,txt text not null);
CREATE TABLE events(seq serial primary key,summary jsonb not null, previous jsonb,request_id uuid unique,payload jsonb)`);
const id = randomUUID();
const old = {
  id,
  name: "Before",
  body: "",
  folder: "inbox",
  type: 32,
  files: [{ name: "a.txt", url: "data:text/plain;base64,YWJj" }],
};
await legacy.query("insert into cards values($1,$2,'legacy metadata')", [
  id,
  JSON.stringify({ ...old, name: "After" }),
]);
await legacy.query("insert into events(summary,previous) values($1,$2)", [
  JSON.stringify({ id, action: 49 }),
  JSON.stringify(old),
]);
await legacy.close();
let lib = await library(home);
const first = await lib.run("sync");
const f = first.items[0].files[0];
assert.equal(f.url, undefined);
assert.equal(readFileSync(lib.store.path(f.hash), "utf8"), "abc");
let legacyHit;
for (let attempt = 0; attempt < 60 && !legacyHit; attempt++) {
  [legacyHit] = await lib.run("search", { query: "abc" });
  if (!legacyHit) await sleep(100);
}
assert.equal(legacyHit?.id, id);
const restored = await lib.run("undo", { rev: first.rev });
assert.equal(restored.items[0].name, "Before");
assert.deepEqual(restored.items[0].files, [f]);
await assert.rejects(lib.store.put([Buffer.from("abc")], 4));
assert.deepEqual(readdirSync(join(home, "staging")), []);
await lib.close();
lib = await library(home);
assert.deepEqual((await lib.run("sync")).items[0].files, [f]);
assert.equal((await lib.run("search", { query: "abc" }))[0]?.id, id);
assert.equal((await lib.run("sync")).indexRev, 0);
const base = await lib.run("sync");
const draft = { ...base.items[0], name: "Preserved edit" };
await lib.run("add", { name: "Concurrent capture" });
await lib.run("put", { item: draft, rev: base.rev });
await assert.rejects(
  lib.run("put", { item: { ...draft, name: "Lost edit" }, rev: base.rev }),
  /Conflict/,
);
await assert.rejects(
  lib.run("remove", { item: draft, rev: base.rev }),
  /Conflict/,
);
assert.equal((await lib.run("read", { id: draft.id })).name, draft.name);
await lib.close();
lib = await library(home);
const overdue = "2020-01-01T01:00:00+01:00";
const r = await lib.run("add", {
  name: "Alarm",
  remind: overdue,
  kind: "task",
});
assert.equal(
  (await lib.run("read", { id: r.id })).remind,
  "2020-01-01T00:00:00.000Z",
);
const sent = [];
let clock = scheduler(lib, async (text) => sent.push(text));
const update = async (patch) => {
  const snap = await lib.run("sync");
  await lib.run("put", {
    item: { ...snap.items.find((x) => x.id === r.id), ...patch },
    rev: snap.rev,
  });
};
await update({ done: true });
await clock.tick();
assert.deepEqual(sent, []);
await update({ done: false });
await Promise.all([clock.tick(), clock.tick()]);
await clock.tick();
assert.deepEqual(sent, ["Alarm"]);
await clock.stop();
const parentFolder = crypto.randomUUID(),
  childFolder = crypto.randomUUID();
let rev = (await lib.run("sync", {})).rev;
rev = (await lib.run("folder", { row: [parentFolder, "Projects", null], rev }))
  .rev;
rev = (
  await lib.run("folder", { row: [childFolder, "Ideas", parentFolder], rev })
).rev;
await assert.rejects(
  lib.run("updateFolder", {
    row: [parentFolder, "Projects", childFolder],
    before: ["Projects"],
    rev,
  }),
  /Circular nesting/,
);
await assert.rejects(
  lib.run("updateFolder", {
    row: [childFolder, "Ideas", null],
    before: ["Other", parentFolder],
    rev,
  }),
  /Folder changed/,
);
const changed = await lib.run("updateFolder", {
  row: [childFolder, "Drafts", null],
  before: ["Ideas", parentFolder],
  rev,
});
assert.deepEqual(
  changed.folders.find((f) => f[0] === childFolder),
  [childFolder, "Drafts"],
);
assert.equal(changed.events[0].action, 49);
await lib.close();
lib = await library(home);
clock = scheduler(lib, async (text) => sent.push(text));
await clock.tick();
assert.deepEqual(sent, ["Alarm"]);
await update({ remind: "2021-01-01T01:00:00.000Z" });
await lib.run("add", { name: "Note", remind: overdue });
await clock.tick();
assert.equal(sent.length, 2);
assert.match(sent[1], /Note/);
assert.match(sent[1], /Alarm/);
assert.equal(await lib.hasReminders(), false);
await lib.run("preference", { key: "notifications", value: false });
await lib.run("add", { name: "Hidden", remind: overdue });
await clock.tick();
assert.equal(sent.length, 2);
await lib.run("preference", { key: "privateAlerts", value: true });
await lib.run("preference", { key: "notifications", value: true });
await clock.tick();
assert.equal(sent.length, 3);
assert.doesNotMatch(sent[2], /Hidden/);
await clock.stop();
await lib.run("add", { name: "100%_!" });
assert.equal((await lib.run("search", { query: "%_!" }))[0].name, "100%_!");
const baseRev = (await lib.run("sync")).rev;
const item = await lib.run("add", { name: "Delta" });
const patch = await lib.run("sync", { rev: baseRev, delta: true });
assert.deepEqual(patch.changedIds, [item.id]);
assert.equal(patch.items.length, 1);
const removed = await lib.run("remove", { item, rev: patch.rev, delta: true });
assert.deepEqual(removed.changedIds, [item.id]);
assert.equal(removed.items.length, 0);
assert.equal((await lib.run("sync", { rev: baseRev })).changedIds, undefined);
// A gap beyond the event window must force a full snapshot.
for (let i = 0; i < 151; i++)
  await lib.run("add", { name: "Offline item " + i });
const catchup = await lib.run("sync", { rev: removed.rev, delta: true });
assert.equal(catchup.changedIds, undefined);
assert.ok(catchup.items.length >= 151);
assert.equal(
  catchup.items.some((c) => c.id === item.id),
  false,
);
await lib.close();
rmSync(home, { recursive: true, maxRetries: 3 });
console.log(
  "Legacy migration, rollback, concurrent edits, incomplete upload and reopen passed",
);
