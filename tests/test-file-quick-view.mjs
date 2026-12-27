import { chromium } from "playwright-core";
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { randomUUID } from "node:crypto";
import assert from "node:assert/strict";
import { withTempHome } from "./helpers/temp-home.mjs";

const { dir: home, env: baseEnv, cleanup } = withTempHome(
  "storage-file-quick-view-",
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

// Valid 1x1 red PNG
const validPng = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAIAAACQd1PeAAAADElEQVR4nGP4z8AAAAMBAQDJ/pLvAAAAAElFTkSuQmCC",
  "base64",
);

async function uploadAttachment(name, body) {
  const res = await fetch(session.origin + "/objects", {
    method: "PUT",
    headers: { Authorization: "Bearer " + session.key },
    body: Buffer.isBuffer(body) ? body : Buffer.from(body, "utf8"),
  });
  assert.equal(res.status, 200);
  const meta = await res.json();
  return { name, ...meta };
}

const photo1 = await uploadAttachment("01-alpha.png", validPng);
const docMiddle = await uploadAttachment("02-middle.txt", "plain text doc");
const photoBroken = await uploadAttachment(
  "03-broken.png",
  Buffer.from("not-a-valid-png"),
);
const photo2 = await uploadAttachment("04-omega.png", validPng);

// Extra text files so list scrolls vertically
const fillers = [];
for (let i = 5; i <= 14; i++) {
  fillers.push(
    await uploadAttachment(`z-filler-${String(i).padStart(2, "0")}.txt`, "x"),
  );
}

await uiApi("put", {
  item: {
    id: randomUUID(),
    name: "Photo Card Alpha",
    body: "",
    folder: "inbox",
    type: 31,
    done: false,
    star: false,
    pin: false,
    due: "",
    remind: "",
    files: [photo1, docMiddle],
  },
});

await uiApi("put", {
  item: {
    id: randomUUID(),
    name: "Photo Card Omega",
    body: "",
    folder: "inbox",
    type: 31,
    done: false,
    star: false,
    pin: false,
    due: "",
    remind: "",
    files: [photoBroken, photo2, ...fillers],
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

const browser = await chromium.launch({ channel: "msedge", headless: true });
try {
  const page = await browser.newPage({ viewport: { width: 1280, height: 540 } });
  page.setDefaultTimeout(5000);
  const pageErrors = [];
  page.on("pageerror", (e) => pageErrors.push(String(e)));

  await page.goto(
    session.origin + "/#" + encodeURIComponent(session.key),
    { waitUntil: "domcontentloaded" },
  );
  await openByFolder(page);

  // 1. Space on a photo in Grid opens AttachmentGallery across cards, skipping .txt
  const alphaBtn = page
    .locator(".fileTiles > div", { hasText: "01-alpha.png" })
    .locator("> button")
    .first();
  await alphaBtn.focus();
  await page.keyboard.press("Space");

  const gallery = page.locator("dialog.attachmentGallery");
  await gallery.waitFor();
  assert.match(await gallery.locator(".galleryCaption").innerText(), /01-alpha\.png/);
  assert.match(await gallery.locator(".galleryCaption").innerText(), /1\s*\/\s*3/);
  await gallery.locator("img").waitFor();

  // ArrowRight skips 02-middle.txt and lands on unavailable 03-broken.png
  await page.keyboard.press("ArrowRight");
  assert.match(await gallery.locator(".galleryCaption").innerText(), /03-broken\.png/);
  assert.match(await gallery.locator(".galleryCaption").innerText(), /2\s*\/\s*3/);
  await gallery
    .locator('p[role="status"]', { hasText: "Could not open the image." })
    .waitFor();

  // ArrowRight moves to 04-omega.png from another card
  await page.keyboard.press("ArrowRight");
  assert.match(await gallery.locator(".galleryCaption").innerText(), /04-omega\.png/);
  assert.match(await gallery.locator(".galleryCaption").innerText(), /3\s*\/\s*3/);
  await gallery.locator("img").waitFor();

  // Escape closes gallery and restores focus to opener button
  await page.keyboard.press("Escape");
  await gallery.waitFor({ state: "detached" });
  const focusedText = await page.evaluate(
    () => document.activeElement?.textContent ?? "",
  );
  assert.match(focusedText, /01-alpha\.png/);

  // 2. List view + descending sort: arrows follow sort order, Esc preserves scroll & focus
  await page.getByRole("button", { name: "List", exact: true }).click();
  await page.locator(".fileList").waitFor();
  await page.locator(".fileSegment button", { hasText: "Name" }).click(); // asc -> desc

  const omegaRowBtn = page
    .locator(".fileListRow", { hasText: "04-omega.png" })
    .locator("button.fileListMain");
  await omegaRowBtn.scrollIntoViewIfNeeded();
  await omegaRowBtn.focus();
  const scrollBefore = await page.evaluate(
    () => document.querySelector(".scroll")?.scrollTop ?? 0,
  );
  assert.ok(scrollBefore > 0, `Expected scrolled list, got ${scrollBefore}`);

  await page.keyboard.press("Space");
  await gallery.waitFor();
  assert.match(await gallery.locator(".galleryCaption").innerText(), /04-omega\.png/);
  assert.match(await gallery.locator(".galleryCaption").innerText(), /1\s*\/\s*3/);

  await page.keyboard.press("ArrowRight");
  assert.match(await gallery.locator(".galleryCaption").innerText(), /03-broken\.png/);
  await page.keyboard.press("ArrowRight");
  assert.match(await gallery.locator(".galleryCaption").innerText(), /01-alpha\.png/);

  await page.keyboard.press("Escape");
  await gallery.waitFor({ state: "detached" });
  const scrollAfter = await page.evaluate(
    () => document.querySelector(".scroll")?.scrollTop ?? 0,
  );
  assert.ok(
    Math.abs(scrollAfter - scrollBefore) <= 2,
    `Expected scrollTop ~${scrollBefore}, got ${scrollAfter}`,
  );
  const focusedAfterList = await page.evaluate(
    () => document.activeElement?.textContent ?? "",
  );
  assert.match(focusedAfterList, /04-omega\.png/);

  // 3. Space on unsupported format (.txt) opens the card instead of gallery
  const txtBtn = page
    .locator(".fileListRow", { hasText: "02-middle.txt" })
    .locator("button.fileListMain");
  await txtBtn.focus();
  await page.keyboard.press("Space");
  assert.equal(await gallery.count(), 0);
  await page.locator("aside.detail", { hasText: "Photo Card Alpha" }).waitFor();

  // 4. Clicking image preview in card details (right pane) while in By folder
  // navigates all images in the current folder following the active sort order (Name desc)
  await page.locator("aside.detail button.attachmentPreview").first().click();
  await gallery.waitFor();
  await gallery.getByRole("img", { name: "01-alpha.png" }).waitFor();
  await gallery.getByText("3 / 3", { exact: true }).waitFor();
  await page.keyboard.press("ArrowLeft");
  await gallery.getByText("2 / 3", { exact: true }).waitFor();
  await page.keyboard.press("ArrowLeft");
  await gallery.getByRole("img", { name: "04-omega.png" }).waitFor();
  await gallery.getByText("1 / 3", { exact: true }).waitFor();
  await page.keyboard.press("Escape");
  await gallery.waitFor({ state: "detached" });

  // 5. Space inside card editor works normally (does not open gallery)
  await page.locator("aside.detail button.editCard").click();
  const titleInput = page.locator(".surface.edit input").first();
  await titleInput.waitFor();
  await titleInput.focus();
  await titleInput.fill("");
  await page.keyboard.type("Edited Title");
  assert.equal(await titleInput.inputValue(), "Edited Title");
  assert.equal(await gallery.count(), 0);

  assert.deepEqual(pageErrors, []);
} finally {
  await browser.close();
  try {
    await uiApi("shutdown");
  } catch {}
  cleanup();
}
