import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StdioClientTransport } from "@modelcontextprotocol/sdk/client/stdio.js";
import { chromium } from "playwright-core";
import { execFileSync } from "node:child_process";
import {
  readFileSync,
  mkdtempSync,
  mkdirSync,
  writeFileSync,
  readdirSync,
  renameSync,
  rmSync,
  existsSync,
} from "node:fs";
import { setTimeout as sleep } from "node:timers/promises";
import sharp from "sharp";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { randomUUID } from "node:crypto";
import assert from "node:assert/strict";
const sandbox = mkdtempSync(join(tmpdir(), "Storage тест "));
const home = join(sandbox, "library");
const env = { ...process.env, STORAGE_HOME: home, STORAGE_IDLE_MS: "15000" };
const cli = (...args) =>
  JSON.parse(
    execFileSync(process.execPath, ["core/storage.mjs", ...args], {
      env,
      encoding: "utf8",
    }),
  );
const req = randomUUID();
function pdfWithText(text) {
  const stream = `BT /F1 20 Tf 30 100 Td (${text}) Tj ET`;
  const objects = [
    "<< /Type /Catalog /Pages 2 0 R >>",
    "<< /Type /Pages /Count 1 /Kids [3 0 R] >>",
    "<< /Type /Page /Parent 2 0 R /MediaBox [0 0 200 200] /Resources << /Font << /F1 4 0 R >> >> /Contents 5 0 R >>",
    "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>",
    `<< /Length ${stream.length} >>\nstream\n${stream}\nendstream`,
  ];
  let pdf = "%PDF-1.4\n";
  const offsets = objects.map((object, index) => {
    const offset = pdf.length;
    pdf += `${index + 1} 0 obj\n${object}\nendobj\n`;
    return String(offset).padStart(10, "0");
  });
  const xref = pdf.length;
  pdf += `xref\n0 6\n0000000000 65535 f \n${offsets.map((offset) => offset + " 00000 n ").join("\n")}\ntrailer\n<< /Size 6 /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`;
  return Buffer.from(pdf, "ascii");
}
const create = () =>
  cli(
    "add",
    "Фото кружки",
    "--task",
    "--due",
    "2027-02-01",
    "--request-id",
    req,
  );
const a = create();
assert.equal(create().id, a.id);
assert.equal(cli("search", "кружка")[0].id, a.id);
const session = JSON.parse(readFileSync(join(home, "session.json")));
assert.equal(
  (await fetch(session.origin + "/api", { method: "POST" })).status,
  403,
);
const b = await chromium.launch({ channel: "msedge" });
const agent = new Client({ name: "Storage-test", version: "1.0.0" });
try {
  const p = await b.newPage();
  const dialogs = [];
  p.on("dialog", async (dialog) => {
    dialogs.push(dialog.message());
    console.error(dialog.message());
    await dialog.dismiss();
  });
  p.setDefaultTimeout(6000);
  p.on("pageerror", (e) => console.error(e));
  await p.goto(session.origin + "/#" + session.key);
  await p.getByPlaceholder("Search", { exact: true }).fill("кружка");
  await p.locator(".entry").getByText("Фото кружки", { exact: true }).waitFor();
  await p.getByPlaceholder("Search", { exact: true }).fill("");
  await p.locator(".entry").click();
  await p.getByText("Edit", { exact: true }).click();
  await p.locator("textarea").fill("Сохранить черновик");
  await agent.connect(
    new StdioClientTransport({
      command: process.execPath,
      args: ["core/storage.mjs", "mcp"],
      env,
    }),
  );
  const invoke = async (name, args) => {
    const result = await agent.callTool({
      name: "storage_" + name,
      arguments: args,
    });
    assert.ok(!result.isError, result.content[0].text);
    return JSON.parse(result.content[0].text);
  };
  assert.equal((await agent.listTools()).tools.length, 4);
  const m = await invoke("add", {
    name: "Another card",
    model: "Sample model",
  });
  assert.equal((await invoke("read", { id: m.id })).model, "Sample model");
  await p.locator(".entry").getByText("Another card").waitFor();
  await p.getByText("Save", { exact: true }).click();
  await p.locator(".detail").getByText("Сохранить черновик").waitFor();
  assert.equal((await invoke("read", { id: a.id })).body, "Сохранить черновик");
  await p.locator("nav button").filter({ hasText: "Activity" }).click();
  await p.getByText("Undo", { exact: true }).click();
  await p.getByText("Undo", { exact: true }).waitFor({ state: "detached" });
  assert.equal(cli("read", a.id).body, "");
  await p.getByTitle("New folder").click();
  await p.getByPlaceholder("Title").fill("Проект");
  await p.getByText("Save", { exact: true }).click();
  await p.getByRole("heading", { name: "Проект" }).waitFor();
  const folder = cli("folders")[0].id;
  cli("add", "Запись", "--folder", folder);
  await p.locator(".entry").getByText("Запись").waitFor();
  const requestOp = (op, arg = {}, key = session.key) =>
    fetch(session.origin + "/api", {
      method: "POST",
      headers: { Authorization: "Bearer " + key },
      body: JSON.stringify({ op, arg }),
    });
  const ui = async (op, arg) => {
    const response = await requestOp(op, arg);
    assert.equal(
      response.status,
      200,
      response.ok ? undefined : await response.text(),
    );
    return response.json();
  };
  const createFolder = async (name, parent = null) => {
    const row = [randomUUID(), name, parent];
    await ui("folder", { row, rev: (await ui("sync")).rev });
    return row;
  };
  const rejectDeletion = async (row, reason, options = {}) => {
    const before = await ui("sync");
    const response = await requestOp(
      "deleteFolder",
      { row, rev: options.rev ?? before.rev },
      options.key,
    );
    assert.equal(response.status, 400);
    assert.match(await response.text(), reason);
    assert.deepEqual(await ui("sync"), before);
  };
  const shortcuts = {
    commands: "KeyK",
    search: "Shift+KeyF",
    newCard: "KeyN",
    sidebar: "KeyB",
    settings: "Comma",
    expandQuick: "Enter",
    saveEditor: "Enter",
  };
  assert.equal(
    (await requestOp("shortcuts", { shortcuts }, session.agentKey)).status,
    400,
  );
  assert.equal(
    (
      await requestOp("shortcuts", {
        shortcuts: { ...shortcuts, search: "KeyK" },
      })
    ).status,
    400,
  );
  await ui("shortcuts", { shortcuts });
  assert.deepEqual((await ui("sync")).shortcuts, shortcuts);
  await rejectDeletion([folder, "Проект", null], /Move cards and subfolders/);
  const parent = await createFolder("Deletion parent");
  const child = await createFolder("Deletion child", parent[0]);
  await rejectDeletion(parent, /Move cards and subfolders/);
  const revBeforeRename = (await ui("sync")).rev;
  const renamed = [child[0], "Renamed child", parent[0]];
  await ui("updateFolder", {
    row: renamed,
    before: child.slice(1),
    rev: revBeforeRename,
  });
  await rejectDeletion(child, /Refresh the folder list/);
  await rejectDeletion(renamed, /Access denied/, { key: session.agentKey });
  await p
    .locator("nav .folder")
    .getByText("Renamed child")
    .click({ button: "right" });
  await p.getByRole("menuitem", { name: "Delete folder" }).click();
  const deletion = p.getByRole("dialog", { name: "Delete folder" });
  const revBeforeCapture = (await ui("sync")).rev;
  const captured = cli("add", "Late capture", "--folder", child[0]);
  await rejectDeletion(renamed, /Refresh the folder list/, {
    rev: revBeforeCapture,
  });
  await rejectDeletion(renamed, /Move cards and subfolders/);
  await deletion
    .getByRole("alert")
    .getByText("Move cards and subfolders first.")
    .waitFor();
  await deletion.getByRole("button", { name: "Cancel" }).click();
  const beforeRemoval = await ui("sync");
  await ui("remove", { item: { id: captured.id }, rev: beforeRemoval.rev });
  await p.locator("nav .folder").getByText("Renamed child").click();
  const beforeDeletion = await ui("sync");
  const deleted = await ui("deleteFolder", {
    row: renamed,
    rev: beforeDeletion.rev,
    delta: true,
  });
  assert.equal(deleted.rev, beforeDeletion.rev + 1);
  assert.deepEqual(deleted.changedIds, []);
  assert.equal(deleted.events[0].action, 51);
  assert.equal(deleted.events[0].folderEvent, true);
  assert.equal(deleted.undo, null);
  await p.getByRole("heading", { name: "Deletion parent" }).waitFor();
  await p.locator("nav button").filter({ hasText: "Activity" }).click();
  const event = p.locator(".event").filter({ hasText: "Late capture" }).first();
  await event.getByText("Recover copy", { exact: true }).click();
  await p.locator(".surface .choice").getByText("Inbox").waitFor();
  await p
    .getByRole("status")
    .getByText(/original folder was deleted/)
    .waitFor();
  await p.getByText("Cancel", { exact: true }).click();
  await p.locator("nav .folder").getByText("Проект").click();
  const batchFolder = await createFolder("Batch destination");
  const batchA = cli("add", "Batch note");
  const batchB = cli("add", "Batch task", "--task", "--due", "2027-02-03");
  const batchBefore = await ui("sync");
  const batchCards = [batchA, batchB].map(({ id }) => ({
    id,
    rev: batchBefore.rev,
  }));
  const batch = { folder: batchFolder[0], cards: batchCards };
  const rejectMove = async (args, reason, key) => {
    const before = await ui("sync");
    const response = await requestOp("moveCards", args, key);
    assert.equal(response.status, 400);
    assert.match(await response.text(), reason);
    assert.deepEqual(await ui("sync"), before);
  };
  await rejectMove(batch, /Access denied/, session.agentKey);
  await rejectMove({ ...batch, folder: randomUUID() }, /no longer exists/);
  await rejectMove(
    { ...batch, cards: [batchCards[0], batchCards[0]] },
    /Selection changed/,
  );
  await rejectMove(
    {
      ...batch,
      cards: [batchCards[0], { id: randomUUID(), rev: batchBefore.rev }],
    },
    /Selection changed/,
  );
  const edited = batchBefore.items.find(({ id }) => id === batchB.id);
  await ui("put", {
    item: { ...edited, body: "Concurrent edit" },
    rev: batchBefore.rev,
  });
  await rejectMove(batch, /Selection changed/);
  const afterEdit = await ui("sync");
  cli("add", "Unrelated to the batch");
  const beforeMove = await ui("sync");
  const moved = await ui("moveCards", {
    ...batch,
    cards: [batchCards[0], { id: batchB.id, rev: afterEdit.rev }],
    rev: beforeMove.rev,
    delta: true,
  });
  assert.deepEqual(new Set(moved.changedIds), new Set([batchA.id, batchB.id]));
  assert.ok(moved.items.every((card) => card.folder === batchFolder[0]));
  assert.equal(
    moved.items.find(({ id }) => id === batchB.id).body,
    "Concurrent edit",
  );
  assert.equal(moved.items.find(({ id }) => id === batchB.id).due, edited.due);
  assert.equal(moved.rev, beforeMove.rev + 2);
  assert.ok(
    moved.events
      .slice(0, 2)
      .every(({ batchMove, recoverable }) => batchMove && recoverable),
  );
  assert.equal(moved.undo, null);
  assert.equal((await requestOp("undo", { rev: moved.rev })).status, 400);
  assert.equal((await invoke("search", { query: "Another" }))[0].id, m.id);
  const bytes = await sharp({
    create: { width: 800, height: 600, channels: 3, background: "red" },
  })
    .png()
    .toBuffer();
  const file = join(home, "образец.png");
  writeFileSync(file, bytes);
  const retry = randomUUID();
  const upload = () =>
    cli(
      "import",
      file,
      "--group",
      "Import test",
      "--folder",
      folder,
      "--context",
      "Test photos",
      "--request-id",
      retry,
    );
  const imported = upload();
  assert.equal(upload().id, imported.id);
  await p.locator(".entry").filter({ hasText: "Import test" }).click();
  await p.locator(".detail img").waitFor();
  const gallery = p.getByRole("dialog", { name: "Attachment gallery" });
  const singleImage = p.getByRole("button", {
    name: "Open image “образец.png”",
  });
  await singleImage.press("Enter");
  await gallery.getByRole("img", { name: "образец.png" }).waitFor();
  assert.equal(
    await gallery.getByRole("button", { name: "Next image" }).count(),
    0,
  );
  await p.keyboard.press("Escape");
  await gallery.waitFor({ state: "detached" });
  assert.ok(
    await singleImage.evaluate((button) => document.activeElement === button),
  );
  const download = p.waitForEvent("download");
  await p.getByTitle("Download").click();
  assert.deepEqual(readFileSync(await (await download).path()), bytes);
  await p.getByText("New", { exact: true }).click();
  await p
    .locator("input[type=file]")
    .setInputFiles({ name: "copy.png", mimeType: "image/png", buffer: bytes });
  await p.getByText("Save", { exact: true }).click();
  await p.locator(".detail h2").getByText("copy.png").waitFor();
  assert.equal(
    readdirSync(join(home, "objects"), {
      recursive: true,
      withFileTypes: true,
    }).filter((x) => x.isFile()).length,
    1,
  );
  await p.locator("nav button").filter({ hasText: "Activity" }).click();
  await p.getByText("Undo", { exact: true }).click();
  await p.getByText("Undo", { exact: true }).waitFor({ state: "detached" });
  assert.deepEqual(cli("read", imported.id).files, ["образец.png"]);
  assert.deepEqual(readFileSync(file), bytes);
  await p.getByText("Recover copy", { exact: true }).first().click();
  assert.equal(await p.getByPlaceholder("Title").inputValue(), "copy.png");
  await p.getByPlaceholder("Title").fill("Recovered asset");
  await p.getByText("Save", { exact: true }).click();
  await p.locator(".detail img").waitFor();
  assert.equal(cli("search", "Recovered asset").length, 1);
  await p.locator("nav button").filter({ hasText: "Inbox" }).click();
  await p.locator("article").evaluate((el) => {
    const dataTransfer = new DataTransfer();
    dataTransfer.items.add(new File(["drag test"], "from-drop.txt"));
    el.dispatchEvent(
      new DragEvent("drop", { dataTransfer, bubbles: true, cancelable: true }),
    );
  });
  assert.equal(await p.getByPlaceholder("Title").inputValue(), "from-drop.txt");
  await p.getByText("Cancel", { exact: true }).click();
  const big = join(home, "large.bin");
  writeFileSync(big, Buffer.alloc(6 * 1024 * 1024, 87));
  const bundle = cli("import", big, file, "--group", "Bundle");
  assert.equal(bundle.files, 2);
  assert.equal(cli("search", "large.bin")[0].id, bundle.id);
  await p.getByText("New", { exact: true }).click();
  await p.locator("input[type=file]").setInputFiles(big);
  await p.getByText("Save", { exact: true }).click();
  await p.locator(".detail h2").getByText("large.bin").waitFor();
  assert.equal(cli("search", "large.bin").length, 2);
  assert.deepEqual(readdirSync(join(home, "staging")), []);
  const largeImage = join(home, "gallery-wide.png");
  writeFileSync(
    largeImage,
    await sharp({
      create: { width: 1440, height: 960, channels: 3, background: "blue" },
    })
      .png()
      .toBuffer(),
  );
  const galleryNotes = join(home, "gallery-notes.txt");
  writeFileSync(galleryNotes, "Notes between two images.");
  const mixed = cli(
    "import",
    file,
    galleryNotes,
    largeImage,
    "--group",
    "Gallery mixed",
  );
  await p.locator(".entry").filter({ hasText: "Gallery mixed" }).click();
  const notes = p
    .locator(".attachment")
    .filter({ hasText: "gallery-notes.txt" });
  await notes.getByTitle("Download").waitFor();
  assert.equal(await notes.locator("button.attachmentPreview").count(), 0);
  await p.evaluate(() => {
    window.galleryRevoked = [];
    const revoke = URL.revokeObjectURL;
    URL.revokeObjectURL = (url) => {
      window.galleryRevoked.push(url);
      revoke(url);
    };
  });
  const firstImage = p.getByRole("button", {
    name: "Open image “образец.png”",
  });
  await firstImage.click();
  const original = gallery.getByRole("img", { name: "образец.png" });
  await original.waitFor();
  const firstUrl = await original.getAttribute("src");
  await gallery.getByText("1 / 2", { exact: true }).waitFor();
  assert.equal(
    await gallery
      .getByRole("button", { name: "Previous image" })
      .getAttribute("aria-disabled"),
    "true",
  );
  await p.keyboard.press("ArrowRight");
  await gallery.getByText("2 / 2", { exact: true }).waitFor();
  const wide = gallery.getByRole("img", { name: "gallery-wide.png" });
  await wide.waitFor();
  await p.waitForFunction(
    () => document.querySelector(".galleryStage img").naturalWidth === 1440,
  );
  await p.waitForFunction(
    (url) => window.galleryRevoked.includes(url),
    firstUrl,
  );
  const secondUrl = await wide.getAttribute("src");
  assert.equal(
    await gallery
      .getByRole("button", { name: "Next image" })
      .getAttribute("aria-disabled"),
    "true",
  );
  await p.keyboard.press("ArrowLeft");
  await gallery.getByText("1 / 2", { exact: true }).waitFor();
  await p.waitForFunction(
    (url) => window.galleryRevoked.includes(url),
    secondUrl,
  );
  await gallery.getByRole("button", { name: "Next image" }).click();
  await wide.waitFor();
  const lastUrl = await wide.getAttribute("src");
  await gallery.getByRole("button", { name: "Close gallery" }).click();
  await gallery.waitFor({ state: "detached" });
  await p.waitForFunction(
    (url) => window.galleryRevoked.includes(url),
    lastUrl,
  );
  assert.ok(
    await firstImage.evaluate((button) => document.activeElement === button),
  );
  const inbox = join(home, "Inbox");
  const capture = join(inbox, "Snapshot.png");
  writeFileSync(capture, bytes);
  writeFileSync(join(inbox, "Skip.tmp"), bytes);
  await p.locator("nav button").filter({ hasText: "Inbox" }).click();
  await p
    .locator(".entry")
    .getByText("Snapshot.png")
    .waitFor({ timeout: 10000 });
  assert.equal(cli("search", "Snapshot.png").length, 1);
  assert.equal(cli("search", "Skip.tmp").length, 0);
  assert.deepEqual(readFileSync(capture), bytes);
  await p.getByText("Settings", { exact: true }).click();
  await p.getByRole("combobox", { name: "Language" }).click();
  await p.getByRole("option", { name: "Русский" }).click();
  await p.getByText("Язык", { exact: false }).waitFor();
  await p.evaluate(() => localStorage.clear());
  await p.reload();
  await p.getByText("Настройки", { exact: true }).waitFor();
  await p.getByText("Календарь", { exact: true }).click();
  await p.getByTitle("Следующий месяц").click();
  const chosen = await p
    .locator(".monthDays [aria-pressed=true]")
    .getAttribute("data-day");
  await p.getByText("Создать", { exact: true }).click();
  assert.equal(
    await p.locator(".dateTrigger").first().getAttribute("data-value"),
    chosen,
  );
  await p.getByPlaceholder("Название").fill("Проверить даты");
  await p.locator(".dateTrigger").last().click();
  await p.locator(".dateMenu").getByText("Завтра", { exact: true }).click();
  await p.getByLabel("Время", { exact: true }).fill("16:45");
  await p.getByText("Применить", { exact: true }).click();
  const expectedReminder = (
    await p.locator(".dateTrigger").last().getAttribute("data-value")
  ).slice(0, 10);
  await p.getByText("Добавить шаг").click();
  await p.getByPlaceholder("Шаг", { exact: true }).fill("Просмотреть отчёт");
  await p.getByText("Сохранить", { exact: true }).click();
  await p.locator(".detail h2").getByText("Проверить даты").waitFor();
  const dates = cli("read", cli("search", "Проверить даты")[0].id);
  assert.equal(dates.due, chosen);
  assert.equal(dates.steps[0].name, "Просмотреть отчёт");
  await p.getByRole("checkbox", { name: "Просмотреть отчёт" }).click();
  await p.locator(".steps input:checked").waitFor();
  assert.ok(cli("read", dates.id).steps[0].done);
  assert.equal(new Date(dates.remind).getHours(), 16);
  await p.screenshot({ path: join(tmpdir(), "storage-calendar.png") });
  await p.getByTitle("Напоминания", { exact: true }).click();
  await p.locator(".agenda strong").getByText("Проверить даты").click();
  assert.equal(
    await p.locator(".monthDays [aria-pressed=true]").getAttribute("data-day"),
    expectedReminder,
  );
  await p.getByText("Настройки", { exact: true }).click();
  await p.getByText("Вид", { exact: true }).click();
  await p.getByRole("switch", { name: "Компактные строки" }).click();
  await p.locator("main.compact").waitFor();
  await p.keyboard.press("Escape");
  await p.getByPlaceholder("Поиск", { exact: true }).fill("отчёт");
  await p.getByTitle("Сохранить поиск").click();
  await p.locator("nav").getByText("отчёт", { exact: true }).waitFor();
  await p.reload();
  await p.locator("main.compact").waitFor();
  await p.locator("nav").getByText("отчёт", { exact: true }).click();
  await p.locator(".entry").getByText("Проверить даты").waitFor();
  await p.locator("nav").getByTitle("Убрать поиск").click();
  await p
    .locator("nav")
    .getByText("отчёт", { exact: true })
    .waitFor({ state: "detached" });
  const planned = await invoke("add", {
    kind: "task",
    name: "MCP reminder",
    remind: "2099-03-10T18:30:00+02:00",
  });
  assert.equal(cli("read", planned.id).remind, "2099-03-10T16:30:00.000Z");
  const cliTask = cli(
    "add",
    "CLI reminder",
    "--task",
    "--remind",
    "2099-01-01T12:00",
    "--step",
    "First",
    "--step",
    "Second",
  );
  assert.equal(cli("read", cliTask.id).steps.length, 2);
  assert.equal(new Date(cli("read", cliTask.id).remind).getHours(), 12);
  const orphan = await fetch(session.origin + "/objects", {
    method: "PUT",
    headers: { Authorization: "Bearer " + session.agentKey },
    body: "uncommitted object",
  });
  assert.ok(orphan.ok);
  const orphanHash = (await orphan.json()).hash;
  const check = cli("check");
  assert.ok(check.unreferenced.includes(orphanHash));
  assert.equal(
    readFileSync(
      join(home, "objects", orphanHash.slice(0, 2), orphanHash),
      "utf8",
    ),
    "uncommitted object",
  );
  assert.equal(check.referenced, 4);
  assert.deepEqual(check.corrupt, []);
  assert.deepEqual(check.missing, []);
  assert.ok(check.unreferenced.length > 0);
  const dest = home + "-backup",
    recovered = home + "-restored";
  assert.equal(cli("backup", dest).objects, 4);
  assert.equal(cli("restore", dest, recovered).objects, 4);
  const restored = await (
    await import("./dist/library.mjs")
  ).library(recovered);
  try {
    assert.deepEqual((await restored.run("read", { id: bundle.id })).files, [
      "large.bin",
      "образец.png",
    ]);
    assert.deepEqual((await restored.run("read", { id: mixed.id })).files, [
      "образец.png",
      "gallery-notes.txt",
      "gallery-wide.png",
    ]);
    const { rev, shortcuts: restoredShortcuts } = await restored.run("sync");
    assert.deepEqual(restoredShortcuts, shortcuts);
    await restored.run("add", { name: "New after restore" });
    assert.equal((await restored.run("sync")).rev, rev + 1);
  } finally {
    await restored.close();
  }
  const { restore } = await import("./dist/backup.mjs");
  await assert.rejects(restore(dest, recovered), /Destination exists/);
  const objectDir = join(
    dest,
    "objects",
    readdirSync(join(dest, "objects"))[0],
  );
  writeFileSync(join(objectDir, readdirSync(objectDir)[0]), "modified");
  await assert.rejects(
    restore(dest, recovered + "-broken-object"),
    /Object checksum mismatch/,
  );
  assert.equal(
    readdirSync(sandbox).some((name) => name.startsWith(".storage-partial-")),
    false,
  );
  writeFileSync(join(dest, "library.json"), "modified");
  await assert.rejects(
    restore(dest, recovered + "-corrupt"),
    /checksum mismatch/,
  );
  const indexFixtures = join(sandbox, "index-fixtures");
  mkdirSync(join(indexFixtures, "word"), { recursive: true });
  const textFile = join(indexFixtures, "plain.txt");
  const markdownFile = join(indexFixtures, "notes.md");
  const pdfFile = join(indexFixtures, "reference.pdf");
  const docxFile = join(indexFixtures, "letter.docx");
  writeFileSync(textFile, Buffer.from("\ufeffархивными договорами", "utf16le"));
  writeFileSync(markdownFile, "# Zebrafish observations");
  writeFileSync(pdfFile, pdfWithText("Albatross instrumentation"));
  writeFileSync(
    join(indexFixtures, "word", "document.xml"),
    '<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body><w:p><w:r><w:t>квантовыми спектрами</w:t></w:r></w:p></w:body></w:document>',
  );
  const docxZip = join(indexFixtures, "letter.zip");
  execFileSync("tar.exe", [
    "-a",
    "-cf",
    docxZip,
    "-C",
    indexFixtures,
    "word/document.xml",
  ]);
  renameSync(docxZip, docxFile);
  const searchBox = p.getByPlaceholder("Поиск", { exact: true });
  await searchBox.fill("квантовый");
  const artifacts = cli(
    "import",
    textFile,
    markdownFile,
    pdfFile,
    docxFile,
    "--group",
    "Indexed attachments",
  );
  const indexedEntry = p
    .locator(".entry")
    .getByText("Indexed attachments", { exact: true });
  await indexedEntry.waitFor({ timeout: 12000 });
  for (const query of ["договор", "zebrafish", "albatross", "квантовый"]) {
    await searchBox.fill(query);
    await indexedEntry.waitFor({ timeout: 12000 });
    const found = await ui("search", { query });
    assert.ok(
      found.some(({ id }) => id === artifacts.id),
      query,
    );
    assert.deepEqual(Object.keys(found[0]).sort(), [
      "due",
      "folder",
      "id",
      "kind",
      "name",
    ]);
  }
  const indexedSnapshot = await ui("sync");
  const indexed = indexedSnapshot.items.find(({ id }) => id === artifacts.id);
  await ui("put", {
    item: { ...indexed, name: "Renamed attachments" },
    rev: indexedSnapshot.rev,
  });
  const renamedEntry = p
    .locator(".entry")
    .getByText("Renamed attachments", { exact: true });
  await renamedEntry.waitFor();
  const renamedSnapshot = await ui("sync");
  assert.equal(renamedSnapshot.indexRev, indexedSnapshot.indexRev);
  await ui("put", {
    item: { ...indexed, files: [] },
    rev: renamedSnapshot.rev,
  });
  await renamedEntry.waitFor({ state: "detached" });
  assert.ok(
    !(await ui("search", { query: "квантовый" })).some(
      ({ id }) => id === artifacts.id,
    ),
  );
  const copied = cli("import", docxFile, "--group", "Reused attachment");
  assert.equal((await ui("search", { query: "квантовый" }))[0].id, copied.id);
  assert.equal((await ui("sync")).indexRev, indexedSnapshot.indexRev);
  const filterParent = await createFolder("Filter parent");
  const filterChild = await createFolder("Filter child", filterParent[0]);
  const scoped = cli(
    "import",
    docxFile,
    "--group",
    "Scoped document",
    "--folder",
    filterChild[0],
    "--context",
    "Search filter fixture",
  );
  const now = new Date();
  const today = new Date(now.getTime() - now.getTimezoneOffset() * 60_000)
    .toISOString()
    .slice(0, 10);
  const filters = {
    folder: filterParent[0],
    from: today,
    to: today,
    fileType: "docx",
    author: "CLI",
  };
  const request = { query: "квантовый", limit: 1, kind: 33, filters };
  assert.deepEqual(
    (await ui("searchCards", request)).map(({ id }) => id),
    [scoped.id],
  );
  assert.deepEqual(
    (await ui("searchCards", { ...request, query: "" })).map(({ id }) => id),
    [scoped.id],
  );
  for (const exclusion of [
    { folder: "inbox", author: "MCP" },
    { folder: filterChild[0], fileType: "pdf" },
    { author: "You" },
    { from: undefined, to: "2000-01-01" },
  ]) {
    assert.deepEqual(
      await ui("searchCards", {
        ...request,
        filters: { ...filters, ...exclusion },
      }),
      [],
    );
  }
  assert.deepEqual(await ui("searchCards", { ...request, kind: 31 }), []);
  assert.equal(
    (await requestOp("searchCards", request, session.agentKey)).status,
    400,
  );
  assert.equal(
    (
      await requestOp("searchCards", {
        ...request,
        filters: { from: "2030-01-01", to: "2020-01-01" },
      })
    ).status,
    400,
  );

  await searchBox.fill("");
  await p.getByTitle("Фильтры поиска", { exact: true }).click();
  const filterPanel = p.getByRole("region", {
    name: "Фильтры поиска",
    exact: true,
  });
  await filterPanel.getByRole("combobox", { name: "Папка и подпапки" }).click();
  await p.getByRole("option", { name: "Filter parent", exact: true }).click();
  await filterPanel.getByRole("combobox", { name: "Тип вложения" }).click();
  await p.getByRole("option", { name: ".docx", exact: true }).click();
  await filterPanel.getByRole("combobox", { name: "Кто создал" }).click();
  await p.getByRole("option", { name: "CLI", exact: true }).click();
  await filterPanel.getByLabel("Изменено с", { exact: true }).fill(today);
  await filterPanel.getByLabel("Изменено по", { exact: true }).fill(today);
  const scopedEntry = p
    .locator(".entry")
    .getByText("Scoped document", { exact: true });
  await scopedEntry.waitFor();
  assert.equal(await p.locator(".entry").count(), 1);
  await p.getByTitle("Сохранить поиск", { exact: true }).click();
  await p
    .locator("nav .folder")
    .getByText(/Filter parent.*[.]docx/)
    .waitFor();
  await p.reload();
  await searchBox.waitFor();
  await p.keyboard.press("Control+k");
  await p
    .getByRole("combobox", { name: "Команды и переходы" })
    .fill("Filter parent .docx");
  await p.getByRole("option", { name: /^Filter parent ·.*[.]docx/ }).click();
  await scopedEntry.waitFor();
  assert.equal(await p.locator(".entry").count(), 1);
  assert.equal(
    await filterPanel.getByLabel("Изменено по", { exact: true }).inputValue(),
    today,
  );
  await p.keyboard.press("Control+k");
  await p
    .getByRole("combobox", { name: "Команды и переходы" })
    .fill("квантовый");
  await p
    .getByRole("option", { name: "Искать в библиотеке «квантовый»" })
    .click();
  await scopedEntry.waitFor();
  assert.equal(await searchBox.inputValue(), "квантовый");
  await filterPanel
    .getByRole("button", { name: "Сбросить фильтры", exact: true })
    .click();
  await p
    .locator(".entry")
    .getByText("Reused attachment", { exact: true })
    .waitFor();
  assert.deepEqual(dialogs, []);
  console.log(
    "Local CLI, PostgreSQL, MCP, UI sync, undo, language and folders passed",
  );
} finally {
  await agent.close();
  await b.close();
  execFileSync(process.execPath, ["core/storage.mjs", "stop"], { env });
  assert.equal(existsSync(join(home, "session.json")), false);
  if (!existsSync(join(home, "session.json")))
    rmSync(sandbox, { recursive: true, maxRetries: 3 });
}
