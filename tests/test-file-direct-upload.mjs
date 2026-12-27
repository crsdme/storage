import { chromium } from "playwright-core";
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { randomUUID } from "node:crypto";
import assert from "node:assert/strict";
import { withTempHome } from "./helpers/temp-home.mjs";

const { dir: home, env: baseEnv, cleanup } = withTempHome("storage-direct-up-");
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

async function uiApi(op, arg = {}) {
  const res = await fetch(session.origin + "/api", {
    method: "POST",
    headers: {
      Authorization: "Bearer " + session.key,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({ op, arg }),
  });
  const text = await res.text();
  if (!res.ok) throw new Error(`${op} failed (${res.status}): ${text}`);
  return JSON.parse(text);
}

const folderId = randomUUID();
await uiApi("fileLayout", {
  version: 0,
  folders: [{ id: folderId, name: "Uploads" }],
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
  await page.locator("aside").getByRole("button", { name: /^Files\b/ }).click();
  await page.getByRole("button", { name: "By folder" }).click();
  await page.locator(".fileFolders").waitFor();

  // Open "Uploads" folder.
  await page.locator(".fileFolders").getByRole("button", { name: /Uploads/ }).click();
  await page.locator(".filePath", { hasText: "Uploads" }).waitFor();

  // 1. Drag-and-drop 2 files directly into the open folder (no editor modal!).
  await page.evaluate(() => {
    const article = document.querySelector("article");
    const dt = new DataTransfer();
    dt.items.add(new File(["hello from drop"], "doc-a.txt", { type: "text/plain" }));
    dt.items.add(
      new File(
        [new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10])],
        "photo-b.png",
        { type: "image/png" },
      ),
    );
    article.dispatchEvent(
      new DragEvent("drop", { dataTransfer: dt, bubbles: true, cancelable: true }),
    );
  });

  await page.locator(".fileTiles", { hasText: "doc-a.txt" }).waitFor();
  await page.locator(".fileTiles", { hasText: "photo-b.png" }).waitFor();
  assert.equal(await page.locator(".surface.edit").count(), 0);

  // 2. Paste a file from clipboard directly into the open folder (no editor modal!).
  await page.evaluate(() => {
    const dt = new DataTransfer();
    dt.items.add(
      new File(["# Pasted note"], "pasted-note.md", { type: "text/markdown" }),
    );
    window.dispatchEvent(
      new ClipboardEvent("paste", {
        clipboardData: dt,
        bubbles: true,
        cancelable: true,
      }),
    );
  });
  await page.locator(".fileTiles", { hasText: "pasted-note.md" }).waitFor();
  assert.equal(await page.locator(".surface.edit").count(), 0);

  // 3. Reload and verify all 3 files stay inside "Uploads" and pass integrity check.
  await page.reload({ waitUntil: "domcontentloaded" });
  await page.locator("aside").getByRole("button", { name: /^Files\b/ }).click();
  await page.getByRole("button", { name: "By folder" }).click();
  await page.locator(".fileFolders").getByRole("button", { name: /Uploads/ }).click();
  await page.locator(".fileTiles", { hasText: "doc-a.txt" }).waitFor();
  await page.locator(".fileTiles", { hasText: "photo-b.png" }).waitFor();
  await page.locator(".fileTiles", { hasText: "pasted-note.md" }).waitFor();

  const check = cli("check");
  assert.deepEqual(check.missing, []);
  assert.deepEqual(check.corrupt, []);
  assert.equal(check.referenced, 3);
  assert.deepEqual(pageErrors, []);

  console.log("Direct drop & paste upload into folder (U1) passed");
} finally {
  await browser.close();
  try {
    cli("stop");
  } catch {}
  cleanup();
}
