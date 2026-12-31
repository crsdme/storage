import { chromium } from "playwright-core";
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { randomUUID } from "node:crypto";
import assert from "node:assert/strict";
import { withTempHome } from "./helpers/temp-home.mjs";

const { dir: home, env: baseEnv, cleanup } = withTempHome("storage-stability-");
const env = { ...baseEnv, STORAGE_IDLE_MS: "20000" };

const cli = (...args) =>
  JSON.parse(
    execFileSync(process.execPath, ["core/storage.mjs", ...args], {
      env,
      encoding: "utf8",
    }),
  );

// Start local server and obtain session credentials
const initial = cli("add", "Background card", "--body", "Initial background");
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

async function triggerSync(page) {
  await page.evaluate(() => {
    window.dispatchEvent(new Event("focus"));
  });
}

function countOccurrences(haystack, needle) {
  let count = 0;
  let pos = 0;
  while ((pos = haystack.indexOf(needle, pos)) !== -1) {
    count++;
    pos += needle.length;
  }
  return count;
}

const initialSync = await uiApi("sync", { rev: 0 });
let bgCard = initialSync.items.find((c) => c.id === initial.id);
assert.ok(bgCard, "Background card missing from initial sync");
const fileA = await uploadAttachment("spec.txt", "Specification file bytes");
const fileB = await uploadAttachment("notes.md", "# Release notes\nAll green");

const mainId = randomUUID();
const mainBody = "Unique stability body marker\nSecond line of task details";
await uiApi("put", {
  item: {
    id: mainId,
    name: "Release checklist",
    body: mainBody,
    folder: "inbox",
    type: 31,
    done: false,
    star: false,
    pin: false,
    due: "",
    remind: "",
    files: [fileA, fileB],
    steps: [
      { name: "Check backup", done: false },
      { name: "Verify attachments", done: true },
      { name: "Publish build", done: false },
    ],
  },
});

const browser = await chromium.launch({ channel: "msedge" });
const pageErrors = [];
try {
  const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
  page.setDefaultTimeout(8000);
  page.on("pageerror", (e) => pageErrors.push(String(e)));

  await page.goto(session.origin + "/#" + session.key);
  await page.locator(".entry").getByText("Release checklist", { exact: true }).waitFor();

  const assertMainDetails = async (expectedBodyMarker) => {
    const detail = page.locator(".detail");
    await detail.waitFor();
    const detailText = await detail.innerText();
    assert.equal(
      countOccurrences(detailText, expectedBodyMarker),
      1,
      `Expected description marker once in details, got:\n${detailText}`,
    );
    assert.equal(await detail.locator(".steps > div").count(), 3);
    assert.equal(await detail.locator(".attachment").count(), 2);
  };

  // Open main task in details panel
  await page.locator(".entry").getByText("Release checklist", { exact: true }).click();
  await assertMainDetails("Unique stability body marker");

  // 1. 20 sync cycles with edits to another card while viewing main task
  for (let i = 1; i <= 20; i++) {
    const nextName = `Background card #${i}`;
    const synced = await uiApi("put", {
      item: {
        ...bgCard,
        name: nextName,
        body: `External update cycle ${i}`,
      },
    });
    bgCard = synced.items.find((c) => c.id === bgCard.id) ?? {
      ...bgCard,
      name: nextName,
      body: `External update cycle ${i}`,
    };
    await triggerSync(page);
    await page.locator(".entry").getByText(nextName, { exact: true }).waitFor();
    await assertMainDetails("Unique stability body marker");
  }

  // 2. Switch panels and return to main task
  for (const label of ["Focus", "Files", "Duplicates", "Activity", "Trash", "Inbox"]) {
    await page.locator("nav button").filter({ hasText: label }).first().click();
  }
  await page.locator(".entry").getByText("Release checklist", { exact: true }).click();
  await assertMainDetails("Unique stability body marker");

  // 3. Open editor, keep draft across background syncs and external edit of the same card
  await page.locator(".detail .editCard").click();
  const textarea = page.locator(".form .notionEditorWrap .ProseMirror");
  await textarea.waitFor();
  const localDraft = "Local unsaved draft must not disappear";
  await textarea.click();
  await textarea.fill(localDraft);

  // Background card edits while editor is open must not wipe draft
  for (let i = 21; i <= 23; i++) {
    const nextName = `Background card #${i}`;
    const synced = await uiApi("put", {
      item: { ...bgCard, name: nextName, body: `While editing ${i}` },
    });
    bgCard = synced.items.find((c) => c.id === bgCard.id) ?? {
      ...bgCard,
      name: nextName,
    };
    await triggerSync(page);
    await page.locator(".entry").getByText(nextName, { exact: true }).waitFor();
    assert.match(await textarea.textContent(), /Local unsaved draft must not disappear/);
  }

  // External edit to the SAME card while editor is open
  const beforeConflict = await uiApi("sync", { rev: 0 });
  const freshMain = beforeConflict.items.find((c) => c.id === mainId);
  assert.ok(freshMain, "Main card missing before conflict test");
  const externalBody = "External server edit must survive";
  await uiApi("put", {
    item: { ...freshMain, body: externalBody },
  });
  // Also bump background card so we can deterministically await the sync cycle in UI
  const markerName = "Background card #sync-conflict";
  await uiApi("put", {
    item: { ...bgCard, name: markerName },
  });
  await triggerSync(page);
  await page.locator(".entry").getByText(markerName, { exact: true }).waitFor();

  // Draft must still be intact in the open editor
  assert.match(await textarea.textContent(), /Local unsaved draft must not disappear/);

  // Clicking Save must report conflict and MUST NOT overwrite the external edit
  await page.locator(".form .actions button.primary").click();
  await page.getByText(/Card changed/i).waitFor();
  assert.match(await textarea.textContent(), /Local unsaved draft must not disappear/);
  assert.equal(cli("read", mainId).body, externalBody);

  // Close editor and verify external edit + steps + attachments are intact
  await page.locator('.form .actions button[type="button"]').click();
  await page.locator(".form").waitFor({ state: "detached" });
  await assertMainDetails(externalBody);

  // 4. Double-click "Save" on new card creation must create exactly one card and one event
  await page.keyboard.press("Control+k");
  const palette = page.getByRole("combobox", {
    name: "Commands and navigation",
  });
  await palette.waitFor();
  await palette.fill("New item");
  await palette.press("Enter");

  await page.locator(".form .itemTitle").fill("Double click card");
  await page.locator(".form .notionEditorWrap .ProseMirror").click();
  await page.locator(".form .notionEditorWrap .ProseMirror").fill("Created once");

  await page.evaluate(() => {
    const btn = document.querySelector(".form .actions button.primary");
    if (!btn) throw new Error("Save button not found");
    btn.click();
    btn.click();
  });

  await page.locator(".form").waitFor({ state: "detached" });
  await page.locator(".entry").getByText("Double click card", { exact: true }).waitFor();

  const afterCreate = await uiApi("sync", { rev: 0 });
  const createdCards = afterCreate.items.filter((c) => c.name === "Double click card");
  assert.equal(createdCards.length, 1, `Expected 1 created card, got ${createdCards.length}`);
  const createdEvents = afterCreate.events.filter((e) => e.id === createdCards[0].id);
  assert.equal(
    createdEvents.length,
    1,
    `Expected 1 history event on double-click create, got ${createdEvents.length}`,
  );

  // Double-click "Save" on editing existing card must also produce only one edit event
  await page.locator(".entry").getByText("Double click card", { exact: true }).click();
  await page.locator(".detail .editCard").click();
  await page.locator(".form .notionEditorWrap .ProseMirror").click();
  await page.locator(".form .notionEditorWrap .ProseMirror").fill("Edited once");
  await page.evaluate(() => {
    const btn = document.querySelector(".form .actions button.primary");
    if (!btn) throw new Error("Save button not found");
    btn.click();
    btn.click();
  });
  await page.locator(".form").waitFor({ state: "detached" });
  await page.locator(".detail").getByText("Edited once").waitFor();

  const afterEdit = await uiApi("sync", { rev: 0 });
  const editEvents = afterEdit.events.filter((e) => e.id === createdCards[0].id);
  assert.equal(
    editEvents.length,
    2,
    `Expected 2 total events (create + 1 edit), got ${editEvents.length}`,
  );

  assert.deepEqual(pageErrors, [], `Unexpected page errors: ${pageErrors.join("; ")}`);
} finally {
  await browser.close();
  try {
    await uiApi("shutdown");
  } catch {}
  cleanup();
}
