import { chromium } from "playwright-core";
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { randomUUID } from "node:crypto";
import assert from "node:assert/strict";
import { withTempHome } from "./helpers/temp-home.mjs";

const { dir: home, env: baseEnv, cleanup } = withTempHome("storage-order-badges-");
const env = { ...baseEnv, STORAGE_IDLE_MS: "20000" };

const cli = (...args) =>
  JSON.parse(
    execFileSync(process.execPath, ["core/storage.mjs", ...args], {
      env,
      encoding: "utf8",
    }),
  );

cli("add", "Seed", "--body", "Seed card");
const session = JSON.parse(readFileSync(join(home, "session.json"), "utf8"));

let currentRev = 0;
async function rawApi(token, op, arg = {}) {
  const res = await fetch(session.origin + "/api", {
    method: "POST",
    headers: {
      Authorization: "Bearer " + token,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({ op, arg }),
  });
  return { status: res.status, text: await res.text() };
}

async function uiApi(op, arg = {}) {
  const payload =
    ["put", "folder"].includes(op) && arg.rev === undefined
      ? { ...arg, rev: currentRev }
      : arg;
  const { status, text } = await rawApi(session.key, op, payload);
  if (status !== 200) throw new Error(`${op} failed (${status}): ${text}`);
  const data = JSON.parse(text);
  if (typeof data?.rev === "number") currentRev = data.rev;
  return data;
}

async function htmlDrag(page, sourceSelector, targetSelector, ratioY) {
  await page.evaluate(
    ({ srcSel, dstSel, ratio }) => {
      const src = document.querySelector(srcSel);
      const dst = document.querySelector(dstSel);
      if (!src || !dst) throw new Error(`Missing drag node: ${srcSel} -> ${dstSel}`);
      const dt = new DataTransfer();
      const rect = dst.getBoundingClientRect();
      const clientX = rect.left + rect.width / 2;
      const clientY = rect.top + rect.height * ratio;
      src.dispatchEvent(
        new DragEvent("dragstart", { bubbles: true, cancelable: true, dataTransfer: dt }),
      );
      dst.dispatchEvent(
        new DragEvent("dragover", {
          bubbles: true,
          cancelable: true,
          dataTransfer: dt,
          clientX,
          clientY,
        }),
      );
      dst.dispatchEvent(
        new DragEvent("drop", {
          bubbles: true,
          cancelable: true,
          dataTransfer: dt,
          clientX,
          clientY,
        }),
      );
      src.dispatchEvent(
        new DragEvent("dragend", { bubbles: true, cancelable: true, dataTransfer: dt }),
      );
    },
    { srcSel: sourceSelector, dstSel: targetSelector, ratio: ratioY },
  );
}

let browser;
try {
  // 1. Agent key must be denied for folderOrder and cardOrder.
  for (const [op, arg] of [
    ["folderOrder", { order: [] }],
    ["cardOrder", { view: "inbox", order: [] }],
  ]) {
    const res = await rawApi(session.agentKey, op, arg);
    assert.equal(res.status, 400);
    assert.match(res.text, /Access denied/i);
  }

  await uiApi("sync", {});

  // 2. Create 3 folders: Alpha, Beta, Gamma.
  const alphaId = randomUUID();
  const betaId = randomUUID();
  const gammaId = randomUUID();
  await uiApi("folder", { row: [alphaId, "Alpha", null] });
  await uiApi("folder", { row: [betaId, "Beta", null] });
  await uiApi("folder", { row: [gammaId, "Gamma", null] });

  // 3. Populate tasks & notes.
  async function createCard(folder, type, name, done = false) {
    const id = randomUUID();
    await uiApi("put", {
      item: { id, type, name, body: "", folder, due: "", done, files: [] },
    });
    return id;
  }
  const t1 = await createCard(alphaId, 31, "Alpha Task One", false);
  const t2 = await createCard(alphaId, 31, "Alpha Task Two", false);
  const n1 = await createCard(alphaId, 32, "Alpha Note One", false);
  await createCard(alphaId, 31, "Alpha Done Task", true);
  await createCard(betaId, 31, "Beta Task One", false);
  await createCard(gammaId, 32, "Gamma Note Only", false);

  browser = await chromium.launch({ channel: "msedge", headless: true });
  const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
  const url = session.origin + "/#" + encodeURIComponent(session.key);
  await page.goto(url, { waitUntil: "domcontentloaded" });

  // 4. Verify folder open-task badges.
  const alphaRow = page.locator(`[data-folder-id="${alphaId}"]`);
  const betaRow = page.locator(`[data-folder-id="${betaId}"]`);
  const gammaRow = page.locator(`[data-folder-id="${gammaId}"]`);
  await alphaRow.waitFor();
  assert.equal(
    await alphaRow.locator('[data-testid="folder-task-badge"]').textContent(),
    "2",
  );
  assert.equal(
    await betaRow.locator('[data-testid="folder-task-badge"]').textContent(),
    "1",
  );
  assert.equal(
    await gammaRow.locator('[data-testid="folder-task-badge"]').count(),
    0,
  );

  // 5. Drag Gamma before Alpha and verify persistence after reload.
  const folderOrder = () =>
    page.locator("nav .folder[data-folder-id]").evaluateAll((els) =>
      els.map((el) => el.getAttribute("data-folder-id")),
    );
  assert.deepEqual(await folderOrder(), [alphaId, betaId, gammaId]);

  await htmlDrag(
    page,
    `[data-folder-id="${gammaId}"]`,
    `[data-folder-id="${alphaId}"]`,
    0.15,
  );
  await page.waitForTimeout(250);
  assert.deepEqual(await folderOrder(), [gammaId, alphaId, betaId]);

  await page.reload({ waitUntil: "domcontentloaded" });
  await alphaRow.waitFor();
  assert.deepEqual(await folderOrder(), [gammaId, alphaId, betaId]);

  // 6. Open Alpha and drag card to reorder, verify persistence after reload.
  await alphaRow.locator("button").first().click();
  await page.locator(`[data-card-id="${t1}"]`).waitFor();

  const cardOrder = () =>
    page.locator(".row[data-card-id]").evaluateAll((els) =>
      els.map((el) => el.getAttribute("data-card-id")),
    );
  const initialCards = await cardOrder();
  assert.equal(initialCards.length, 4);
  // First 3 are active (n1, t2, t1 in reverse time order); drag the 3rd before the 1st.
  const firstId = initialCards[0];
  const thirdId = initialCards[2];
  assert.ok([t1, t2, n1].includes(firstId));
  assert.ok([t1, t2, n1].includes(thirdId));

  await htmlDrag(
    page,
    `[data-card-id="${thirdId}"]`,
    `[data-card-id="${firstId}"]`,
    0.2,
  );
  await page.waitForTimeout(250);
  const afterDrag = await cardOrder();
  assert.equal(afterDrag[0], thirdId);
  assert.equal(afterDrag[1], firstId);

  await page.reload({ waitUntil: "domcontentloaded" });
  await page.locator(`[data-folder-id="${alphaId}"] button`).first().click();
  await page.locator(`[data-card-id="${t1}"]`).waitFor();
  const afterReload = await cardOrder();
  assert.equal(afterReload[0], thirdId);
  assert.equal(afterReload[1], firstId);

  // 7. Turn off folder task badges in Settings -> Appearance and verify persistence.
  await page.getByRole("button", { name: "Settings", exact: true }).click();
  await page.getByRole("button", { name: /^Appearance$/i }).click();
  const badgeSwitch = page.getByRole("switch", {
    name: /Open tasks badge on folders/i,
  });
  await badgeSwitch.waitFor();
  assert.equal(await badgeSwitch.isChecked(), true);
  await badgeSwitch.click();
  await page.waitForTimeout(200);
  await page.getByRole("button", { name: /Back to library/i }).click();
  assert.equal(
    await page.locator('[data-testid="folder-task-badge"]').count(),
    0,
  );

  await page.reload({ waitUntil: "domcontentloaded" });
  await page.locator(`[data-folder-id="${alphaId}"]`).waitFor();
  assert.equal(
    await page.locator('[data-testid="folder-task-badge"]').count(),
    0,
  );
} finally {
  if (browser) await browser.close();
  try {
    await fetch(session.origin + "/api", {
      method: "POST",
      headers: { Authorization: "Bearer " + session.key },
      body: JSON.stringify({ op: "stop" }),
    });
  } catch {}
  cleanup();
}
