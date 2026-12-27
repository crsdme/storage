import { chromium } from "playwright-core";
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import assert from "node:assert/strict";
import { withTempHome } from "./helpers/temp-home.mjs";

const { dir: home, env: baseEnv, cleanup } = withTempHome("storage-inline-");
const env = { ...baseEnv, STORAGE_IDLE_MS: "20000" };

const cli = (...args) =>
  JSON.parse(
    execFileSync(process.execPath, ["core/storage.mjs", ...args], {
      env,
      encoding: "utf8",
    }),
  );

cli("add", "Initial task title", "--task", "--body", "Task details");
const session = JSON.parse(readFileSync(join(home, "session.json"), "utf8"));

let browser;
try {
  browser = await chromium.launch({ channel: "msedge", headless: true });
  const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
  page.setDefaultTimeout(9000);
  await page.goto(session.origin + "/#" + encodeURIComponent(session.key), {
    waitUntil: "domcontentloaded",
  });

  // Open the task in the right details pane.
  await page.getByText("Initial task title").first().click();
  const detail = page.locator("aside.detail");
  await detail.waitFor();

  // 1. Inline title edit.
  await detail.locator("h2.inlineTitle").click();
  const titleInput = detail.locator("input.inlineTitleInput");
  await titleInput.fill("Renamed inline task");
  await titleInput.press("Enter");
  await detail.locator("h2.inlineTitle", { hasText: "Renamed inline task" }).waitFor();

  // 2. Inline add & remove tags.
  await detail.locator("button.inlineTagAdd").click();
  const tagInput = detail.locator("input.inlineTagInput");
  await tagInput.fill("urgent");
  await tagInput.press("Enter");
  await detail.locator(".inlineTagChip", { hasText: "#urgent" }).waitFor();

  await detail
    .locator(".inlineTagChip", { hasText: "#urgent" })
    .locator("button.inlineTagRemove")
    .click();
  await detail
    .locator(".inlineTagChip", { hasText: "#urgent" })
    .waitFor({ state: "detached" });

  await detail.locator("button.inlineTagAdd").click();
  await detail.locator("input.inlineTagInput").fill("backend");
  await detail.locator("input.inlineTagInput").press("Enter");
  await detail.locator(".inlineTagChip", { hasText: "#backend" }).waitFor();

  // 3. Inline steps: add, rename, check, remove.
  await detail.locator("button.inlineStepAdd").click();
  await detail.locator("input.inlineStepAddInput").fill("Write docs");
  await detail.locator("input.inlineStepAddInput").press("Enter");
  await detail.locator(".inlineStepLabel", { hasText: "Write docs" }).waitFor();

  await detail.locator(".inlineStepLabel", { hasText: "Write docs" }).click();
  await detail.locator("input.inlineStepInput").fill("Write API docs");
  await detail.locator("input.inlineStepInput").press("Enter");
  await detail.locator(".inlineStepLabel", { hasText: "Write API docs" }).waitFor();

  await detail.locator(".inlineStepRow input[type=checkbox]").first().click();
  await page.waitForFunction(
    () =>
      document.querySelector("aside.detail .inlineStepRow input[type=checkbox]")
        ?.checked === true,
  );

  await detail.locator("button.inlineStepAdd").click();
  await detail.locator("input.inlineStepAddInput").fill("Temp step");
  await detail.locator("input.inlineStepAddInput").press("Enter");
  await detail.locator(".inlineStepLabel", { hasText: "Temp step" }).waitFor();
  await detail
    .locator(".inlineStepRow", { hasText: "Temp step" })
    .locator("button.inlineStepRemove")
    .click({ force: true });
  await detail
    .locator(".inlineStepLabel", { hasText: "Temp step" })
    .waitFor({ state: "detached" });

  // 4. Inline due date change.
  await detail.locator(".inlineDueRow button").first().click();
  await page
    .getByRole("dialog")
    .getByRole("button", { name: /^Today$|^Сегодня$/i })
    .click();

  // Reload and verify everything persisted.
  await page.reload({ waitUntil: "domcontentloaded" });
  await page.getByText("Renamed inline task").first().click();
  await detail.locator("h2.inlineTitle", { hasText: "Renamed inline task" }).waitFor();
  await detail.locator(".inlineTagChip", { hasText: "#backend" }).waitFor();
  await detail.locator(".inlineStepLabel", { hasText: "Write API docs" }).waitFor();
  assert.equal(
    await detail.locator(".inlineStepRow input[type=checkbox]").first().isChecked(),
    true,
  );
  const dueText = await detail.locator(".inlineDueRow dd").textContent();
  assert.ok(dueText && !/No due date|Без срока/i.test(dueText));

  console.log("Inline details editing (title, tags, steps, due date) passed");
} finally {
  await browser?.close();
  try {
    cli("stop");
  } catch {}
  cleanup();
}
