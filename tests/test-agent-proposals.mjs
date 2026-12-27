import { chromium } from "playwright-core";
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { randomUUID } from "node:crypto";
import assert from "node:assert/strict";
import { withTempHome } from "./helpers/temp-home.mjs";

const { dir: home, env: baseEnv, cleanup } = withTempHome("storage-proposals-");
const env = { ...baseEnv, STORAGE_IDLE_MS: "20000" };

const cli = (...args) =>
  JSON.parse(
    execFileSync(process.execPath, ["core/storage.mjs", ...args], {
      env,
      encoding: "utf8",
    }),
  );

cli("add", "Seed card", "--body", "Initial");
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
  await uiApi("sync", {});

  // 1. Agent cannot access UI-only proposal/decision operations.
  for (const op of ["proposals", "decisions", "approveProposal", "rejectProposal"]) {
    const denied = await agentApi(op, { id: randomUUID() });
    assert.equal(denied.status, 400);
    assert.match(denied.text, /Access denied/i);
  }

  // 2. Create folder with "review" access and an inherited subfolder.
  const reviewFolderId = randomUUID();
  const childFolderId = randomUUID();
  await uiApi("folder", { row: [reviewFolderId, "Reviewed", null] });
  await uiApi("folder", { row: [childFolderId, "SubReviewed", reviewFolderId] });
  await uiApi("agentAccess", { folder: reviewFolderId, access: "review" });

  // Seed an existing card in reviewFolderId (UI writes directly, bypassing review).
  const existingCardId = randomUUID();
  await uiApi("put", {
    item: {
      id: existingCardId,
      type: 32,
      name: "Existing reviewed card",
      body: "Original content",
      folder: reviewFolderId,
      tags: [],
      files: [],
      steps: [],
      links: [],
      done: false,
      pinned: false,
    },
  });

  // 3. Agent can still read in a review folder.
  const readRes = await agentApi("read", { id: existingCardId });
  assert.equal(readRes.status, 200);
  assert.equal(readRes.json.name, "Existing reviewed card");

  // 4. Agent add in review folder (and inherited subfolder) is staged as pending proposal.
  const reqId = randomUUID();
  const addRes = await agentApi("add", {
    name: "Proposed task",
    kind: "task",
    body: "Agent wants to create this task",
    folder: childFolderId,
    steps: ["Step A", "Step B"],
    tags: ["agent"],
    model: "test-model",
    reason: "Found follow-up items in meeting notes",
    requestId: reqId,
  });
  assert.equal(addRes.status, 200);
  assert.equal(addRes.json.pendingReview, true);
  assert.ok(addRes.json.proposalId);

  // Idempotent retry with same requestId returns same proposalId.
  const retryRes = await agentApi("add", {
    name: "Proposed task",
    kind: "task",
    body: "Agent wants to create this task",
    folder: childFolderId,
    steps: ["Step A", "Step B"],
    tags: ["agent"],
    model: "test-model",
    reason: "Found follow-up items in meeting notes",
    requestId: reqId,
  });
  assert.equal(retryRes.status, 200);
  assert.equal(retryRes.json.proposalId, addRes.json.proposalId);

  // Reusing requestId with different payload fails.
  const conflictRetry = await agentApi("add", {
    name: "Different title",
    kind: "note",
    body: "Other",
    folder: childFolderId,
    requestId: reqId,
  });
  assert.equal(conflictRetry.status, 400);

  // Agent attach in review folder is staged too (with uploaded attachment).
  const file = await uploadAttachment(
    session.agentKey,
    "proposal-doc.txt",
    "Proposed attachment bytes",
  );
  const attachRes = await agentApi("attach", {
    id: existingCardId,
    files: [file],
  });
  assert.equal(attachRes.status, 200);
  assert.equal(attachRes.json.pendingReview, true);

  // Cards are NOT modified yet, and sync reports pendingProposals = 2.
  const snapBefore = await uiApi("sync", {});
  assert.equal(snapBefore.pendingProposals, 2);
  assert.ok(!snapBefore.items.some((c) => c.name === "Proposed task"));
  assert.equal(
    snapBefore.items.find((c) => c.id === existingCardId).files.length,
    0,
  );

  // Integrity check counts pending proposal attachment as referenced (not unreferenced).
  const checkReport = cli("check");
  assert.deepEqual(checkReport.missing, []);
  assert.deepEqual(checkReport.corrupt, []);
  assert.deepEqual(checkReport.unreferenced, []);
  assert.equal(checkReport.referenced, 1);

  // 5. Verify UI flow in Playwright: badge on Activity, approve one, reject one.
  browser = await chromium.launch({ channel: "msedge", headless: true });
  const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
  page.setDefaultTimeout(9000);
  await page.goto(session.origin + "/#" + encodeURIComponent(session.key), {
    waitUntil: "domcontentloaded",
  });

  // Badge on Activity shows 2.
  const badge = page.locator("aside nav button small.proposalBadge");
  await badge.waitFor();
  assert.equal((await badge.textContent()).trim(), "2");

  // Open Activity view -> proposals section visible with both cards.
  await page.locator("aside nav button", { hasText: /Activity|История/ }).click();
  const cards = page.locator(".proposalCard");
  await cards.first().waitFor();
  assert.equal(await cards.count(), 2);

  // Approve "Proposed task" with a decision note.
  const taskCard = page.locator(".proposalCard", { hasText: "Proposed task" });
  await taskCard.locator(".proposalReason").waitFor();
  await taskCard.locator(".proposalNoteInput").fill("Looks accurate");
  await taskCard.getByRole("button", { name: /Approve|Принять/ }).click();
  await taskCard.waitFor({ state: "detached" });
  assert.equal(await cards.count(), 1);
  assert.equal((await badge.textContent()).trim(), "1");

  // Reject the attachment proposal with a decision note.
  const attachCard = page.locator(".proposalCard", {
    hasText: "Existing reviewed card",
  });
  await attachCard.locator(".proposalNoteInput").fill("Duplicate file");
  await attachCard.getByRole("button", { name: /Reject|Отклонить/ }).click();
  await attachCard.waitFor({ state: "detached" });
  await badge.waitFor({ state: "detached" });

  // Decision log displays both decisions with rationale and notes.
  const decisionRows = page.locator(".decisionRow");
  await decisionRows.first().waitFor();
  assert.equal(await decisionRows.count(), 2);
  const decisions = await uiApi("decisions", {});
  assert.equal(decisions.length, 2);
  const approvedDecision = decisions.find((d) => d.status === "approved");
  const rejectedDecision = decisions.find((d) => d.status === "rejected");
  assert.equal(approvedDecision.reason, "Found follow-up items in meeting notes");
  assert.equal(approvedDecision.decisionNote, "Looks accurate");
  assert.equal(rejectedDecision.decisionNote, "Duplicate file");

  // Verify final state via API: task exists in childFolderId, rejected attachment not added.
  const snapAfter = await uiApi("sync", {});
  assert.equal(snapAfter.pendingProposals, 0);
  const createdTask = snapAfter.items.find((c) => c.name === "Proposed task");
  assert.ok(createdTask);
  assert.equal(createdTask.folder, childFolderId);
  assert.equal(createdTask.type, 31);
  assert.equal(createdTask.author, "MCP");
  assert.equal(createdTask.model, "test-model");
  assert.equal(createdTask.steps.length, 2);
  assert.equal(
    snapAfter.items.find((c) => c.id === existingCardId).files.length,
    0,
  );

  // Check Settings -> Agents shows "Review required" option.
  await page.getByRole("button", { name: /Settings|Настройки/i }).click();
  await page.getByRole("button", { name: /^(Agents|Агенты)$/i }).click();
  const row = page.locator(`[data-agent-folder="${reviewFolderId}"]`);
  await row.waitFor();
  const triggerText = await row.locator("button.choice").textContent();
  assert.match(triggerText, /Review required|На проверку/);

  console.log("Agent proposals staging, review UI, approve/reject and integrity passed");
} finally {
  await browser?.close();
  try {
    cli("stop");
  } catch {}
  cleanup();
}
