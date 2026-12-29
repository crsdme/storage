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
  await p.locator(".form .notionEditorWrap .ProseMirror").click();
  await p.locator(".form .notionEditorWrap .ProseMirror").fill("Сохранить черновик");
  await agent.connect(
    new StdioClientTransport({
      command: process.execPath,
      args: ["core/storage.mjs", "mcp"],
      env: { ...env, STORAGE_WORKSPACE: sandbox },
    }),
  );
  const invoke = async (name, args) => {
    const result = await agent.callTool({
      name: "storage_" + name,
      arguments: args,
    });
    assert.ok(!result.isError, result.content[0].text);
    assert.ok(Buffer.byteLength(result.content[0].text) <= 4096);
    return JSON.parse(result.content[0].text);
  };
  assert.equal((await agent.listTools()).tools.length, 13);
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
  await p.getByTitle("New list").click();
  await p.getByPlaceholder("Title").fill("Проект");
  const projectNotes = "План проекта\nРешение — хранить исходники локально.";
  await p.getByLabel("List notes").fill(projectNotes);
  await p.getByText("Save", { exact: true }).click();
  await p.getByRole("heading", { name: "Проект" }).waitFor();
  await p.locator(".listNotesToggle").click();
  assert.equal(await p.locator(".listNotesToggle span").textContent(), projectNotes);
  assert.equal("notes" in cli("folders")[0], false);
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
  const noted = await createFolder("Notes fixture");
  const updateNotes = async (beforeNotes, notes) => ({
    row: noted,
    before: noted.slice(1),
    beforeNotes,
    notes,
    rev: (await ui("sync")).rev,
  });
  await ui("updateFolder", {
    ...(await updateNotes("", "First")),
    favorite: true,
  });
  await rejectDeletion(noted, /Clear folder notes/);
  assert.equal(
    (await requestOp("updateFolder", await updateNotes("", "Stale"))).status,
    400,
  );
  const movedNotes = await ui("updateFolder", {
    row: [noted[0], noted[1], folder],
    before: noted.slice(1),
    rev: (await ui("sync")).rev,
  });
  assert.equal(movedNotes.folderNotes[noted[0]], "First");
  assert.ok(movedNotes.favoriteFolders.includes(noted[0]));
  assert.equal(
    "favorite" in cli("folders").find((f) => f.id === noted[0]),
    false,
  );
  await ui("updateFolder", {
    ...(await updateNotes("First", "")),
    before: [noted[1], folder],
  });
  const removedFavorite = await ui("deleteFolder", {
    row: noted,
    rev: (await ui("sync")).rev,
  });
  assert.ok(!removedFavorite.favoriteFolders.includes(noted[0]));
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
  await p.getByRole("menuitem", { name: "Delete list" }).click();
  const deletion = p.getByRole("dialog", { name: "Delete list" });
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
  const trashEntry = (await ui("trash")).find((row) => row.id === captured.id);
  assert.equal((await requestOp("trash", {}, session.agentKey)).status, 400);
  assert.equal(
    (
      await requestOp(
        "transferLibrary",
        { dest: join(sandbox, "denied") },
        session.agentKey,
      )
    ).status,
    400,
  );
  const restoreRequest = { seq: trashEntry.seq, rev: deleted.rev };
  assert.equal(
    (await requestOp("restoreCard", restoreRequest, session.agentKey)).status,
    400,
  );
  const restoredCard = await ui("restoreCard", restoreRequest);
  assert.equal(
    restoredCard.items.find((row) => row.id === captured.id).folder,
    "inbox",
  );
  assert.equal(
    (
      await requestOp("restoreCard", {
        ...restoreRequest,
        rev: restoredCard.rev,
      })
    ).status,
    400,
  );
  const reversed = await ui("undo", { rev: restoredCard.rev });
  assert.ok((await ui("trash")).some((row) => row.id === captured.id));
  assert.equal(
    (await requestOp("restoreCard", { ...restoreRequest, rev: reversed.rev }))
      .status,
    400,
  );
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
  assert.equal(
    (await requestOp("removeCards", { cards: batchCards })).status,
    400,
  );
  assert.equal(
    (await requestOp("removeCards", { cards: batchCards }, session.agentKey))
      .status,
    400,
  );
  assert.ok((await ui("sync")).items.some((card) => card.id === batchA.id));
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
  const source = moved.items.find((card) => card.id === batchA.id);
  const target = moved.items.find((card) => card.id === batchB.id);
  assert.equal(
    (
      await requestOp("put", {
        rev: moved.rev,
        item: { ...source, color: "invalid" },
      })
    ).status,
    400,
  );
  for (const tags of [["x".repeat(65)], ["a,b"], [null]]) {
    assert.equal(
      (await requestOp("put", { rev: moved.rev, item: { ...source, tags } }))
        .status,
      400,
    );
  }
  for (const linkedIds of [
    [source.id],
    [target.id, target.id],
    [randomUUID()],
  ]) {
    assert.equal(
      (
        await requestOp("put", {
          rev: moved.rev,
          item: { ...source, linkedIds },
        })
      ).status,
      400,
    );
  }
  const linked = await ui("put", {
    rev: moved.rev,
    item: { ...source, linkedIds: [target.id] },
  });
  assert.deepEqual(
    linked.items.find((card) => card.id === source.id).linkedIds,
    [target.id],
  );
  assert.equal("linkedIds" in cli("read", source.id), false);
  const removedTarget = await ui("remove", { rev: linked.rev, item: target });
  const restoredTarget = await ui("undo", { rev: removedTarget.rev });
  assert.deepEqual(
    restoredTarget.items.find((card) => card.id === source.id).linkedIds,
    [target.id],
  );
  assert.equal((await invoke("search", { query: "Another" }))[0].id, m.id);
  const operationId = randomUUID();
  const createEntry = {
    name: "Review first",
    operationId,
    requestId: randomUUID(),
    body: "Original version",
  };
  const firstEntry = await invoke("add", createEntry);
  assert.equal((await invoke("add", createEntry)).id, firstEntry.id);
  const secondEntry = await invoke("add", {
    name: "Review second",
    operationId,
    model: "Test model",
    body: "[Source](t3-thread://v2/local/demo)",
  });
  const grouped = await ui("sync");
  const seq = grouped.rev;
  assert.equal(grouped.undo, null);
  for (const op of ["operation", "versions", "undoOperation"])
    assert.equal(
      (await requestOp(op, { seq, count: 2 }, session.agentKey)).status,
      400,
    );
  await p.locator("nav button").filter({ hasText: "Activity" }).click();
  const reviewRow = p.locator(".event").filter({ hasText: "Review second" });
  await reviewRow.getByText("Operation", { exact: true }).click();
  const review = p.getByRole("dialog", { name: "Review operation" });
  await review.getByText("Copy T3 thread link").waitFor();
  assert.equal(await review.locator("option").count(), 2);
  await review.locator("select").selectOption({ index: 1 });
  await review.getByText("Original version").waitFor();
  await p.keyboard.press("Escape");
  await p.locator("nav .folder").getByText("Проект").click();
  const firstVersion = grouped.items.find((item) => item.id === firstEntry.id);
  const revised = await ui("put", {
    item: { ...firstVersion, body: "Newer version" },
    rev: seq,
  });
  const history = await ui("versions", { seq: seq - 1 });
  assert.equal(history.after.body, "Original version");
  const editVersions = await ui("versions", { seq: revised.rev });
  assert.equal(editVersions.before.body, "Original version");
  assert.equal(editVersions.after.body, "Newer version");
  assert.equal(
    (await requestOp("undoOperation", { seq, count: 2 })).status,
    400,
  );
  assert.equal((await ui("sync")).rev, revised.rev);
  assert.equal(cli("read", secondEntry.id).name, "Review second");
  const cliGroup = randomUUID();
  const groupIds = ["One", "Two"].map(
    (name) => cli("add", name, "--operation-id", cliGroup).id,
  );
  const latest = (await ui("sync")).rev;
  assert.equal(
    (await requestOp("undoOperation", { seq: latest, count: 1 })).status,
    400,
  );
  const reverted = await ui("undoOperation", {
    seq: latest,
    count: 2,
    rev: latest,
    delta: true,
  });
  assert.deepEqual(new Set(reverted.changedIds), new Set(groupIds));
  assert.equal(reverted.items.length, 0);
  assert.equal(
    (await requestOp("undoOperation", { seq: latest, count: 2 })).status,
    400,
  );
  const moveAgain = await ui("moveCards", {
    folder: "inbox",
    cards: [source, target].map(({ id }) => ({ id, rev: reverted.rev })),
  });
  const returned = await ui("undoOperation", {
    seq: moveAgain.rev,
    count: 2,
    rev: moveAgain.rev,
    delta: true,
  });
  assert.equal(returned.items.length, 2);
  assert.ok(returned.items.every((card) => card.folder === batchFolder[0]));
  const deletedBatch = await ui("removeCards", {
    cards: returned.items.map(({ id }) => ({ id, rev: returned.rev })),
    rev: returned.rev,
    delta: true,
  });
  assert.equal(deletedBatch.items.length, 0);
  assert.equal(deletedBatch.changedIds.length, 2);
  assert.ok((await ui("operation", { seq: deletedBatch.rev })).canUndo);
  const restoredBatch = await ui("undoOperation", {
    seq: deletedBatch.rev,
    count: 2,
    rev: deletedBatch.rev,
    delta: true,
  });
  assert.deepEqual(
    restoredBatch.items.sort((a, b) => a.id.localeCompare(b.id)),
    returned.items.sort((a, b) => a.id.localeCompare(b.id)),
  );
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
  const [hit] = await invoke("find_files", {
    query: "образ",
    extension: ".PNG",
    folder,
  });
  assert.equal(hit.id, imported.id);
  assert.equal(hit.name, "образец.png");
  assert.deepEqual(
    await invoke("find_files", { query: "Import test", extension: "pdf" }),
    [],
  );
  const selection = { id: hit.id, name: hit.name, hash: hit.hash };
  const exportedFile = await invoke("export", selection);
  assert.ok(exportedFile.path.startsWith(join(sandbox, "Storage-")));
  assert.deepEqual(readFileSync(exportedFile.path), bytes);
  const other = await invoke("export", selection);
  assert.notEqual(other.path, exportedFile.path);
  for (const invalid of [
    { name: "../outside.png" },
    { hash: "0".repeat(64) },
    { id: a.id },
  ]) {
    assert.ok(
      (
        await agent.callTool({
          name: "storage_export",
          arguments: { ...selection, ...invalid },
        })
      ).isError,
    );
  }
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
  await ui("remove", {
    item: { id: imported.id },
    rev: (await ui("sync")).rev,
  });
  assert.ok(
    (await agent.callTool({ name: "storage_export", arguments: selection }))
      .isError,
  );
  await p.reload();
  await p.getByRole("button", { name: "Trash", exact: true }).click();
  const trash = p.locator(".trashView");
  await trash
    .locator(".trashRow")
    .filter({ hasText: "Import test" })
    .getByRole("button", { name: "Restore" })
    .click();
  await p.locator(".detail h2").getByText("Import test").waitFor();
  assert.equal(cli("read", imported.id).folder, folder);
  const recoveredFile = p.waitForEvent("download");
  await p.getByTitle("Download").click();
  assert.deepEqual(readFileSync(await (await recoveredFile).path()), bytes);
  await p.getByText("New", { exact: true }).click();
  await p
    .locator("input[type=file]")
    .setInputFiles({ name: "copy.png", mimeType: "image/png", buffer: bytes });
  await p.getByText("Save", { exact: true }).click();
  await p.locator(".detail h2").getByText("copy.png").waitFor();
  await p.locator("nav button").filter({ hasText: "Duplicates" }).click();
  const duplicates = p.locator(".entry .blurb");
  assert.equal(await duplicates.count(), 2);
  const labels = await duplicates.allTextContents();
  assert.ok(labels.some((label) => label.endsWith("образец.png")));
  assert.ok(labels.some((label) => label.endsWith("copy.png")));
  assert.match(labels[0], /^×2 · [0-9a-f]{8} · /);
  assert.equal(labels[0].slice(0, 14), labels[1].slice(0, 14));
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
  await p.locator("nav button").filter({ hasText: "Files" }).click();
  await p.getByText("By folder", { exact: true }).click();
  const filePath = p.locator(".filePath");
  const tiles = p.locator(".fileTiles");
  const binEditor = p.getByRole("textbox", { name: "File folder name" });
  async function openFolderActions() {
    await p.getByRole("button", { name: "Folder actions" }).click();
  }
  await openFolderActions();
  await p.getByRole("menuitem", { name: "New folder" }).click();
  await binEditor.fill("Print files");
  await binEditor.press("Enter");
  await filePath.getByText("Print files").waitFor();
  await filePath.getByText("My files").click();
  const binary = tiles.locator("div[data-file-key]", { hasText: "large.bin" });
  await binary.click({ button: "right" });
  await p.getByRole("menuitem", { name: "Move", exact: true }).click();
  await p.getByRole("option", { name: "Print files" }).click();
  await binary.waitFor({ state: "detached" });
  const stateWithFiles = await ui("sync");
  const organized = stateWithFiles.items.find((item) => item.id === bundle.id);
  assert.equal(organized.folder, "inbox");
  assert.equal(
    organized.files[0].container,
    stateWithFiles.fileLayout.folders[0].id,
  );
  assert.equal(organized.files[1].container, undefined);
  assert.equal(
    (await requestOp("fileLayout", { version: 0, folders: [] })).status,
    400,
  );
  assert.equal(
    (
      await requestOp(
        "fileLayout",
        { version: 1, folders: [] },
        session.agentKey,
      )
    ).status,
    400,
  );
  await tiles.locator(".fileTileFolder", { hasText: "Print files" }).click();
  await p.locator(".fileFolders input[type=file]").setInputFiles({
    name: "direct.txt",
    mimeType: "text/plain",
    buffer: Buffer.from("direct fixture"),
  });
  await tiles.getByText("direct.txt", { exact: true }).waitFor();
  await p.reload();
  await filePath.getByText("Print files").waitFor();
  await binary.waitFor();
  await tiles.getByText("direct.txt", { exact: true }).waitFor();
  await openFolderActions();
  await p.getByRole("menuitem", { name: "Rename folder" }).click();
  await binEditor.fill("Print ready");
  await binEditor.press("Enter");
  await filePath.getByText("Print ready").waitFor();
  await openFolderActions();
  await p.getByRole("menuitem", { name: "Delete folder" }).click();
  await p
    .locator(".confirmDialog")
    .getByText("Delete folder", { exact: true })
    .click();
  await filePath.getByText("Print ready").waitFor({ state: "detached" });
  await binary.waitFor();
  assert.deepEqual(cli("read", bundle.id).files, ["large.bin", "образец.png"]);
  await openFolderActions();
  await p.getByRole("menuitem", { name: "New folder" }).click();
  await binEditor.fill("Originals");
  await binEditor.press("Enter");
  await filePath.getByText("Originals").waitFor();
  await filePath.getByText("My files").click();
  await tiles
    .locator("strong")
    .getByText("large.bin", { exact: true })
    .dragTo(tiles.locator(".fileTileFolder", { hasText: "Originals" }));
  await binary.waitFor({ state: "detached" });
  const originalFolder = (await ui("sync")).fileLayout.folders[0].id;
  async function makeBin(name) {
    await openFolderActions();
    await p.getByRole("menuitem", { name: "New folder" }).click();
    await binEditor.fill(name);
    await binEditor.press("Enter");
    await p
      .locator(".filePath [aria-current]")
      .getByText(name, { exact: true })
      .waitFor();
  }
  await makeBin("Studio");
  await makeBin("Winter");
  await filePath.getByText("My files").click();
  await tiles
    .locator(".fileTileFolder", { hasText: "Originals" })
    .dragTo(tiles.locator(".fileTileFolder", { hasText: "Studio" }));
  await tiles
    .locator(".fileTileFolder", { hasText: "Originals" })
    .waitFor({ state: "detached" });
  await tiles.locator(".fileTileFolder", { hasText: "Studio" }).click();
  await openFolderActions();
  assert.equal(await p.getByRole("menuitem", { name: "Delete folder" }).count(), 0);
  await p.keyboard.press("Escape");
  await tiles.locator(".fileTileFolder", { hasText: "Originals" }).click();
  await binary.waitFor();
  await openFolderActions();
  await p.getByRole("menuitem", { name: "Rename folder" }).click();
  await p.getByRole("combobox", { name: "Parent folder" }).click();
  await p.getByRole("option", { name: "Studio / Winter" }).click();
  await binEditor.press("Enter");
  await filePath.getByText("Winter").waitFor();
  await binary.waitFor();
  const tree = (await ui("sync")).fileLayout;
  const [, studio, winter] = tree.folders;
  assert.equal(tree.folders[0].parent, winter.id);
  assert.equal(winter.parent, studio.id);
  for (const parent of [originalFolder, randomUUID()]) {
    const folders = tree.folders.map((f) =>
      f.id === studio.id ? { ...f, parent } : f,
    );
    assert.equal(
      (await requestOp("fileLayout", { ...tree, folders })).status,
      400,
    );
  }
  await filePath.getByText("My files").click();
  assert.equal(
    await tiles
      .locator(".fileTileFolder", { hasText: "Studio" })
      .getByText("1 file")
      .count(),
    1,
  );
  await makeBin("Winter");
  const savedTree = (await ui("sync")).fileLayout;
  assert.equal(savedTree.folders.length, 4);
  await p.locator("nav button").filter({ hasText: "Inbox" }).click();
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
  const secondUrl = await wide.getAttribute("src");
  assert.notEqual(secondUrl, firstUrl);
  assert.equal(
    await gallery
      .getByRole("button", { name: "Next image" })
      .getAttribute("aria-disabled"),
    "true",
  );
  await p.keyboard.press("ArrowLeft");
  await gallery.getByText("1 / 2", { exact: true }).waitFor();
  assert.ok((await original.getAttribute("src"))?.startsWith("blob:"));
  await gallery.getByRole("button", { name: "Next image" }).click();
  await wide.waitFor();
  const lastUrl = await wide.getAttribute("src");
  await gallery.getByRole("button", { name: "Close gallery" }).click();
  await gallery.waitFor({ state: "detached" });
  assert.ok(lastUrl?.startsWith("blob:"));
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
  await p.locator("aside footer").getByTitle("Settings").click();
  await p.getByRole("combobox", { name: "Language" }).click();
  await p.getByRole("option", { name: "Русский" }).click();
  await p.getByText("Язык", { exact: false }).waitFor();
  await p.evaluate(() => localStorage.clear());
  await p.reload();
  await p.locator("aside footer").getByTitle("Настройки").waitFor();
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
  await p.getByRole("listbox", { name: "Часы" }).getByRole("option", { name: "16", exact: true }).click();
  await p.getByRole("listbox", { name: "Минуты" }).getByRole("option", { name: "45", exact: true }).click();
  await p.keyboard.press("Escape");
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
  await p.locator("nav button").filter({ hasText: "Доска" }).click();
  const boardTask = p
    .locator(".boardCard")
    .filter({ hasText: "Проверить даты" });
  await boardTask.dragTo(
    p.getByRole("region", { name: "В работе", exact: true }),
  );
  await boardTask.getByText("В работе", { exact: true }).waitFor();
  const manageColumns = p.getByRole("button", { name: "Колонки доски" });
  await manageColumns.click();
  const editor = p.locator(".columnEditor");
  await editor.getByText("Добавить колонку").click();
  await editor.locator("input").fill("Проверка");
  await editor.getByText("Добавить колонку").click();
  await editor.locator("input").last().fill("Ожидание");
  await editor.getByTitle("Выше").last().click();
  await editor.getByText("Сохранить").click();
  await boardTask.dragTo(
    p.getByRole("region", { name: "Проверка", exact: true }),
  );
  await boardTask.getByText("Проверка", { exact: true }).waitFor();
  assert.equal(
    (await requestOp("boardLayout", { version: 0, columns: [] })).ok,
    false,
  );
  assert.equal(
    (
      await requestOp(
        "boardLayout",
        { version: 1, columns: [] },
        session.agentKey,
      )
    ).ok,
    false,
  );
  await p.reload();
  await p.locator("nav button").filter({ hasText: "Доска" }).click();
  await boardTask.getByText("Проверка", { exact: true }).waitFor();
  await manageColumns.click();
  assert.equal(await editor.locator("input").first().inputValue(), "Ожидание");
  await editor.locator("input").last().fill("Согласование");
  await editor.getByText("Сохранить").click();
  await boardTask.getByText("Согласование", { exact: true }).waitFor();
  await manageColumns.click();
  await editor.getByTitle("Удалить колонку").last().click();
  await editor.getByText("Сохранить").click();
  await boardTask.getByText("В работе", { exact: true }).waitFor();
  await manageColumns.click();
  await editor
    .getByRole("button", { name: "Убрать с доски · В работе" })
    .click();
  await editor.getByText("Сохранить").click();
  await boardTask.waitFor({ state: "detached" });
  await p.reload();
  await p.locator("nav button").filter({ hasText: "Доска" }).click();
  await p.getByText(/Показать скрытые задачи/).click();
  await boardTask.waitFor();
  await manageColumns.click();
  await editor
    .getByRole("button", { name: "Вернуть на доску · В работе" })
    .click();
  await editor.getByText("Сохранить").click();
  await editor.waitFor({ state: "detached" });
  const sameTask = cli("read", dates.id);
  assert.equal(sameTask.folder, dates.folder);
  assert.equal(sameTask.due, chosen);
  assert.equal(sameTask.steps[0].done, true);
  assert.equal(cli("search", "Проверить даты").length, 1);
  await p.locator("nav button").filter({ hasText: "Календарь" }).click();
  await p.getByTitle("Напоминания", { exact: true }).click();
  await p.locator(".agenda strong").getByText("Проверить даты").click();
  assert.equal(
    await p.locator(".monthDays [aria-pressed=true]").getAttribute("data-day"),
    expectedReminder,
  );
  await p.locator("aside footer").getByTitle("Настройки").click();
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
  await p.locator("nav").getByText("отчёт", { exact: true }).click({ button: "right" });
  await p.locator("dialog.actionMenu").getByRole("menuitem", { name: "Убрать поиск" }).click();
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
  const bodyText = "я".repeat(999) + "🌍" + "Проект\n".repeat(700);
  const stepNames = Array.from(
    { length: 7 },
    (_, i) => String(i) + "Ж".repeat(500),
  );
  const long = await invoke("add", {
    name: "Paging fixture",
    kind: "task",
    body: bodyText,
    steps: stepNames,
  });
  const first = await invoke("read", { id: long.id });
  assert.equal(first.stepCount, 7);
  assert.equal(first.nextOffset, 999);
  const bytesOf = (value) => Buffer.byteLength(JSON.stringify(value));
  console.log(
    "MCP read bytes (full / first page)",
    bytesOf(cli("read", long.id)),
    bytesOf(first),
  );
  let full = first.body;
  for (let offset = first.nextOffset; offset !== undefined;) {
    const part = await invoke("read", { id: long.id, offset });
    assert.ok(part.body.length);
    full += part.body;
    offset = part.nextOffset;
  }
  assert.equal(full, bodyText);
  const collected = [];
  for (let offset = 0; offset !== undefined;) {
    const part = await invoke("read", { id: long.id, field: "steps", offset });
    collected.push(...part.steps.map((step) => step.name));
    assert.ok(part.nextOffset === undefined || part.nextOffset > offset);
    offset = part.nextOffset;
  }
  assert.deepEqual(collected, stepNames);
  for (const tool of ["folders", "search"]) {
    const args = tool === "folders" ? {} : { query: "" };
    const page = await invoke(tool, { ...args, limit: 1 });
    assert.equal(page[0].nextOffset, 1);
    const more = await invoke(tool, { ...args, limit: 1, offset: 1 });
    assert.notEqual(page[0].id, more[0].id);
  }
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
  assert.equal(check.referenced, 5);
  assert.deepEqual(check.corrupt, []);
  assert.deepEqual(check.missing, []);
  assert.ok(check.unreferenced.length > 0);
  const dest = home + "-backup",
    recovered = home + "-restored";
  assert.equal(cli("backup", dest).objects, 5);
  assert.equal(cli("restore", dest, recovered).objects, 5);
  const restored = await (
    await import("../dist/library.mjs")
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
    const {
      rev,
      shortcuts: restoredShortcuts,
      fileLayout: restoredLayout,
      items: restoredItems,
    } = await restored.run("sync");
    assert.deepEqual(restoredLayout, savedTree);
    const restoredBundle = restoredItems.find((c) => c.id === bundle.id);
    assert.equal(restoredBundle.files[0].container, originalFolder);
    assert.equal(restoredBundle.files[1].container, undefined);
    assert.deepEqual(restoredShortcuts, shortcuts);
    assert.equal(
      (await restored.run("sync")).folderNotes[folder],
      projectNotes,
    );
    await restored.run("add", { name: "New after restore" });
    assert.equal((await restored.run("sync")).rev, rev + 1);
  } finally {
    await restored.close();
  }
  const { restore } = await import("../dist/backup.mjs");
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
      "entityType",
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
  await p.locator("nav button").filter({ hasText: "Входящие" }).click();
  await p.getByTitle("Фильтры", { exact: true }).click();
  const filterPanel = p.getByRole("region", {
    name: "Фильтры поиска",
    exact: true,
  });
  await filterPanel.getByRole("combobox", { name: "Список" }).click();
  await p.getByRole("option", { name: "Filter parent", exact: true }).click();
  await filterPanel.getByRole("combobox", { name: "Тип вложения" }).click();
  await p.getByRole("option", { name: ".docx", exact: true }).click();
  await filterPanel.getByRole("combobox", { name: "Кто создал" }).click();
  await p.getByRole("option", { name: "CLI", exact: true }).click();
  await filterPanel.locator(".dateTrigger").first().click();
  await p.locator(".dateMenu").getByText("Сегодня", { exact: true }).click();
  await filterPanel.locator(".dateTrigger").last().click();
  await p.locator(".dateMenu").getByText("Сегодня", { exact: true }).click();
  await p.keyboard.press("Escape");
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
    await filterPanel.locator(".dateTrigger").last().getAttribute("data-value"),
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
  await p.getByTitle("Фильтры", { exact: true }).click();
  await filterPanel
    .getByRole("button", { name: "Сбросить", exact: true })
    .click();
  await p.keyboard.press("Escape");
  await p
    .locator(".entry")
    .getByText("Reused attachment", { exact: true })
    .waitFor();
  await p.locator("nav button").filter({ hasText: "Календарь" }).click();
  const templateDay = await p
    .locator(".monthDays [aria-pressed=true]")
    .getAttribute("data-day");
  await p.getByText("Создать", { exact: true }).click();
  await p.getByPlaceholder("Название").fill("Баг");
  const ruTagInput = p.locator(".form .cardPropVal input.schemaOptionInput");
  await ruTagInput.fill("срочно");
  await ruTagInput.press("Enter");
  await ruTagInput.fill("релиз");
  await ruTagInput.press("Enter");
  await p.getByRole("button", { name: "Синий", exact: true }).click();
  await p.getByText("Добавить шаг").click();
  await p.getByPlaceholder("Шаг", { exact: true }).fill("Проверить исправление");
  await p.getByText("Сохранить", { exact: true }).click();
  await p.locator(".detail h2").getByText("Баг").waitFor();
  await p.locator(".detail footer").getByTitle("Другие действия").click();
  const exporting = p.waitForEvent("download");
  await p.getByRole("menuitem", { name: "Экспорт в Markdown" }).click();
  const exported = await exporting;
  assert.equal(exported.suggestedFilename(), "Баг.md");
  const text = readFileSync(await exported.path(), "utf8");
  assert.ok(text.includes(templateDay));
  assert.ok(text.includes("срочно, релиз"));
  assert.ok(text.includes("- [ ] Проверить исправление"));
  const bug = cli("read", cli("search", "Баг")[0].id);
  assert.equal(bug.due, templateDay);
  assert.equal(bug.steps.length, 1);
  assert.ok(bug.steps.every((step) => !step.done));
  assert.equal("tags" in bug, false);
  assert.equal("color" in bug, false);
  assert.equal("repeat" in bug, false);
  assert.deepEqual(
    await ui("searchCards", { filters: { tag: "срочно", color: "red" } }),
    [],
  );
  assert.deepEqual(
    (await ui("searchCards", { filters: { tag: "срочно" } })).map(
      ({ id }) => id,
    ),
    [bug.id],
  );
  await p.getByRole("button", { name: "#срочно", exact: true }).click();
  await p.getByRole("combobox", { name: "Цвет метки" }).click();
  await p.getByRole("option", { name: "Синий" }).click();
  await p.keyboard.press("Escape");
  await p.getByTitle("Сохранить поиск").click();
  await p.reload();
  await p.locator("nav").getByText("#срочно · Синий", { exact: true }).click();
  await p.locator(".entry").getByTitle("Синий").waitFor();
  await p.locator(".entry").getByText("Баг").waitFor();
  assert.equal(await p.locator(".entry").count(), 1);
  await p.locator("nav button").filter({ hasText: "Доска" }).click();
  await p
    .locator(".boardCard")
    .filter({ hasText: "Баг" })
    .getByTitle("Синий")
    .waitFor();
  const snapshot = await ui("sync");
  const task = snapshot.items.find((item) => item.id === bug.id);
  const putTask = (rev, item) => ui("put", { rev, item });
  const scheduled = await putTask(snapshot.rev, {
    ...task,
    repeat: "monthly",
    due: "2099-01-31",
    remind: "2099-01-30T10:00:00Z",
    steps: [{ name: "Test", done: true }],
  });
  const finish = (state) =>
    putTask(state.rev, {
      ...state.items.find((item) => item.id === bug.id),
      done: true,
    });
  const feb = await finish(scheduled);
  const rolled = feb.items.find((item) => item.id === bug.id);
  assert.equal(rolled.due, "2099-02-28");
  assert.equal(rolled.remind, "2099-02-27T10:00:00.000Z");
  assert.equal(rolled.done, false);
  assert.equal(rolled.steps[0].done, false);
  assert.equal(rolled.color, "blue");
  assert.equal(feb.items.length, scheduled.items.length);
  assert.equal(
    (
      await requestOp("put", {
        rev: scheduled.rev,
        item: { ...task, done: true },
      })
    ).status,
    400,
  );
  const march = await finish(feb);
  assert.equal(
    march.items.find((item) => item.id === bug.id).due,
    "2099-03-31",
  );
  const undone = await ui("undo", { rev: march.rev });
  assert.deepEqual(
    undone.items.find((item) => item.id === bug.id),
    rolled,
  );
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
