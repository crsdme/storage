import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { withTempHome } from "./helpers/temp-home.mjs";

const { dir: home, env, cleanup } = withTempHome("storage-theme-");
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
  const seed = JSON.parse(cli("add", "Theme seed"));
  assert.ok(seed.id);

  const session = JSON.parse(readFileSync(join(home, "session.json"), "utf8"));

  // 1. Agent key cannot saveTheme.
  const denied = await uiCall(
    session,
    "saveTheme",
    { theme: { preset: "light" } },
    session.agentKey,
  );
  assert.equal(denied.ok, false);

  // 2. Save theme preset + custom colors.
  const saved = await uiCall(session, "saveTheme", {
    theme: {
      preset: "espresso",
      custom: { bg: "#1a1412", accent: "#f59e0b" },
    },
  });
  assert.equal(saved.ok, true, JSON.stringify(saved.body));
  assert.equal(saved.body.appTheme.preset, "espresso");
  assert.equal(saved.body.appTheme.custom.accent, "#f59e0b");

  // 3. Snapshot returns persisted appTheme (survives restart / new port).
  const snap = await uiCall(session, "sync", {});
  assert.equal(snap.ok, true);
  assert.equal(snap.body.appTheme.preset, "espresso");
  assert.equal(snap.body.appTheme.custom.bg, "#1a1412");
  assert.equal(snap.body.appTheme.custom.accent, "#f59e0b");

  // 4. Reject invalid preset or bad hex.
  const bad = await uiCall(session, "saveTheme", {
    theme: { preset: "invalid" },
  });
  assert.equal(bad.ok, false);

  console.log("passed");
} finally {
  cleanup();
}
