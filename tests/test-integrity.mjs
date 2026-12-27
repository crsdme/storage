import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { setTimeout as sleep } from "node:timers/promises";
import { _electron } from "playwright-core";
import electron from "electron";
import { withTempHome } from "./helpers/temp-home.mjs";

const {
  dir: home,
  env: baseEnv,
  cleanup: cleanupHome,
} = withTempHome("storage-d1-home-");
const sandbox = mkdtempSync(join(tmpdir(), "storage-d1-work-"));
const cliPath = join(process.cwd(), "dist", "storage.mjs");
const env = {
  ...baseEnv,
  APPDATA: sandbox,
  STORAGE_IDLE_MS: "25000",
  STORAGE_HEADLESS: process.env.STORAGE_HEADLESS ?? "1",
};
delete env.ELECTRON_RUN_AS_NODE;

function sha256(buf) {
  return createHash("sha256").update(buf).digest("hex");
}

function cli(...args) {
  const out = execFileSync(process.execPath, [cliPath, ...args], {
    env,
    encoding: "utf8",
  }).trim();
  return out ? JSON.parse(out) : null;
}

function cliCheck() {
  try {
    const out = execFileSync(process.execPath, [cliPath, "check"], {
      env,
      encoding: "utf8",
      stdio: ["ignore", "pipe", "pipe"],
    }).trim();
    return { status: 0, report: JSON.parse(out) };
  } catch (error) {
    const out = String(error.stdout || "").trim();
    return { status: error.status ?? 1, report: out ? JSON.parse(out) : null };
  }
}

function objectPath(hash) {
  return join(home, "objects", hash.slice(0, 2), hash);
}

const app = await _electron.launch({
  executablePath: electron,
  args: ["."],
  env,
  timeout: 18000,
});
app
  .process()
  .stderr.on("data", (buf) => console.log(buf.toString().slice(-350)));

try {
  const p = await app.firstWindow({ timeout: 17000 });
  p.setDefaultTimeout(7500);
  p.on("pageerror", (e) => console.log(e));
  await p.locator("nav").waitFor();

  // Seed files: two on an active card, one on a card that will be moved to Trash (history only).
  const fixtures = join(sandbox, "fixtures");
  mkdirSync(fixtures, { recursive: true });
  const alphaBytes = Buffer.from("Alpha attachment payload\n", "utf8");
  const betaBytes = Buffer.from([1, 2, 3, 4, 5, 6, 7, 8, 9, 10]);
  const historyBytes = Buffer.from("Attachment kept via card history\n", "utf8");
  const alphaFile = join(fixtures, "alpha.txt");
  const betaFile = join(fixtures, "beta.bin");
  const historyFile = join(fixtures, "history.txt");
  writeFileSync(alphaFile, alphaBytes);
  writeFileSync(betaFile, betaBytes);
  writeFileSync(historyFile, historyBytes);

  const alphaHash = sha256(alphaBytes);
  const betaHash = sha256(betaBytes);
  const historyHash = sha256(historyBytes);

  cli("import", alphaFile, betaFile, "--group", "Active attachments");
  cli("import", historyFile, "--group", "History attachment");

  // Delete "History attachment" card via UI so its object is referenced only in events.previous.
  await p.getByPlaceholder("Search", { exact: true }).fill("History attachment");
  const historyEntry = p
    .locator(".entry")
    .filter({ hasText: "History attachment" });
  await historyEntry.waitFor();
  await historyEntry.click({ button: "right" });
  await p.getByRole("menuitem", { name: "Delete", exact: true }).click();
  await p.locator(".confirmDialog").getByText("Move to Trash").click();
  await historyEntry.waitFor({ state: "detached" });

  // Open Settings -> Storage.
  await p.keyboard.press("Control+,");
  await p.getByRole("heading", { name: "General settings" }).waitFor();
  await p
    .locator(".settingTabs")
    .getByText("Storage", { exact: true })
    .click();

  const checkBtn = p.getByRole("button", { name: "Check library integrity" });
  await checkBtn.waitFor();

  // 1. Healthy library including history-referenced object.
  await checkBtn.click();
  const status1 = p.getByRole("status").filter({
    hasText:
      "No integrity issues found · Checked: 3 · Missing: 0 · Corrupt: 0 · Unreferenced: 0",
  });
  await status1.waitFor();
  const cli1 = cliCheck();
  assert.equal(cli1.status, 0);
  assert.deepEqual(cli1.report, {
    referenced: 3,
    missing: [],
    corrupt: [],
    unreferenced: [],
  });
  assert.deepEqual(
    await p.evaluate(() => window.storageDesktop.checkLibrary()),
    cli1.report,
  );

  // 2. Unreferenced object on disk (read-only: must NOT be deleted).
  const orphanBytes = Buffer.from("Unreferenced object bytes", "utf8");
  const orphanHash = sha256(orphanBytes);
  const orphanPath = objectPath(orphanHash);
  mkdirSync(join(home, "objects", orphanHash.slice(0, 2)), { recursive: true });
  writeFileSync(orphanPath, orphanBytes);

  await checkBtn.click();
  await p
    .getByRole("status")
    .filter({
      hasText:
        "No integrity issues found · Checked: 3 · Missing: 0 · Corrupt: 0 · Unreferenced: 1",
    })
    .waitFor();
  await p.getByText(orphanHash.slice(0, 12), { exact: false }).waitFor();
  assert.equal(existsSync(orphanPath), true, "Check must be read-only");
  const cli2 = cliCheck();
  assert.equal(cli2.status, 0);
  assert.deepEqual(cli2.report, {
    referenced: 3,
    missing: [],
    corrupt: [],
    unreferenced: [orphanHash],
  });
  assert.deepEqual(
    await p.evaluate(() => window.storageDesktop.checkLibrary()),
    cli2.report,
  );

  // 3. Corrupted byte in an existing referenced object.
  const corrupted = Buffer.from(betaBytes);
  corrupted[0] ^= 0xff;
  writeFileSync(objectPath(betaHash), corrupted);

  await checkBtn.click();
  await p
    .getByRole("alert")
    .filter({
      hasText:
        "Integrity issues found · Checked: 3 · Missing: 0 · Corrupt: 1 · Unreferenced: 1",
    })
    .waitFor();
  await p.getByText(betaHash.slice(0, 12), { exact: false }).waitFor();
  const cli3 = cliCheck();
  assert.equal(cli3.status, 2);
  assert.deepEqual(cli3.report, {
    referenced: 3,
    missing: [],
    corrupt: [betaHash],
    unreferenced: [orphanHash],
  });
  assert.deepEqual(
    await p.evaluate(() => window.storageDesktop.checkLibrary()),
    cli3.report,
  );

  // 4. Missing referenced object.
  rmSync(objectPath(alphaHash));

  await checkBtn.click();
  await p
    .getByRole("alert")
    .filter({
      hasText:
        "Integrity issues found · Checked: 3 · Missing: 1 · Corrupt: 1 · Unreferenced: 1",
    })
    .waitFor();
  await p.getByText(alphaHash.slice(0, 12), { exact: false }).waitFor();
  assert.equal(
    existsSync(orphanPath),
    true,
    "Unreferenced object must remain untouched",
  );
  assert.equal(
    existsSync(objectPath(historyHash)),
    true,
    "History object must remain untouched",
  );
  const cli4 = cliCheck();
  assert.equal(cli4.status, 2);
  assert.deepEqual(cli4.report, {
    referenced: 3,
    missing: [alphaHash],
    corrupt: [betaHash],
    unreferenced: [orphanHash],
  });
  assert.deepEqual(
    await p.evaluate(() => window.storageDesktop.checkLibrary()),
    cli4.report,
  );

  // 5. Concurrent IPC / double-click must not run a second check.
  const concurrent = await p.evaluate(async () => {
    const results = await Promise.allSettled([
      window.storageDesktop.checkLibrary(),
      window.storageDesktop.checkLibrary(),
    ]);
    return results.map((r) =>
      r.status === "fulfilled"
        ? { status: r.status, value: r.value }
        : { status: r.status, reason: String(r.reason) },
    );
  });
  assert.equal(
    concurrent.filter((r) => r.status === "fulfilled").length,
    1,
    "Only one check should run concurrently",
  );
  assert.equal(
    concurrent.filter((r) => r.status === "rejected").length,
    1,
    "Second concurrent IPC call must be rejected",
  );
  assert.match(
    concurrent.find((r) => r.status === "rejected").reason,
    /Unavailable/,
  );

  // Rapid double-click on the UI button must not produce an Unavailable error alert.
  await checkBtn.evaluate((btn) => {
    btn.click();
    btn.click();
  });
  await p.waitForFunction(
    () =>
      !Array.from(document.querySelectorAll("button")).find((b) =>
        b.textContent?.includes("Checking attachments"),
      ),
  );
  assert.equal(
    await p.getByRole("alert").filter({ hasText: "Unavailable" }).count(),
    0,
  );

  // 6. Demo mode (Storage.html without preload/server) hides integrity check.
  const demoHtml = join(process.cwd(), "Storage.html");
  const demoUrl = "file:///" + demoHtml.replaceAll("\\", "/");
  const demoReady = app.waitForEvent("window");
  await app.evaluate(({ BrowserWindow }, url) => {
    const win = new BrowserWindow({
      show: false,
      width: 1200,
      height: 800,
      webPreferences: {
        nodeIntegration: false,
        sandbox: true,
        contextIsolation: true,
      },
    });
    void win.loadURL(url);
  }, demoUrl);
  const demoPage = await demoReady;
  await demoPage.locator("nav").waitFor();
  await demoPage.keyboard.press("Control+,");
  await demoPage.getByRole("heading", { name: "General settings" }).waitFor();
  await demoPage
    .locator(".settingTabs")
    .getByText("Storage", { exact: true })
    .click();
  await demoPage.getByRole("button", { name: "Reset demo" }).waitFor();
  assert.equal(
    await demoPage
      .getByRole("button", { name: "Check library integrity" })
      .count(),
    0,
  );
  await demoPage.close();
} finally {
  await app.evaluate(({ dialog }) => {
    dialog.showMessageBoxSync = () => 1;
  });
  await app.close();
  for (
    let n = 0;
    n < 100 && existsSync(join(home, "session.json"));
    n++
  )
    await sleep(100);
  cleanupHome();
  rmSync(sandbox, { recursive: true, force: true });
}
