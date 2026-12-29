import { chromium } from "playwright-core";
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { randomUUID } from "node:crypto";
import assert from "node:assert/strict";
import { withTempHome } from "./helpers/temp-home.mjs";

const { dir: home, env: baseEnv, cleanup } = withTempHome(
  "storage-gallery-copy-",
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
    body,
  });
  assert.equal(res.status, 200);
  const meta = await res.json();
  return { name, ...meta };
}

const photo = await uploadAttachment("01-photo.png", validPng);
const broken = await uploadAttachment(
  "02-broken.png",
  Buffer.from("not-a-valid-png"),
);

await uiApi("put", {
  item: {
    id: randomUUID(),
    name: "Gallery Copy Card",
    body: "",
    folder: "inbox",
    type: 31,
    done: false,
    star: false,
    pin: false,
    due: "",
    remind: "",
    files: [photo, broken],
  },
});

const browser = await chromium.launch({ channel: "msedge", headless: true });
try {
  const ctx = await browser.newContext({
    extraHTTPHeaders: { Authorization: "Bearer " + session.key },
    viewport: { width: 1280, height: 800 },
  });
  await ctx.addInitScript(() => {
    window.__copiedImages = [];
    window.__clipboardFail = false;
    class MockClipboardItem {
      constructor(items) {
        this.items = items;
        this.types = Object.keys(items);
      }
      async getType(type) {
        return this.items[type];
      }
    }
    window.ClipboardItem = MockClipboardItem;
    Object.defineProperty(navigator, "clipboard", {
      configurable: true,
      value: {
        write: async (items) => {
          if (window.__clipboardFail) throw new Error("Clipboard denied");
          for (const item of items) {
            const blob = await item.getType("image/png");
            const bytes = Array.from(new Uint8Array(await blob.arrayBuffer()));
            window.__copiedImages.push({
              type: blob.type,
              size: bytes.length,
              header: bytes.slice(0, 8),
            });
          }
        },
      },
    });
  });

  const p = await ctx.newPage();
  await p.goto(session.origin);
  await p.getByText("Gallery Copy Card").click();
  await p.locator("button.attachmentPreview").first().click();

  const gallery = p.getByRole("dialog", { name: "Attachment gallery" });
  await gallery.getByRole("img", { name: "01-photo.png" }).waitFor();

  const copyBtn = gallery.getByRole("button", { name: "Copy image" });
  await p.waitForFunction(
    () => !document.querySelector('button[aria-label="Copy image"]')?.disabled,
  );

  // 1. Copy via button click
  await copyBtn.click();
  await gallery.getByRole("status").filter({ hasText: "Copied" }).waitFor();
  let copied = await p.evaluate(() => window.__copiedImages);
  assert.equal(copied.length, 1);
  assert.equal(copied[0].type, "image/png");
  assert.ok(copied[0].size > 20);
  // PNG magic header: 89 50 4E 47 0D 0A 1A 0A
  assert.deepEqual(copied[0].header, [137, 80, 78, 71, 13, 10, 26, 10]);

  // 2. Copy via Ctrl+C (simulating Cyrillic keyboard layout via code: KeyC)
  await gallery.dispatchEvent("keydown", {
    key: "с",
    code: "KeyC",
    ctrlKey: true,
    bubbles: true,
    cancelable: true,
  });
  await p.waitForFunction(() => window.__copiedImages.length === 2);

  // 3. Clipboard failure shows alert
  await p.evaluate(() => {
    window.__clipboardFail = true;
  });
  await copyBtn.click();
  await gallery
    .getByRole("alert")
    .filter({ hasText: "Could not copy the image." })
    .waitFor();

  // 4. Broken image keeps copy button disabled and clears previous error
  await p.evaluate(() => {
    window.__clipboardFail = false;
  });
  await gallery.getByRole("button", { name: "Next image" }).click();
  await gallery.getByText("Could not open the image.").waitFor();
  assert.equal(await copyBtn.isDisabled(), true);
  assert.equal(await gallery.getByRole("alert").count(), 0);

  await gallery.getByRole("button", { name: "Close gallery" }).click();
  await gallery.waitFor({ state: "detached" });

  // 5. Switch to Russian locale and verify localized labels
  await p.getByRole("button", { name: "Settings", exact: true }).click();
  await p.getByRole("combobox", { name: "Language" }).click();
  await p.getByRole("option", { name: "Русский" }).click();
  await p.getByText("Язык", { exact: false }).waitFor();
  await p.keyboard.press("Escape");

  await p.locator("button.attachmentPreview").first().click();
  const ruGallery = p.getByRole("dialog", { name: "Галерея вложений" });
  await ruGallery.getByRole("img", { name: "01-photo.png" }).waitFor();
  const ruCopyBtn = ruGallery.getByRole("button", {
    name: "Копировать изображение",
  });
  await p.waitForFunction(
    () =>
      !document.querySelector('button[aria-label="Копировать изображение"]')
        ?.disabled,
  );
  await ruCopyBtn.click();
  await ruGallery
    .getByRole("status")
    .filter({ hasText: "Скопировано" })
    .waitFor();
  assert.equal(await p.evaluate(() => window.__copiedImages.length), 3);

  // 6. Clicking the image keeps gallery open; clicking empty backdrop closes it
  await ruGallery.getByRole("img", { name: "01-photo.png" }).click();
  assert.equal(await ruGallery.isVisible(), true);
  const stageBox = await ruGallery.locator(".galleryStage").boundingBox();
  await p.mouse.click(stageBox.x + 24, stageBox.y + 24);
  await ruGallery.waitFor({ state: "detached" });

  await ctx.close();
} finally {
  await browser.close();
  try {
    cli("stop");
  } catch {}
  cleanup();
}
