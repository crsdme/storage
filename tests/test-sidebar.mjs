import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { withTempHome } from "./helpers/temp-home.mjs";

const { dir: home, env, cleanup } = withTempHome("storage-sidebar-");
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
  const seed = JSON.parse(cli("add", "Sidebar seed"));
  assert.ok(seed.id);

  const session = JSON.parse(readFileSync(join(home, "session.json"), "utf8"));

  // 1. Fresh library returns empty sidebarConfig in sync.
  const initial = await uiCall(session, "sync", {});
  assert.equal(initial.ok, true);
  assert.deepEqual(initial.body.sidebarConfig, {
    sections: [],
    links: [],
    pinnedCards: [],
  });

  // 2. Save mixed topItems, custom sections, emoji icons, links (URL + local path), and pinned cards.
  const config = {
    topItems: [
      { kind: "view", id: "inbox" },
      { kind: "separator", id: "sep_1", label: "Work" },
      { kind: "link", id: "lnk_gh" },
      { kind: "view", id: "today" },
    ],
    hiddenBlocks: ["smart"],
    sections: [
      {
        id: "sec_work",
        name: "Work",
        icon: "emoji:🚀",
        color: "#60a5fa",
        collapsed: false,
        items: [
          { kind: "view", id: "focus" },
          { kind: "link", id: "lnk_dir" },
          { kind: "card", id: String(seed.id) },
        ],
      },
    ],
    links: [
      {
        id: "lnk_gh",
        label: "GitHub",
        target: "https://github.com",
        kind: "url",
        icon: "globe",
      },
      {
        id: "lnk_dir",
        label: "Projects",
        target: "C:\\Projects",
        kind: "path",
        icon: "emoji:📁",
        color: "#34d399",
      },
    ],
    pinnedCards: [String(seed.id), String(seed.id)],
    listMeta: {
      today: { icon: "sun", color: "#fbbf24" },
      empty: { icon: "", color: "" },
    },
  };

  const saved = await uiCall(session, "saveSidebarConfig", { config });
  assert.equal(saved.ok, true);
  assert.equal(saved.body.sidebarConfig.sections.length, 1);
  assert.equal(saved.body.sidebarConfig.sections[0].icon, "emoji:🚀");
  assert.equal(saved.body.sidebarConfig.links.length, 2);
  assert.deepEqual(saved.body.sidebarConfig.pinnedCards, [String(seed.id)]);
  assert.deepEqual(saved.body.sidebarConfig.listMeta, {
    today: { icon: "sun", color: "#fbbf24" },
  });

  // 3. Persists in sync.
  const synced = await uiCall(session, "sync", {});
  assert.equal(synced.ok, true);
  assert.equal(synced.body.sidebarConfig.sections[0].name, "Work");
  assert.equal(synced.body.sidebarConfig.links[1].kind, "path");
  assert.deepEqual(synced.body.sidebarConfig.listMeta, {
    today: { icon: "sun", color: "#fbbf24" },
  });

  // 4. Agent key cannot modify sidebarConfig.
  const denied = await uiCall(
    session,
    "saveSidebarConfig",
    { config },
    session.agentKey,
  );
  assert.equal(denied.ok, false);
} finally {
  try {
    cli("stop");
  } catch {}
  cleanup();
}
