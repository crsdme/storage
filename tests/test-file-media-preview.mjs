import { chromium } from "playwright-core";
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { randomUUID } from "node:crypto";
import assert from "node:assert/strict";
import { withTempHome } from "./helpers/temp-home.mjs";

const { dir: home, env: baseEnv, cleanup } = withTempHome("storage-media-");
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

async function uploadAttachment(name, body) {
  const res = await fetch(session.origin + "/objects", {
    method: "PUT",
    headers: { Authorization: "Bearer " + session.key },
    body: Buffer.isBuffer(body) ? body : Buffer.from(body, "utf8"),
  });
  assert.equal(res.status, 200);
  return { name, ...(await res.json()) };
}

const mdFile = await uploadAttachment("readme.md", "# Hello Markdown\n\nBody text.");
const codeFile = await uploadAttachment("sample.ts", "export const answer = 42;\n");
const pdfFile = await uploadAttachment("doc.pdf", "%PDF-1.4\n%%EOF\n");
const audioFile = await uploadAttachment("clip.wav", Buffer.from("RIFF0000WAVEfmt "));
const videoFile = await uploadAttachment("demo.mp4", Buffer.from("0000ftypisom"));
const zipFile = await uploadAttachment("archive.zip", Buffer.from("PK\x03\x04"));

// Verify /objects/<hash> is strictly UI-only (denied for agentKey).
const denied = await fetch(session.origin + "/objects/" + mdFile.hash, {
  headers: { Authorization: "Bearer " + session.agentKey },
});
assert.equal(denied.status, 403);
const allowed = await fetch(session.origin + "/objects/" + mdFile.hash, {
  headers: { Authorization: "Bearer " + session.key },
});
assert.equal(allowed.status, 200);

await uiApi("put", {
  item: {
    id: randomUUID(),
    name: "Media Showcase",
    body: "",
    folder: "inbox",
    type: 32,
    done: false,
    star: false,
    pin: false,
    due: "",
    remind: "",
    files: [mdFile, codeFile, pdfFile, audioFile, videoFile, zipFile],
  },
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

  const gallery = page.locator("dialog.attachmentGallery");
  const openBySpace = async (name) => {
    const btn = page
      .locator(".fileTiles > div", { hasText: name })
      .locator("> button")
      .first();
    await btn.focus();
    await page.keyboard.press("Space");
  };

  // 1. Markdown preview + toggle to source.
  await openBySpace("readme.md");
  await gallery.waitFor();
  await gallery.locator(".galleryMarkdown h1", { hasText: "Hello Markdown" }).waitFor();
  await gallery.getByRole("button", { name: /Source|Исходник/ }).click();
  await gallery.locator(".galleryCode", { hasText: "# Hello Markdown" }).waitFor();
  await page.keyboard.press("Escape");
  await gallery.waitFor({ state: "detached" });

  // 2. Code preview (.ts).
  await openBySpace("sample.ts");
  await gallery.waitFor();
  await gallery.locator(".galleryCode", { hasText: "export const answer = 42;" }).waitFor();
  await page.keyboard.press("Escape");
  await gallery.waitFor({ state: "detached" });

  // 3. PDF preview.
  await openBySpace("doc.pdf");
  await gallery.waitFor();
  const pdfSrc = await gallery.locator("iframe.galleryPdf").getAttribute("src");
  assert.ok(pdfSrc?.startsWith("blob:"));
  await page.keyboard.press("Escape");
  await gallery.waitFor({ state: "detached" });

  // 4. Audio preview.
  await openBySpace("clip.wav");
  await gallery.waitFor();
  const audioSrc = await gallery.locator("audio.galleryAudio").getAttribute("src");
  assert.ok(audioSrc?.startsWith("blob:"));
  await page.keyboard.press("Escape");
  await gallery.waitFor({ state: "detached" });

  // 5. Video preview.
  await openBySpace("demo.mp4");
  await gallery.waitFor();
  const videoSrc = await gallery.locator("video.galleryVideo").getAttribute("src");
  assert.ok(videoSrc?.startsWith("blob:"));
  await page.keyboard.press("Escape");
  await gallery.waitFor({ state: "detached" });

  // 6. Unsupported format (.zip) opens card details instead of gallery,
  //    and Preview button inside card details works for .md.
  await openBySpace("archive.zip");
  assert.equal(await gallery.count(), 0);
  const detail = page.locator("aside.detail", { hasText: "Media Showcase" });
  await detail.waitFor();
  await detail.getByRole("button", { name: /Preview.*readme\.md/i }).click();
  await gallery.waitFor();
  await gallery.locator(".galleryMarkdown h1", { hasText: "Hello Markdown" }).waitFor();
  await page.keyboard.press("Escape");
  await gallery.waitFor({ state: "detached" });

  assert.deepEqual(pageErrors, []);
  console.log("PDF, video, audio, code and Markdown previews passed");
} finally {
  await browser.close();
  try {
    cli("stop");
  } catch {}
  cleanup();
}
