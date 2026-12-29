import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { chromium } from "playwright-core";
import { withTempHome } from "./helpers/temp-home.mjs";

const { dir: home, env: baseEnv, cleanup } = withTempHome("storage-focus-");
const env = { ...baseEnv, STORAGE_IDLE_MS: "25000" };

const cli = (...args) =>
  JSON.parse(
    execFileSync(process.execPath, ["core/storage.mjs", ...args], {
      env,
      encoding: "utf8",
    }),
  );

cli("add", "Seed card", "--body", "Seed");
const session = JSON.parse(readFileSync(join(home, "session.json"), "utf8"));

async function callApi(key, op, arg = {}) {
  const res = await fetch(session.origin + "/api", {
    method: "POST",
    headers: {
      Authorization: "Bearer " + key,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({ op, arg }),
  });
  const text = await res.text();
  return { status: res.status, ok: res.ok, text };
}

// 1. Agent key must NOT be allowed to call focusConfig or focusSession.
const denied = await callApi(session.agentKey, "focusConfig", {
  dailyGoalMinutes: 60,
});
assert.equal(denied.ok, false, "Agent key must not access focusConfig");

// 2. UI key can update config and log sessions for yesterday and today.
const pad = (n) => String(n).padStart(2, "0");
const now = new Date();
const today = `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
const yest = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 1);
const yesterday = `${yest.getFullYear()}-${pad(yest.getMonth() + 1)}-${pad(yest.getDate())}`;

const cfgRes = await callApi(session.key, "focusConfig", {
  dailyGoalMinutes: 60,
  defaultMinutes: 25,
  skipBreaks: true,
});
assert.equal(cfgRes.ok, true, cfgRes.text);
const cfg = JSON.parse(cfgRes.text).focus;
assert.equal(cfg.dailyGoalMinutes, 60);
assert.equal(cfg.defaultMinutes, 25);
assert.equal(cfg.skipBreaks, true);

const logYest = await callApi(session.key, "focusSession", {
  date: yesterday,
  startedAt: yest.getTime(),
  minutes: 60,
  plannedMinutes: 60,
  completed: true,
});
assert.equal(logYest.ok, true, logYest.text);

const logToday = await callApi(session.key, "focusSession", {
  date: today,
  startedAt: now.getTime(),
  minutes: 60,
  plannedMinutes: 60,
  completed: true,
});
assert.equal(logToday.ok, true, logToday.text);

// 3. Verify Focus UI: Daily goal, Yesterday, Streak = 2, Heatmap, and background timer badge.
const browser = await chromium.launch({ channel: "msedge", headless: true });
try {
  const page = await browser.newPage({ viewport: { width: 1280, height: 820 } });
  await page.goto(`${session.origin}/#${session.key}`, {
    waitUntil: "domcontentloaded",
  });

  const focusTab = page.locator("nav").getByRole("button", { name: /^Focus/i });
  await focusTab.waitFor({ timeout: 20000 });
  await focusTab.click();

  await page.locator(".focusPage").waitFor({ state: "visible" });
  const progressText = await page.locator(".focusProgressCard").innerText();
  assert.match(progressText, /1h/i, `Expected 1h goal in: ${progressText}`);
  assert.match(progressText, /100%/, `Expected 100% progress in: ${progressText}`);
  assert.match(progressText, /60/, `Expected 60 min yesterday in: ${progressText}`);
  assert.match(progressText, /\b2\b/, `Expected streak 2 in: ${progressText}`);

  const heatCells = await page.locator(".focusHeatGrid button.focusCell").count();
  assert.ok(heatCells >= 100, `Expected >= 100 heatmap cells, got ${heatCells}`);

  // Start a focus session and switch to Inbox — sidebar badge must stay visible and tick.
  await page.locator(".focusStartBtn").click();
  await page.locator(".focusClock").waitFor({ state: "visible" });

  await page.locator("nav").getByRole("button", { name: /^Inbox/i }).click();
  const badge = page.locator("nav .focusNavBadge");
  await badge.waitFor({ state: "visible" });
  const badgeText = (await badge.innerText()).trim();
  assert.match(badgeText, /^\d{2}:\d{2}$/, `Expected MM:SS badge, got ${badgeText}`);

  // Return to Focus tab — timer must still be running.
  await focusTab.click();
  await page.locator(".focusClock").waitFor({ state: "visible" });
} finally {
  await browser.close();
  try {
    await fetch(session.origin + "/stop", {
      method: "POST",
      headers: { Authorization: "Bearer " + session.key },
    });
  } catch {}
  cleanup();
}
