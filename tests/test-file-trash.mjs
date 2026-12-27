import { chromium } from "playwright-core";
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { randomUUID } from "node:crypto";
import assert from "node:assert/strict";
import { check } from "../dist/backup.mjs";
import { withTempHome } from "./helpers/temp-home.mjs";

const { dir: home, env: baseEnv, cleanup } = withTempHome("storage-file-trash-");
const env = { ...baseEnv, STORAGE_IDLE_MS: "20000" };

const cli = (...args) =>
  JSON.parse(
    execFileSync(process.execPath, ["core/storage.mjs", ...args], {
      env,
      encoding: "utf8",
    }),
  );

cli("add", "Seed task", "--task", "--body", "Task must stay");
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
    op === "put" && arg.rev === undefined ? { ...arg, rev: currentRev } : arg;
  const { status, text } = await rawApi(session.key, op, payload);
  if (status !== 200) throw new Error(`${op} failed (${status}): ${text}`);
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
  return { name, ...(await res.json()) };
}

let browser;
try {
  // 1. Agent key must be denied for trashFiles, fileTrash, restoreFile.
  for (const op of ["trashFiles", "fileTrash", "restoreFile"]) {
    const denied = await rawApi(session.agentKey, op, {});
    assert.equal(denied.status, 400);
    assert.match(denied.text, /Access denied/);
  }

  // 2. Seed a task with 2 attachments (1 to trash, 1 to keep).
  const keepFile = await uploadAttachment("keep.txt", "keep-content");
  const dropFile = await uploadAttachment("drop-me.txt", "drop-content");
  const sync0 = await uiApi("sync", { rev: 0 });
  const taskId = randomUUID();
  await uiApi("put", {
    item: {
      id: taskId,
      name: "Important task",
      body: "Do not lose this task",
      folder: "inbox",
      type: 31,
      done: false,
      files: [keepFile, dropFile],
      steps: [],
      due: "",
      remind: "",
      author: "You",
    },
    rev: sync0.rev,
  });

  // Stale rev rejection on server.
  const stale = await rawApi(session.key, "trashFiles", {
    files: [{ cardId: taskId, index: 1, rev: sync0.rev }],
  });
  assert.equal(stale.status, 400);

  // 3. UI flow in Playwright Chromium: select drop-me.txt -> Move to trash -> confirm -> restore from Trash.
  browser = await chromium.launch({ channel: "msedge", headless: true });
  const page = await browser.newPage({
    viewport: { width: 1280, height: 800 },
  });
  page.setDefaultTimeout(9000);
  await page.goto(session.origin + "/#" + encodeURIComponent(session.key), {
    waitUntil: "domcontentloaded",
  });
  await page.locator("nav").waitFor();

  // Go to Files -> By folder.
  await page
    .locator("aside")
    .getByRole("button", { name: /^Files\b/ })
    .click();
  await page.getByRole("button", { name: "By folder" }).click();
  await page.locator(".fileFolders").waitFor();
  await page.getByText("drop-me.txt").waitFor();

  // Right-click drop-me.txt and click Move to trash in context menu.
  await page
    .locator(".fileTiles > div[data-file-key]", { hasText: "drop-me.txt" })
    .click({ button: "right" });
  await page.getByRole("menuitem", { name: "Move to trash" }).click();

  // HTML confirmation dialog mentions cards and tasks will be kept.
  const confirm = page.locator("dialog[open]");
  await confirm.waitFor();
  await confirm.getByText(/cards and tasks will be kept/i).waitFor();
  await confirm.getByRole("button", { name: "Move to trash" }).click();

  // drop-me.txt is gone from Files, keep.txt remains, and the task card itself is preserved.
  await page.getByText("drop-me.txt").waitFor({ state: "detached" });
  await page.getByText("keep.txt").waitFor();

  const afterTrash = await uiApi("sync", {});
  const preservedTask = afterTrash.items.find((c) => c.id === taskId);
  assert.ok(preservedTask);
  assert.equal(preservedTask.name, "Important task");
  assert.deepEqual(
    preservedTask.files.map((f) => f.name),
    ["keep.txt"],
  );

  // Attachment integrity check must still see the trashed object as referenced (not unreferenced/missing).
  const report = await check(home, session);
  assert.equal(report.missing.length, 0);
  assert.equal(report.corrupt.length, 0);
  assert.equal(report.unreferenced.length, 0);

  // Open Trash dialog -> Files section -> restore drop-me.txt.
  const trashList = await uiApi("fileTrash", {});
  assert.equal(trashList.length, 1);
  assert.equal(trashList[0].name, "drop-me.txt");

  await page.locator("aside").getByText("Trash", { exact: true }).click();
  const trashView = page.locator(".trashView");
  await trashView.waitFor();
  const filesSection = trashView.getByRole("region", { name: "Files" });
  await filesSection.getByText("drop-me.txt").waitFor();
  await filesSection.getByRole("button", { name: "Restore" }).click();

  // After restore, Trash becomes empty and drop-me.txt is back in Files.
  await trashView.getByText("Trash is empty").waitFor();
  await page.locator("aside").getByRole("button", { name: /^Files\b/ }).click();
  await page.getByText("drop-me.txt").waitFor();

  const afterRestore = await uiApi("sync", {});
  const restoredTask = afterRestore.items.find((c) => c.id === taskId);
  assert.deepEqual(
    restoredTask.files.map((f) => f.name),
    ["keep.txt", "drop-me.txt"],
  );

  // Restoring the same entry a second time must fail cleanly.
  const doubleRestore = await rawApi(session.key, "restoreFile", {
    seq: trashList[0].seq,
    fileIndex: trashList[0].fileIndex,
  });
  assert.equal(doubleRestore.status, 400);
} finally {
  await browser?.close();
  try {
    execFileSync(process.execPath, ["core/storage.mjs", "stop"], { env });
  } catch {}
  cleanup();
}
