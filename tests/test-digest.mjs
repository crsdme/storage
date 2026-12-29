import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { withTempHome } from "./helpers/temp-home.mjs";

const { dir: home, env, cleanup } = withTempHome("storage-digest-");
const cliPath = join(process.cwd(), "dist", "storage.mjs");

function cli(...args) {
  return execFileSync(process.execPath, [cliPath, ...args], {
    env,
    encoding: "utf8",
  }).trim();
}

function localDay(offsetDays = 0) {
  const d = new Date();
  d.setDate(d.getDate() + offsetDays);
  const pad = (n) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

async function uiCall(session, op, arg) {
  const res = await fetch(session.origin + "/api", {
    method: "POST",
    headers: { Authorization: "Bearer " + session.key },
    body: JSON.stringify({ op, arg, actor: "You" }),
  });
  assert.equal(res.ok, true, `UI op ${op} failed: ${await res.clone().text()}`);
  return res.json();
}

try {
  // Start backend & seed via CLI + UI API.
  const first = JSON.parse(cli("add", "Inbox unsorted note"));
  assert.ok(first.id);

  const session = JSON.parse(readFileSync(join(home, "session.json"), "utf8"));
  let { rev } = await uiCall(session, "sync", {});
  const now = Date.now();

  // Create a private folder that we will hide from agent access.
  const secretFolderId = "11111111-1111-4111-8111-111111111111";
  ({ rev } = await uiCall(session, "folder", {
    row: [secretFolderId, "Secret", null],
    rev,
  }));
  await uiCall(session, "agentAccess", {
    folder: secretFolderId,
    access: "none",
  });

  // Add overdue, due today, stale, completed, duplicate, and secret tasks.
  const cards = [
    {
      id: "22222222-2222-4222-8222-222222222221",
      name: "Overdue invoice",
      type: 31,
      folder: "inbox",
      body: "",
      due: localDay(-3),
      done: false,
      files: [],
      author: "You",
      time: now,
    },
    {
      id: "22222222-2222-4222-8222-222222222222",
      name: "Ship release",
      type: 31,
      folder: "inbox",
      body: "",
      due: localDay(0),
      done: false,
      files: [],
      author: "You",
      time: now,
    },
    {
      id: "22222222-2222-4222-8222-222222222223",
      name: "Done task",
      type: 31,
      folder: "inbox",
      body: "",
      due: "",
      done: true,
      doneAt: now - 3600_000,
      files: [],
      author: "You",
      time: now - 3600_000,
    },
    {
      id: "22222222-2222-4222-8222-222222222224",
      name: "Inbox unsorted note",
      type: 32,
      folder: "inbox",
      body: "",
      due: "",
      files: [],
      author: "You",
      time: now,
    },
    {
      id: "22222222-2222-4222-8222-222222222225",
      name: "Hidden secret overdue",
      type: 31,
      folder: secretFolderId,
      body: "",
      due: localDay(-5),
      done: false,
      files: [],
      author: "You",
      time: now,
    },
  ];
  for (const item of cards) {
    ({ rev } = await uiCall(session, "put", { item, rev }));
  }

  // CLI uses agent key — must respect agentAccess and hide Secret folder!
  const report = JSON.parse(cli("digest", "--json", "--days", "7"));
  assert.equal(report.overdueTotal, 1);
  assert.equal(report.overdue[0].name, "Overdue invoice");
  assert.equal(report.upcomingTotal, 1);
  assert.equal(report.upcoming[0].name, "Ship release");
  assert.equal(report.completedTotal, 1);
  assert.equal(report.completed[0].name, "Done task");
  assert.ok(report.duplicateGroups >= 1);
  assert.ok(!report.markdown.includes("Hidden secret overdue"));

  // Markdown output mode works cleanly.
  const md = cli("digest");
  assert.ok(md.includes("# Storage Digest"));
  assert.ok(md.includes("Overdue invoice"));
  assert.ok(!md.includes("Hidden secret overdue"));

  // Filter by list name and view.
  const workFolderId = "11111111-1111-4111-8111-111111111112";
  ({ rev } = await uiCall(session, "folder", {
    row: [workFolderId, "Work", null],
    rev,
  }));
  ({ rev } = await uiCall(session, "put", {
    item: {
      id: "22222222-2222-4222-8222-222222222226",
      name: "Work urgent",
      type: 31,
      folder: workFolderId,
      body: "",
      due: localDay(0),
      star: true,
      done: false,
      files: [],
      author: "You",
      time: now,
    },
    rev,
  }));
  const workOnly = JSON.parse(cli("digest", "--json", "--list", "Work"));
  assert.equal(workOnly.upcomingTotal, 1);
  assert.equal(workOnly.upcoming[0].name, "Work urgent");
  assert.equal(workOnly.overdueTotal, 0);
  assert.ok(workOnly.markdown.includes("List: Work"));

  const starsOnly = JSON.parse(cli("digest", "--json", "--view", "stars"));
  assert.equal(starsOnly.upcomingTotal, 1);
  assert.equal(starsOnly.upcoming[0].name, "Work urgent");
  assert.ok(starsOnly.markdown.includes("View: stars"));

  console.log("test-digest passed");
} finally {
  try {
    cli("stop");
  } catch {}
  cleanup();
}
