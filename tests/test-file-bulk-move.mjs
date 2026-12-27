import { chromium } from "playwright-core";
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { randomUUID } from "node:crypto";
import assert from "node:assert/strict";
import { withTempHome } from "./helpers/temp-home.mjs";

const { dir: home, env: baseEnv, cleanup } = withTempHome(
  "storage-file-bulk-move-",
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
const workId = randomUUID();
const archiveId = randomUUID();
const inboxFilesId = randomUUID();

await uiApi("fileLayout", {
  version: sync0.fileLayout?.version ?? 0,
  folders: [
    { id: workId, name: "Work" },
    { id: archiveId, name: "Archive", parent: workId },
    { id: inboxFilesId, name: "DropTarget" },
  ],
});

// Create 12 files across 6 different cards (10 to move + 2 to stay in root)
const allFileNames = [];
for (let c = 1; c <= 6; c++) {
  const f1 = await uploadAttachment(
    `file-${String((c - 1) * 2 + 1).padStart(2, "0")}.txt`,
    `content-${c}-1`,
  );
  const f2 = await uploadAttachment(
    `file-${String((c - 1) * 2 + 2).padStart(2, "0")}.txt`,
    `content-${c}-2`,
  );
  allFileNames.push(f1.name, f2.name);
  await uiApi("put", {
    item: {
      id: randomUUID(),
      name: `Card ${c}`,
      body: "",
      folder: "inbox",
      type: 31,
      done: false,
      star: false,
      pin: false,
      due: "",
      remind: "",
      files: [f1, f2],
    },
  });
}

async function openByFolder(page) {
  await page
    .locator("aside")
    .getByRole("button", { name: /^Files\b/ })
    .click();
  await page.getByRole("button", { name: "By folder" }).click();
  await page.locator(".fileFolders").waitFor();
}

const browser = await chromium.launch({ channel: "msedge", headless: true });
try {
  const page = await browser.newPage({ viewport: { width: 1280, height: 520 } });
  page.setDefaultTimeout(5000);
  const pageErrors = [];
  page.on("pageerror", (e) => pageErrors.push(String(e)));

  await page.goto(
    session.origin + "/#" + encodeURIComponent(session.key),
    { waitUntil: "domcontentloaded" },
  );
  await openByFolder(page);

  // Switch to List view so 12 files require vertical scrolling at height 520px
  await page.getByRole("button", { name: "List", exact: true }).click();
  await page.locator(".fileList").waitFor();

  // Select 10 files (file-01 .. file-10) using Ctrl+Click + Shift range
  await page
    .locator(".fileListRow", { hasText: "file-01.txt" })
    .locator("button.fileListMain")
    .click({ modifiers: ["Control"] });
  const row10 = page.locator(".fileListRow", { hasText: "file-10.txt" });
  await row10.scrollIntoViewIfNeeded();
  await row10.locator("button.fileListMain").click({ modifiers: ["Shift"] });

  const scrollTop = await page.evaluate(
    () => document.querySelector(".scroll")?.scrollTop ?? 0,
  );
  assert.ok(scrollTop > 0, `Expected scrolled list, got scrollTop=${scrollTop}`);
  assert.equal(await page.locator(".fileListRow.selected").count(), 10);

  // 1. Open Move dialog via context menu, filter by path, press Esc -> cancels WITHOUT losing selection
  await row10.click({ button: "right" });
  await page.getByRole("menuitem", { name: "Move (10)" }).click();
  const dialog = page.locator("dialog.palette");
  await dialog.waitFor();
  const searchInput = dialog.locator("input");
  assert.equal(await searchInput.getAttribute("placeholder"), "Move files (10)");
  await searchInput.fill("Archive");
  await page.keyboard.press("Escape");
  await dialog.waitFor({ state: "detached" });

  // Selection of 10 files must still be intact!
  assert.equal(await page.locator(".fileListRow.selected").count(), 10);

  // 2. Move 10 files via context menu -> Move dialog search ("Work / Archive")
  await row10.click({ button: "right" });
  await page.getByRole("menuitem", { name: "Move (10)" }).click();
  await dialog.waitFor();
  await dialog.locator("input").fill("Work / Archive");
  await dialog.getByRole("option", { name: "Work / Archive" }).click();
  await dialog.waitFor({ state: "detached" });

  // Selection cleared and only 2 files remain in root
  await page.locator(".fileListRow", { hasText: "file-01.txt" }).waitFor({
    state: "detached",
  });
  assert.equal(await page.locator(".fileListRow.selected").count(), 0);
  const rootFilesAfter = await page
    .locator(".fileListRow strong")
    .allTextContents();
  assert.deepEqual(rootFilesAfter, ["file-11.txt", "file-12.txt"]);

  // 3. Reload page -> verify all 10 files persist inside Work / Archive
  await page.reload({ waitUntil: "domcontentloaded" });
  await openByFolder(page);
  await page.locator(".fileListFolderRow", { hasText: "Work" }).click();
  await page.locator(".fileListFolderRow", { hasText: "Archive" }).click();
  const archiveFiles = await page
    .locator(".fileListRow strong")
    .allTextContents();
  assert.deepEqual(archiveFiles, allFileNames.slice(0, 10));

  // 4. Drag 3 selected files onto breadcrumb segment ("My files" root)
  await page
    .locator(".fileListRow", { hasText: "file-01.txt" })
    .locator("button.fileListMain")
    .click({ modifiers: ["Control"] });
  await page
    .locator(".fileListRow", { hasText: "file-03.txt" })
    .locator("button.fileListMain")
    .click({ modifiers: ["Shift"] });
  assert.equal(await page.locator(".fileListRow.selected").count(), 3);

  const dragRow = page.locator(".fileListRow", { hasText: "file-02.txt" });
  const rootCrumb = page.locator(".filePath button", { hasText: "My files" });
  await rootCrumb.scrollIntoViewIfNeeded();
  await dragRow.dragTo(rootCrumb);
  await page.locator(".fileListRow", { hasText: "file-01.txt" }).waitFor({
    state: "detached",
  });
  assert.equal(await page.locator(".fileListRow.selected").count(), 0);
  assert.equal(await page.locator(".fileListRow").count(), 7);

  // 5. Switch to root + Grid view, select 2 files, drag onto subfolder tile ("DropTarget")
  await rootCrumb.click();
  await page.getByRole("button", { name: "Grid", exact: true }).click();
  await page.locator(".fileTiles").waitFor();

  await page
    .locator(".fileTiles > div[data-file-key]", { hasText: "file-01.txt" })
    .locator("button")
    .first()
    .click({ modifiers: ["Control"] });
  await page
    .locator(".fileTiles > div[data-file-key]", { hasText: "file-02.txt" })
    .locator("button")
    .first()
    .click({ modifiers: ["Control"] });
  assert.equal(await page.locator(".fileTiles > div.selected").count(), 2);

  const dragTile = page.locator(".fileTiles > div[data-file-key]", {
    hasText: "file-01.txt",
  });
  const dropFolder = page.locator(".fileTileFolder", {
    hasText: "DropTarget",
  });
  await dragTile.dragTo(dropFolder);
  await page
    .locator(".fileTiles > div[data-file-key]", { hasText: "file-01.txt" })
    .waitFor({ state: "detached" });
  assert.equal(await page.locator(".fileTiles > div.selected").count(), 0);

  await dropFolder.click();
  const droppedNames = await page
    .locator(".fileTiles > div[data-file-key] strong")
    .allTextContents();
  assert.deepEqual(droppedNames, ["file-01.txt", "file-02.txt"]);

  assert.deepEqual(pageErrors, []);
} finally {
  await browser.close();
  try {
    await uiApi("shutdown");
  } catch {}
  cleanup();
}
