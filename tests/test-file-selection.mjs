import { chromium } from "playwright-core";
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { randomUUID } from "node:crypto";
import assert from "node:assert/strict";
import { withTempHome } from "./helpers/temp-home.mjs";

const { dir: home, env: baseEnv, cleanup } = withTempHome(
  "storage-file-selection-",
);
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

const sync0 = await uiApi("sync", { rev: 0 });
const subFolderId = randomUUID();
await uiApi("fileLayout", {
  version: sync0.fileLayout?.version ?? 0,
  folders: [{ id: subFolderId, name: "Subfolder" }],
});

const fAlpha = await uploadAttachment("alpha.txt", "a".repeat(500));
const fBeta = await uploadAttachment("beta.txt", "b".repeat(5000));
const fSame1 = await uploadAttachment("same.txt", "s".repeat(1200));
const fSame2 = await uploadAttachment("same.txt", "s".repeat(1200));
const fGamma = await uploadAttachment("gamma.txt", "g".repeat(200));
const fNested = await uploadAttachment("nested.txt", "n".repeat(300));

const cardOneId = randomUUID();
const cardTwoId = randomUUID();

// Card 1 has two attachments (alpha.txt + beta.txt) and one duplicate-named attachment (same.txt)
await uiApi("put", {
  item: {
    id: cardOneId,
    name: "Card One",
    body: "",
    folder: "inbox",
    type: 31,
    done: false,
    star: false,
    pin: false,
    due: "",
    remind: "",
    files: [fAlpha, fBeta, fSame1, { ...fNested, container: subFolderId }],
  },
});

// Card 2 has another copy of same.txt and gamma.txt
await uiApi("put", {
  item: {
    id: cardTwoId,
    name: "Card Two",
    body: "",
    folder: "inbox",
    type: 31,
    done: false,
    star: false,
    pin: false,
    due: "",
    remind: "",
    files: [fSame2, fGamma],
  },
});

async function openByFolder(page) {
  await page
    .locator("aside")
    .getByRole("button", { name: /^Files\b/ })
    .click();
  await page.getByRole("button", { name: "By folder" }).click();
  await page.locator(".fileFolders").waitFor();
}

async function getVisibleKeys(page, mode) {
  const sel = mode === "grid" ? ".fileTiles > div[data-file-key]" : ".fileListRow";
  return page.locator(sel).evaluateAll((els) =>
    els.map((el) => el.getAttribute("data-file-key")),
  );
}

async function getSelectedKeys(page, mode) {
  const sel =
    mode === "grid" ? ".fileTiles > div.selected" : ".fileListRow.selected";
  return page.locator(sel).evaluateAll((els) =>
    els.map((el) => el.getAttribute("data-file-key")),
  );
}

const browser = await chromium.launch({ channel: "msedge", headless: true });
try {
  const page = await browser.newPage({ viewport: { width: 1366, height: 860 } });
  page.setDefaultTimeout(5000);
  const pageErrors = [];
  page.on("pageerror", (e) => pageErrors.push(String(e)));

  await page.goto(
    session.origin + "/#" + encodeURIComponent(session.key),
    { waitUntil: "domcontentloaded" },
  );
  await openByFolder(page);

  // 1. Select 1 of 2 attachments of Card One via Ctrl+Click in grid view (no checkboxes or bar)
  const alphaKey = `${cardOneId}:0`;
  const betaKey = `${cardOneId}:1`;
  const sameOneKey = `${cardOneId}:2`;
  const sameTwoKey = `${cardTwoId}:0`;

  assert.equal(await page.locator('.fileTiles input[type="checkbox"]').count(), 0);
  assert.equal(await page.locator(".fileSelectionBar").count(), 0);

  await page
    .locator(`.fileTiles > div[data-file-key="${alphaKey}"] > button`)
    .first()
    .click({ modifiers: ["Control"] });
  assert.deepEqual(await getSelectedKeys(page, "grid"), [alphaKey]);

  // 2. Two copies with the same filename ("same.txt") can be selected independently
  await page
    .locator(`.fileTiles > div[data-file-key="${sameOneKey}"] > button`)
    .first()
    .click({ modifiers: ["Control"] });
  assert.deepEqual(await getSelectedKeys(page, "grid"), [alphaKey, sameOneKey]);
  assert.equal(await getSelectedKeys(page, "grid").then((k) => k.includes(sameTwoKey)), false);

  // 3. Switching Grid -> List preserves selection
  await page.getByRole("button", { name: "List", exact: true }).click();
  await page.locator(".fileList").waitFor();
  assert.equal(await page.locator('.fileList input[type="checkbox"]').count(), 0);
  assert.deepEqual(await getSelectedKeys(page, "list"), [alphaKey, sameOneKey]);

  // 4. Switching List -> Grid preserves selection
  await page.getByRole("button", { name: "Grid", exact: true }).click();
  await page.locator(".fileTiles").waitFor();
  assert.deepEqual(await getSelectedKeys(page, "grid"), [alphaKey, sameOneKey]);

  // 5. Clear selection via context menu resets selection
  await page
    .locator(`.fileTiles > div[data-file-key="${alphaKey}"]`)
    .click({ button: "right" });
  await page.getByRole("menuitem", { name: "Clear selection" }).click();
  assert.deepEqual(await getSelectedKeys(page, "grid"), []);

  // 6. Ctrl+Click toggles individual items without opening card details
  await page
    .locator(`.fileTiles > div[data-file-key="${betaKey}"] > button`)
    .first()
    .click({ modifiers: ["Control"] });
  assert.deepEqual(await getSelectedKeys(page, "grid"), [betaKey]);

  // 7. Shift+Click selects range in visible order (name asc)
  const nameOrder = await getVisibleKeys(page, "grid");
  assert.equal(nameOrder.length, 5);
  await page.keyboard.press("Escape");
  await page
    .locator(`.fileTiles > div[data-file-key="${nameOrder[1]}"] > button`)
    .first()
    .click({ modifiers: ["Control"] });
  await page
    .locator(`.fileTiles > div[data-file-key="${nameOrder[3]}"] > button`)
    .first()
    .click({ modifiers: ["Shift"] });
  assert.deepEqual(await getSelectedKeys(page, "grid"), nameOrder.slice(1, 4));

  // 8. Change sort to Size asc and verify Shift range follows new visible order
  await page.getByRole("button", { name: /^Size/ }).click();
  const sizeOrder = await getVisibleKeys(page, "grid");
  assert.notDeepEqual(sizeOrder, nameOrder);
  await page.keyboard.press("Escape");
  await page
    .locator(`.fileTiles > div[data-file-key="${sizeOrder[0]}"] > button`)
    .first()
    .click({ modifiers: ["Control"] });
  await page
    .locator(`.fileTiles > div[data-file-key="${sizeOrder[2]}"] > button`)
    .first()
    .click({ modifiers: ["Shift"] });
  assert.deepEqual(await getSelectedKeys(page, "grid"), sizeOrder.slice(0, 3));

  // 9. Ctrl+A selects all visible files in current folder; Esc clears selection
  await page.keyboard.press("Control+a");
  assert.deepEqual(await getSelectedKeys(page, "grid"), sizeOrder);

  await page.keyboard.press("Escape");
  assert.deepEqual(await getSelectedKeys(page, "grid"), []);

  // 10. Ctrl+A in folder name input does not select files
  await page.getByRole("button", { name: "Folder actions" }).click();
  await page.getByRole("menuitem", { name: "New folder" }).click();
  const folderInput = page.getByRole("textbox", { name: "File folder name" });
  await folderInput.fill("Temp");
  await page.keyboard.press("Control+a");
  assert.deepEqual(await getSelectedKeys(page, "grid"), []);
  await page.keyboard.press("Escape");

  // 11. Navigating to another folder clears selection
  await page.keyboard.press("Control+a");
  assert.equal((await getSelectedKeys(page, "grid")).length, 5);
  await page.locator(".fileTileFolder", { hasText: "Subfolder" }).click();
  assert.deepEqual(await getSelectedKeys(page, "grid"), []);

  // Check narrow width (940px) has no horizontal overflow with list view
  await page.locator(".filePath button", { hasText: "My files" }).click();
  await page.getByRole("button", { name: "List", exact: true }).click();
  await page.keyboard.press("Control+a");
  await page.setViewportSize({ width: 940, height: 800 });
  const overflow = await page.evaluate(() => {
    const content = document.querySelector("article .content");
    return content ? content.scrollWidth - content.clientWidth : -1;
  });
  assert.ok(overflow <= 1, `Expected no overflow at 940px, got ${overflow}px`);

  assert.deepEqual(pageErrors, []);
} finally {
  await browser.close();
  try {
    await uiApi("shutdown");
  } catch {}
  cleanup();
}
