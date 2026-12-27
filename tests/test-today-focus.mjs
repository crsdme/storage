import { chromium } from "playwright-core";
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { randomUUID } from "node:crypto";
import assert from "node:assert/strict";
import { withTempHome } from "./helpers/temp-home.mjs";

const { dir: home, env: baseEnv, cleanup } = withTempHome("storage-today-");
const env = { ...baseEnv, STORAGE_IDLE_MS: "20000" };

const cli = (...args) =>
  JSON.parse(
    execFileSync(process.execPath, ["core/storage.mjs", ...args], {
      env,
      encoding: "utf8",
    }),
  );

cli("add", "Seed", "--body", "Seed");
const session = JSON.parse(readFileSync(join(home, "session.json"), "utf8"));

let currentRev = 0;
async function uiApi(op, arg = {}) {
  const payload =
    op === "put" && arg.rev === undefined ? { ...arg, rev: currentRev } : arg;
  const res = await fetch(session.origin + "/api", {
    method: "POST",
    headers: {
      Authorization: "Bearer " + session.key,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({ op, arg: payload }),
  });
  const text = await res.text();
  if (!res.ok) throw new Error(`${op} failed (${res.status}): ${text}`);
  const data = JSON.parse(text);
  if (typeof data?.rev === "number") currentRev = data.rev;
  return data;
}

const pad = (n) => String(n).padStart(2, "0");
const now = new Date();
const today = `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
const yestDate = new Date(now.getTime() - 86400000);
const yesterday = `${yestDate.getFullYear()}-${pad(yestDate.getMonth() + 1)}-${pad(yestDate.getDate())}`;

await uiApi("sync", {});

// 1 overdue, 1 due today, 1 pinned without due date, 1 completed today.
await uiApi("put", {
  item: {
    id: randomUUID(),
    name: "Overdue invoice",
    body: "",
    folder: "inbox",
    type: 31,
    done: false,
    star: false,
    pin: false,
    due: yesterday,
    remind: "",
    files: [],
  },
});
await uiApi("put", {
  item: {
    id: randomUUID(),
    name: "Ship daily focus",
    body: "",
    folder: "inbox",
    type: 31,
    done: false,
    star: false,
    pin: false,
    due: today,
    remind: "",
    files: [],
  },
});
await uiApi("put", {
  item: {
    id: randomUUID(),
    name: "Pinned quarterly goal",
    body: "",
    folder: "inbox",
    type: 32,
    done: false,
    star: false,
    pin: true,
    due: "",
    remind: "",
    files: [],
  },
});
await uiApi("put", {
  item: {
    id: randomUUID(),
    name: "Morning standup",
    body: "",
    folder: "inbox",
    type: 31,
    done: true,
    star: false,
    pin: false,
    due: today,
    remind: "",
    files: [],
  },
});

const browser = await chromium.launch({ channel: "msedge", headless: true });
try {
  const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
  page.setDefaultTimeout(9000);
  const pageErrors = [];
  page.on("pageerror", (e) => pageErrors.push(String(e)));

  await page.goto(session.origin + "/#" + encodeURIComponent(session.key), {
    waitUntil: "domcontentloaded",
  });
  await page.locator("aside nav button", { hasText: /^Today|^Сегодня/ }).click();

  const focus = page.locator("section.todayFocus");
  await focus.waitFor();

  // Verify initial counts and progress (1 done / 3 total = 33%).
  assert.match(await focus.locator('[data-today-stat="overdue"]').textContent(), /1/);
  assert.match(await focus.locator('[data-today-stat="today"]').textContent(), /1/);
  assert.match(await focus.locator('[data-today-stat="pinned"]').textContent(), /1/);
  assert.match(await focus.locator('[data-today-stat="done"]').textContent(), /1/);
  assert.equal(await focus.getByRole("progressbar").getAttribute("aria-valuenow"), "33");

  // Pinned item without due date is visible and clickable.
  await focus.getByRole("button", { name: "Pinned quarterly goal" }).click();
  await page.locator("aside.detail h2", { hasText: "Pinned quarterly goal" }).waitFor();

  // Mark "Ship daily focus" as done -> progress jumps to 67%, done count = 2.
  const todayRow = page.locator(".row", { hasText: "Ship daily focus" });
  await todayRow.locator("input.taskCheck").click();
  await page.waitForFunction(
    () =>
      document
        .querySelector("section.todayFocus [role='progressbar']")
        ?.getAttribute("aria-valuenow") === "67",
  );
  assert.match(await focus.locator('[data-today-stat="done"]').textContent(), /2/);

  // Completed today section shows both completed tasks.
  await focus.locator(".todayDoneDetails summary").click();
  await focus.locator(".todayDoneDetails", { hasText: "Ship daily focus" }).waitFor();
  await focus.locator(".todayDoneDetails", { hasText: "Morning standup" }).waitFor();

  assert.deepEqual(pageErrors, []);
  console.log("Today Focus (overdue, due today, pinned, completed today, progress) passed");
} finally {
  await browser.close();
  try {
    cli("stop");
  } catch {}
  cleanup();
}
