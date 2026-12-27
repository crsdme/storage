import { chromium } from "playwright-core";
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { randomUUID } from "node:crypto";
import assert from "node:assert/strict";
import { withTempHome } from "./helpers/temp-home.mjs";

const { dir: home, env: baseEnv, cleanup } = withTempHome("storage-file-view-");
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
const alphaId = randomUUID();
const zetaId = randomUUID();
const longFolderId = randomUUID();
const longFolderName =
  "Long_folder_name_without_spaces_0123456789_abcdefghijklmnopqrstuvwxyz_end";

await uiApi("fileLayout", {
  version: sync0.fileLayout?.version ?? 0,
  folders: [
    { id: zetaId, name: "Zeta folder" },
    { id: alphaId, name: "Alpha folder" },
    { id: longFolderId, name: longFolderName },
  ],
});

const smallFile = await uploadAttachment("beta-small.txt", "x".repeat(120));
const bigFile = await uploadAttachment("alpha-big.txt", "y".repeat(25000));
const longName =
  "very_long_attachment_filename_without_spaces_0123456789_abcdefghijklmnopqrstuvwxyz_report.txt";
const mediumFile = await uploadAttachment(longName, "z".repeat(4096));
const unknownFile = await uploadAttachment("gamma-unknown.txt", "u".repeat(50));
const nestedFile = await uploadAttachment("nested-note.txt", "n".repeat(512));

await uiApi("put", {
  item: {
    id: randomUUID(),
    name: "Card with sized files",
    body: "",
    folder: "inbox",
    type: 31,
    done: false,
    star: false,
    pin: false,
    due: "",
    remind: "",
    files: [
      smallFile,
      bigFile,
      mediumFile,
      { ...nestedFile, container: alphaId },
    ],
  },
});

await uiApi("put", {
  item: {
    id: randomUUID(),
    name: "Card with legacy file",
    body: "",
    folder: "inbox",
    type: 31,
    done: false,
    star: false,
    pin: false,
    due: "",
    remind: "",
    files: [unknownFile],
  },
});

async function openByFolder(page) {
  await page.locator("aside").getByRole("button", { name: /^Files\b/ }).click();
  await page.getByRole("button", { name: "By folder" }).click();
  await page.locator(".fileFolders").waitFor();
}

async function assertNoHorizontalOverflow(page, label) {
  const metrics = await page.evaluate(() => {
    const content = document.querySelector("article .content");
    const root = document.querySelector(".fileFolders");
    if (!content || !root) return null;
    const contentRect = content.getBoundingClientRect();
    const controls = document.querySelector(".fileViewControls");
    const controlsRect = controls?.getBoundingClientRect() ?? null;
    return {
      contentOverflow: content.scrollWidth - content.clientWidth,
      rootOverflow: root.scrollWidth - root.clientWidth,
      controlsRightOver: controlsRect
        ? Math.round(controlsRect.right - contentRect.right)
        : 0,
    };
  });
  assert.ok(metrics, `${label}: missing .fileFolders`);
  assert.ok(
    metrics.contentOverflow <= 1,
    `${label}: content overflow ${metrics.contentOverflow}px`,
  );
  assert.ok(
    metrics.rootOverflow <= 1,
    `${label}: fileFolders overflow ${metrics.rootOverflow}px`,
  );
  assert.ok(
    metrics.controlsRightOver <= 2,
    `${label}: controls exceed right edge by ${metrics.controlsRightOver}px`,
  );
}

const browser = await chromium.launch({ channel: "msedge", headless: true });
try {
  const page = await browser.newPage({ viewport: { width: 1366, height: 860 } });
  page.setDefaultTimeout(5000);
  const pageErrors = [];
  page.on("pageerror", (e) => pageErrors.push(String(e)));

  // Simulate legacy/demo attachment without known size for gamma-unknown.txt
  await page.route("**/api", async (route) => {
    const response = await route.fetch();
    const ct = response.headers()["content-type"] ?? "";
    if (!ct.includes("application/json")) {
      await route.fulfill({ response });
      return;
    }
    const json = await response.json();
    if (Array.isArray(json?.items)) {
      for (const item of json.items) {
        if (!Array.isArray(item.files)) continue;
        for (const file of item.files) {
          if (file?.name === "gamma-unknown.txt") delete file.size;
        }
      }
    }
    await route.fulfill({
      response,
      body: JSON.stringify(json),
    });
  });

  await page.goto(session.origin + "/#" + encodeURIComponent(session.key));
  await openByFolder(page);

  // 1. Default view: Grid + Name asc, folders first
  const gridBtn = page.getByRole("button", { name: "Grid", exact: true });
  const listBtn = page.getByRole("button", { name: "List", exact: true });
  const sortNameBtn = page.locator('.fileSegment button', { hasText: "Name" });
  const sortSizeBtn = page.locator('.fileSegment button', { hasText: "Size" });

  assert.equal(await gridBtn.getAttribute("aria-pressed"), "true");
  assert.equal(await sortNameBtn.getAttribute("aria-pressed"), "true");

  const gridFoldersAsc = await page.locator(".fileTileFolder strong").allTextContents();
  assert.deepEqual(gridFoldersAsc, ["Alpha folder", longFolderName, "Zeta folder"]);

  const gridFilesAsc = await page.locator(".fileTiles > div[data-file-key] strong").allTextContents();
  assert.deepEqual(gridFilesAsc, [
    "alpha-big.txt",
    "beta-small.txt",
    "gamma-unknown.txt",
    longName,
  ]);

  // 2. Toggle Name -> desc
  await sortNameBtn.click();
  const gridFoldersDesc = await page.locator(".fileTileFolder strong").allTextContents();
  assert.deepEqual(gridFoldersDesc, ["Zeta folder", longFolderName, "Alpha folder"]);
  const gridFilesDesc = await page.locator(".fileTiles > div[data-file-key] strong").allTextContents();
  assert.deepEqual(gridFilesDesc, [
    longName,
    "gamma-unknown.txt",
    "beta-small.txt",
    "alpha-big.txt",
  ]);

  // 3. Sort by Size asc -> unknown size last
  await sortSizeBtn.click();
  assert.equal(await sortSizeBtn.getAttribute("aria-pressed"), "true");
  const gridSizeAsc = await page.locator(".fileTiles > div[data-file-key] strong").allTextContents();
  assert.deepEqual(gridSizeAsc, [
    "beta-small.txt",
    longName,
    "alpha-big.txt",
    "gamma-unknown.txt",
  ]);

  // 4. Sort by Size desc -> unknown size STILL last
  await sortSizeBtn.click();
  const gridSizeDesc = await page.locator(".fileTiles > div[data-file-key] strong").allTextContents();
  assert.deepEqual(gridSizeDesc, [
    "alpha-big.txt",
    longName,
    "beta-small.txt",
    "gamma-unknown.txt",
  ]);

  // 5. Responsive check in Grid at 1366px and 940px
  await assertNoHorizontalOverflow(page, "Grid 1366px");
  await page.setViewportSize({ width: 940, height: 800 });
  await assertNoHorizontalOverflow(page, "Grid 940px");

  // 6. Switch to List view: folders first, then files in same Size desc order
  await page.setViewportSize({ width: 1366, height: 860 });
  await listBtn.click();
  assert.equal(await listBtn.getAttribute("aria-pressed"), "true");
  await page.locator(".fileList").waitFor();

  const listChildrenTypes = await page.locator(".fileList > *").evaluateAll((els) =>
    els.map((el) => (el.classList.contains("fileListFolderRow") ? "folder" : "file")),
  );
  assert.deepEqual(listChildrenTypes, [
    "folder",
    "folder",
    "folder",
    "file",
    "file",
    "file",
    "file",
  ]);

  const listFilesDesc = await page.locator(".fileListRow strong").allTextContents();
  assert.deepEqual(listFilesDesc, [
    "alpha-big.txt",
    longName,
    "beta-small.txt",
    "gamma-unknown.txt",
  ]);

  const unknownSizeText = await page
    .locator(".fileListRow", { hasText: "gamma-unknown.txt" })
    .locator(".fileListSize")
    .textContent();
  assert.equal(unknownSizeText?.trim(), "—");

  // 7. Responsive check in List at 1366px and 940px
  await assertNoHorizontalOverflow(page, "List 1366px");
  await page.setViewportSize({ width: 940, height: 800 });
  await assertNoHorizontalOverflow(page, "List 940px");
  await page.setViewportSize({ width: 1366, height: 860 });

  // 8. Persistence across reload
  await page.reload();
  await openByFolder(page);
  assert.equal(await listBtn.getAttribute("aria-pressed"), "true");
  assert.equal(await sortSizeBtn.getAttribute("aria-pressed"), "true");
  const afterReloadFiles = await page.locator(".fileListRow strong").allTextContents();
  assert.deepEqual(afterReloadFiles, [
    "alpha-big.txt",
    longName,
    "beta-small.txt",
    "gamma-unknown.txt",
  ]);

  // 9. Navigation and drag-to-breadcrumb move in List mode
  await page.locator(".fileListFolderRow", { hasText: "Alpha folder" }).click();
  await page.locator(".fileListRow strong", { hasText: "nested-note.txt" }).waitFor();

  const listRow = page.locator(".fileListRow", { hasText: "nested-note.txt" });
  const rootCrumb = page.locator(".filePath button", { hasText: "My files" });
  await listRow.dragTo(rootCrumb);
  await page.locator(".fileListRow", { hasText: "nested-note.txt" }).waitFor({ state: "detached" });

  await rootCrumb.click();
  await page.locator(".fileListRow strong", { hasText: "nested-note.txt" }).waitFor();

  // 10. Navigation and drag-to-folder + drag-to-breadcrumb move in Grid mode
  await gridBtn.click();
  await page.locator(".fileTiles strong", { hasText: "nested-note.txt" }).waitFor();
  const gridTile = page.locator(".fileTiles > div", { hasText: "nested-note.txt" });
  const alphaTile = page.locator(".fileTileFolder", { hasText: "Alpha folder" });
  await gridTile.dragTo(alphaTile);
  await page.locator(".fileTiles > div", { hasText: "nested-note.txt" }).waitFor({ state: "detached" });

  await alphaTile.click();
  await page.locator(".fileTiles strong", { hasText: "nested-note.txt" }).waitFor();
  const nestedTile = page.locator(".fileTiles > div", { hasText: "nested-note.txt" });
  await nestedTile.dragTo(rootCrumb);
  await page.locator(".fileTiles > div", { hasText: "nested-note.txt" }).waitFor({ state: "detached" });

  assert.deepEqual(pageErrors, [], `Unexpected page errors: ${pageErrors.join("; ")}`);
} finally {
  await browser.close();
  try {
    await uiApi("shutdown");
  } catch {}
  cleanup();
}
