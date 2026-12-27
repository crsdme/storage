import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import {
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StdioClientTransport } from "@modelcontextprotocol/sdk/client/stdio.js";
import { chromium } from "playwright-core";
import sharp from "sharp";
import { withTempHome } from "./helpers/temp-home.mjs";

const { dir: home, env: baseEnv, cleanup } = withTempHome("storage-mcp-attach-");
const work = mkdtempSync(join(tmpdir(), "storage-mcp-work-"));
const env = {
  ...baseEnv,
  STORAGE_IDLE_MS: "20000",
  STORAGE_WORKSPACE: work,
};
const script = resolve("core/storage.mjs");

// Prepare sample workspace files (text + png).
const txtPath = join(work, "spec.txt");
const imgPath = join(work, "shot.png");
writeFileSync(txtPath, "Task specification content", "utf8");
await sharp({
  create: { width: 120, height: 80, channels: 3, background: { r: 60, g: 120, b: 200 } },
})
  .png()
  .toFile(imgPath);

const client = new Client({ name: "mcp-attach-test", version: "1" });
async function invoke(name, args) {
  const result = await client.callTool({
    name: "storage_" + name,
    arguments: args,
  });
  assert.ok(!result.isError, result.content[0]?.text);
  return JSON.parse(result.content[0].text);
}

let browser;
let session;
try {
  await client.connect(
    new StdioClientTransport({
      command: process.execPath,
      args: [script, "mcp"],
      env,
    }),
  );

  // 1. storage_add with kind=task and attached files + Files destination.
  const added = await invoke("add", {
    name: "Release checklist",
    kind: "task",
    body: "Verify screenshot and spec",
    steps: ["Check spec", "Check image"],
    files: ["spec.txt", { path: "shot.png", name: "preview.png" }],
    destination: "QA/Screenshots",
  });
  assert.ok(added.id);
  assert.deepEqual(added.files, ["spec.txt", "preview.png"]);

  const readTask = await invoke("read", { id: added.id });
  assert.equal(readTask.type, 31);
  assert.deepEqual(readTask.files, ["spec.txt", "preview.png"]);

  // 2. storage_attach to an existing note (single path + multiple files with requestId idempotency).
  const note = await invoke("add", {
    name: "Meeting notes",
    body: "Initial text",
  });
  const att1 = await invoke("attach", {
    id: note.id,
    path: "spec.txt",
  });
  assert.equal(att1.id, note.id);
  assert.deepEqual(att1.attached, ["spec.txt"]);

  const reqId = randomUUID();
  const att2 = await invoke("attach", {
    id: note.id,
    files: [{ path: "shot.png", name: "board.png" }],
    destination: "QA/Screenshots",
    requestId: reqId,
  });
  assert.deepEqual(att2.attached, ["board.png"]);

  // Retry with same requestId must be idempotent (no duplicate file).
  await invoke("attach", {
    id: note.id,
    files: [{ path: "shot.png", name: "board.png" }],
    destination: "QA/Screenshots",
    requestId: reqId,
  });
  const readNote = await invoke("read", { id: note.id, field: "files" });
  assert.deepEqual(readNote.files, ["spec.txt", "board.png"]);

  // 3. Respect agent folder permissions (read-only blocks storage_attach).
  session = JSON.parse(readFileSync(join(home, "session.json"), "utf8"));
  const setRo = await fetch(session.origin + "/api", {
    method: "POST",
    headers: {
      Authorization: "Bearer " + session.key,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      op: "agentAccess",
      arg: { folder: "inbox", access: "read" },
    }),
  });
  assert.equal(setRo.status, 200);

  const blocked = await client.callTool({
    name: "storage_attach",
    arguments: { id: note.id, path: "spec.txt" },
  });
  assert.equal(blocked.isError, true);
  assert.match(blocked.content[0].text, /read-only/i);

  // 4. Verify desktop gallery close button does not overlap Windows caption controls (right 142px).
  browser = await chromium.launch({ channel: "msedge", headless: true });
  const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
  await page.goto(session.origin + "/#" + encodeURIComponent(session.key), {
    waitUntil: "domcontentloaded",
  });
  // Emulate Electron desktop mode class.
  await page.evaluate(() => document.documentElement.classList.add("desktop"));

  await page.getByText("Release checklist").click();
  const previewBtn = page.locator("button.attachmentPreview").first();
  await previewBtn.waitFor();
  await previewBtn.click();

  const closeBtn = page.getByRole("button", { name: /Close gallery/i });
  await closeBtn.waitFor();
  const box = await closeBtn.boundingBox();
  assert.ok(box, "Close gallery button must be visible");
  assert.ok(
    box.x + box.width <= 1280 - 142,
    `Gallery close button (${box.x + box.width}) must stay left of Windows titlebar overlay (${1280 - 142})`,
  );

  // Clicking the close button closes the gallery cleanly.
  await closeBtn.click();
  await page.locator("dialog.attachmentGallery[open]").waitFor({ state: "detached" });
} finally {
  if (browser) await browser.close();
  await client.close().catch(() => {});
  if (session) {
    try {
      await fetch(session.origin + "/api", {
        method: "POST",
        headers: { Authorization: "Bearer " + session.key },
        body: JSON.stringify({ op: "stop" }),
      });
    } catch {}
  }
  await new Promise((r) => setTimeout(r, 150));
  rmSync(work, { recursive: true, force: true });
  cleanup();
}
