import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { randomUUID } from "node:crypto";
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { chromium } from "playwright-core";
import { withTempHome } from "./helpers/temp-home.mjs";

const png1x1 = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+ip1sAAAAASUVORK5CYII=",
  "base64",
);

async function measure(page, fn) {
  const start = await page.evaluate(() => performance.now());
  await fn();
  await page.evaluate(
    () =>
      new Promise((resolve) =>
        requestAnimationFrame(() => requestAnimationFrame(resolve)),
      ),
  );
  const end = await page.evaluate(() => performance.now());
  return Math.round(end - start);
}

const { dir: home, env: baseEnv, cleanup } = withTempHome("storage-perf-lists-");
const env = { ...baseEnv, STORAGE_IDLE_MS: "30000" };

const cli = (...args) =>
  JSON.parse(
    execFileSync(process.execPath, ["core/storage.mjs", ...args], {
      env,
      encoding: "utf8",
    }),
  );

const imgPath = join(home, "sample.png");
writeFileSync(imgPath, png1x1);
const seeded = cli("import", imgPath);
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
  if (!res.ok) throw new Error(`API ${op} failed (${res.status}): ${text}`);
  const data = JSON.parse(text);
  if (typeof data?.rev === "number") currentRev = data.rev;
  return data;
}

const snap = await uiApi("sync", {});
const sampleFile = snap.items[0]?.files?.[0];
assert.ok(sampleFile?.hash, `Expected seeded attachment: ${JSON.stringify(seeded)}`);

const now = Date.now();
for (let i = 0; i < 400; i++) {
  const hasImg = i < 250;
  await uiApi("put", {
    item: {
      id: randomUUID(),
      name: hasImg ? `photo-${String(i).padStart(4, "0")}.png` : `Note item #${i}`,
      type: hasImg ? 33 : 32,
      body: `Body text for card ${i}`,
      folder: "inbox",
      time: now - i * 1000,
      pin: i === 0,
      star: i === 1,
      done: false,
      author: "You",
      due: "",
      remind: "",
      tags: i % 5 === 0 ? ["perf"] : [],
      files: hasImg
        ? [
            {
              name: `photo-${String(i).padStart(4, "0")}.png`,
              hash: sampleFile.hash,
              size: sampleFile.size,
            },
          ]
        : [],
    },
  });
}

const browser = await chromium.launch({ channel: "msedge", headless: true });
try {
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
  await page.goto(`${session.origin}/#${session.key}`, {
    waitUntil: "domcontentloaded",
  });
  await page.locator("nav").getByRole("button", { name: /^Inbox/i }).waitFor({ timeout: 20000 });
  await page.locator(".row").first().waitFor({ timeout: 20000 });

  const inboxDomCount = await page.locator(".row").count();

  const clickCardMs = await measure(page, async () => {
    await page.locator(".row .entry").nth(3).click();
    await page.locator(".detail").waitFor({ state: "visible" });
  });

  // Close details before switching to Files
  await page.keyboard.press("Escape");

  const switchFilesMs = await measure(page, async () => {
    await page.locator("nav").getByRole("button", { name: /^Files/i }).click();
    await page.locator(".grid .row").first().waitFor({ state: "visible" });
  });
  const allFilesDomCount = await page.locator(".grid .row").count();

  // Check that opening a file card in All files does NOT shrink card widths
  const widthBefore = await page
    .locator(".grid .row")
    .first()
    .evaluate((el) => el.getBoundingClientRect().width);
  await page.locator(".grid .row .entry").first().click();
  await page.locator(".detail").waitFor({ state: "visible" });
  const widthAfter = await page
    .locator(".grid .row")
    .first()
    .evaluate((el) => el.getBoundingClientRect().width);

  const switchInboxMs = await measure(page, async () => {
    await page.locator("nav").getByRole("button", { name: /^Inbox/i }).click();
    await page.locator(".row").first().waitFor({ state: "visible" });
  });

  console.log(
    JSON.stringify({
      inboxDomCount,
      allFilesDomCount,
      clickCardMs,
      switchFilesMs,
      switchInboxMs,
      gridCardWidthBefore: Math.round(widthBefore),
      gridCardWidthAfter: Math.round(widthAfter),
    }),
  );

  assert.ok(
    inboxDomCount <= 120,
    `Expected progressive Inbox DOM <= 120, got ${inboxDomCount}`,
  );
  assert.ok(
    allFilesDomCount <= 120,
    `Expected progressive All files DOM <= 120, got ${allFilesDomCount}`,
  );
  assert.ok(
    Math.abs(widthBefore - widthAfter) <= 2,
    `Expected grid card width stable on detail open: before=${widthBefore}, after=${widthAfter}`,
  );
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
