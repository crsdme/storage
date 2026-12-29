import { chromium } from "playwright-core";
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { randomUUID } from "node:crypto";
import assert from "node:assert/strict";
import { withTempHome } from "./helpers/temp-home.mjs";

const { dir: home, env: baseEnv, cleanup } = withTempHome("storage-agent-access-");
const env = { ...baseEnv, STORAGE_IDLE_MS: "20000" };

const cli = (...args) =>
  JSON.parse(
    execFileSync(process.execPath, ["core/storage.mjs", ...args], {
      env,
      encoding: "utf8",
    }),
  );

cli("add", "Inbox seed", "--body", "Visible in inbox");
const session = JSON.parse(readFileSync(join(home, "session.json"), "utf8"));

let currentRev = 0;
async function rawApi(token, op, arg = {}, actor) {
  const res = await fetch(session.origin + "/api", {
    method: "POST",
    headers: {
      Authorization: "Bearer " + token,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({ op, arg, ...(actor ? { actor } : {}) }),
  });
  return { status: res.status, text: await res.text() };
}

async function uiApi(op, arg = {}) {
  const payload =
    ["put", "folder"].includes(op) && arg.rev === undefined
      ? { ...arg, rev: currentRev }
      : arg;
  const { status, text } = await rawApi(session.key, op, payload);
  if (status !== 200) throw new Error(`${op} failed (${status}): ${text}`);
  const data = JSON.parse(text);
  if (typeof data?.rev === "number") currentRev = data.rev;
  return data;
}

async function agentApi(op, arg = {}) {
  const { status, text } = await rawApi(session.agentKey, op, arg, "MCP");
  return { status, text, json: status === 200 ? JSON.parse(text) : null };
}

async function uploadAttachment(token, name, content) {
  const res = await fetch(session.origin + "/objects", {
    method: "PUT",
    headers: { Authorization: "Bearer " + token },
    body: Buffer.from(content, "utf8"),
  });
  assert.equal(res.status, 200);
  return { name, ...(await res.json()) };
}

let browser;
try {
  // 1. Agent cannot modify agentAccess.
  const deniedSet = await agentApi("agentAccess", {
    folder: "inbox",
    access: "write",
  });
  assert.equal(deniedSet.status, 400);
  assert.match(deniedSet.text, /Access denied/i);

  // Sync to get initial rev.
  await uiApi("sync", {});

  // 2. Create folder tree: Work, Archive -> 2025, Private -> Secret, Private -> Shared.
  const workId = randomUUID();
  const archiveId = randomUUID();
  const archiveSubId = randomUUID();
  const privateId = randomUUID();
  const privateSubId = randomUUID();
  const privateSharedId = randomUUID();

  await uiApi("folder", { row: [workId, "Work", null] });
  await uiApi("folder", { row: [archiveId, "Archive", null] });
  await uiApi("folder", { row: [archiveSubId, "2025", archiveId] });
  await uiApi("folder", { row: [privateId, "Private", null] });
  await uiApi("folder", { row: [privateSubId, "Secret", privateId] });
  await uiApi("folder", { row: [privateSharedId, "Shared", privateId] });

  // 3. Create cards with attachments in each folder via UI.
  async function addCard(folder, name, body, fileName) {
    const file = await uploadAttachment(session.key, fileName, `data:${name}`);
    const id = randomUUID();
    await uiApi("put", {
      item: {
        id,
        type: 32,
        name,
        body,
        folder,
        due: "",
        files: [file],
      },
    });
    return { id, file };
  }

  const workCard = await addCard(workId, "Work plan", "agent-probe work", "work.txt");
  const archCard = await addCard(archiveId, "Archive doc", "agent-probe archive", "arch.txt");
  const archSubCard = await addCard(archiveSubId, "Archive 2025", "agent-probe arch2025", "arch2025.txt");
  const privCard = await addCard(privateId, "Private diary", "agent-probe private", "priv.txt");
  const privSubCard = await addCard(privateSubId, "Secret keys", "agent-probe secret", "secret.txt");
  const privSharedCard = await addCard(privateSharedId, "Shared note", "agent-probe shared", "shared.txt");

  // 4. Configure permissions: Archive = read, Private = none, Private/Shared = read.
  await uiApi("agentAccess", { folder: archiveId, access: "read" });
  await uiApi("agentAccess", { folder: privateId, access: "none" });
  await uiApi("agentAccess", { folder: privateSharedId, access: "read" });

  // 5. Verify folders list for agent.
  const foldersRes = await agentApi("folders");
  assert.equal(foldersRes.status, 200);
  const folderIds = new Set(foldersRes.json.map((f) => f.id));
  assert.ok(folderIds.has(workId));
  assert.ok(folderIds.has(archiveId));
  assert.ok(folderIds.has(archiveSubId));
  assert.ok(folderIds.has(privateSharedId));
  assert.ok(!folderIds.has(privateId), "Private folder must be hidden");
  assert.ok(!folderIds.has(privateSubId), "Inherited Private/Secret must be hidden");
  const sharedFolder = foldersRes.json.find((f) => f.id === privateSharedId);
  assert.equal(sharedFolder.parent, null, "Hidden parent must not leak");

  // 6. Verify search hides Private and Private/Secret.
  const searchRes = await agentApi("search", { query: "agent-probe", limit: 50 });
  assert.equal(searchRes.status, 200);
  const foundIds = new Set(searchRes.json.map((c) => c.id));
  assert.ok(foundIds.has(workCard.id));
  assert.ok(foundIds.has(archCard.id));
  assert.ok(foundIds.has(archSubCard.id));
  assert.ok(foundIds.has(privSharedCard.id));
  assert.ok(!foundIds.has(privCard.id));
  assert.ok(!foundIds.has(privSubCard.id));

  // 7. Verify findFiles hides Private and Private/Secret.
  const filesRes = await agentApi("findFiles", { query: "", limit: 50 });
  assert.equal(filesRes.status, 200);
  const fileNames = new Set(filesRes.json.map((f) => f.name));
  assert.ok(fileNames.has("work.txt"));
  assert.ok(fileNames.has("arch.txt"));
  assert.ok(fileNames.has("arch2025.txt"));
  assert.ok(fileNames.has("shared.txt"));
  assert.ok(!fileNames.has("priv.txt"));
  assert.ok(!fileNames.has("secret.txt"));

  const privFilesRes = await agentApi("findFiles", {
    query: "",
    folder: privateId,
    limit: 50,
  });
  assert.equal(privFilesRes.status, 200);
  assert.equal(privFilesRes.json.length, 0);

  // 8. Verify read and exportFile permissions.
  assert.equal((await agentApi("read", { id: archSubCard.id })).status, 200);
  assert.equal((await agentApi("read", { id: privSharedCard.id })).status, 200);
  const deniedRead = await agentApi("read", { id: privCard.id });
  assert.equal(deniedRead.status, 400);
  assert.match(deniedRead.text, /denied/i);
  const deniedSubRead = await agentApi("read", { id: privSubCard.id });
  assert.equal(deniedSubRead.status, 400);
  assert.match(deniedSubRead.text, /denied/i);

  assert.equal(
    (
      await agentApi("exportFile", {
        id: archCard.id,
        name: archCard.file.name,
        hash: archCard.file.hash,
      })
    ).status,
    200,
  );
  const deniedExport = await agentApi("exportFile", {
    id: privCard.id,
    name: privCard.file.name,
    hash: privCard.file.hash,
  });
  assert.equal(deniedExport.status, 400);
  assert.match(deniedExport.text, /denied/i);

  // 9. Verify add and import permissions (write vs read vs none).
  const okAdd = await agentApi("add", {
    name: "Agent note in Work",
    body: "Allowed",
    folder: workId,
  });
  assert.equal(okAdd.status, 200);

  const roAdd = await agentApi("add", {
    name: "Blocked in Archive",
    body: "Should fail",
    folder: archiveId,
  });
  assert.equal(roAdd.status, 400);
  assert.match(roAdd.text, /read-only/i);

  const roSubAdd = await agentApi("add", {
    name: "Blocked in Archive/2025",
    body: "Inherited read-only",
    folder: archiveSubId,
  });
  assert.equal(roSubAdd.status, 400);
  assert.match(roSubAdd.text, /read-only/i);

  const deniedAdd = await agentApi("add", {
    name: "Blocked in Private",
    body: "Denied",
    folder: privateSubId,
  });
  assert.equal(deniedAdd.status, 400);
  assert.match(deniedAdd.text, /denied/i);

  const agentFile = await uploadAttachment(session.agentKey, "imp.txt", "imp");
  const roImport = await agentApi("import", {
    name: "Import to Archive",
    body: "Context",
    folder: archiveId,
    files: [agentFile],
  });
  assert.equal(roImport.status, 400);
  assert.match(roImport.text, /read-only/i);

  // 10. UI remains unrestricted.
  const uiSearch = await uiApi("searchCards", { query: "agent-probe", limit: 50 });
  assert.equal(uiSearch.length, 6);

  // 11. Verify Settings -> Agents tab in browser UI.
  browser = await chromium.launch({ channel: "msedge", headless: true });
  const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
  await page.goto(session.origin + "/#" + encodeURIComponent(session.key), {
    waitUntil: "domcontentloaded",
  });
  await page.getByRole("button", { name: "Settings", exact: true }).click();
  await page.getByRole("button", { name: /^Agents$/i }).click();
  await page.getByRole("heading", { name: /Agent folder permissions/i }).waitFor();

  const inboxRow = page.locator('[data-agent-folder="inbox"]');
  await inboxRow.waitFor();
  await inboxRow.locator("button.choice").click();
  await page.getByRole("option", { name: "No access" }).click();

  // Verify inbox is now blocked for agent.
  await page.waitForTimeout(250);
  const blockedInboxAdd = await agentApi("add", {
    name: "Blocked inbox",
    body: "",
    folder: "inbox",
  });
  assert.equal(blockedInboxAdd.status, 400);
  assert.match(blockedInboxAdd.text, /denied/i);

  // Restore inbox to Read & write via UI.
  await inboxRow.locator("button.choice").click();
  await page.getByRole("option", { name: "Read & write" }).click();
  await page.waitForTimeout(250);
  const okInboxAdd = await agentApi("add", {
    name: "Allowed inbox",
    body: "",
    folder: "inbox",
  });
  assert.equal(okInboxAdd.status, 200);
} finally {
  if (browser) await browser.close();
  try {
    await fetch(session.origin + "/api", {
      method: "POST",
      headers: { Authorization: "Bearer " + session.key },
      body: JSON.stringify({ op: "stop" }),
    });
  } catch {}
  cleanup();
}
