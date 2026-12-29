import { _electron } from "playwright-core";
import electron from "electron";
import { join } from "node:path";
import assert from "node:assert/strict";
import { withTempHome } from "./helpers/temp-home.mjs";

const { dir: home, env: baseEnv, cleanup } = withTempHome("storage-qc-");
const env = {
  ...baseEnv,
  APPDATA: join(home, "appdata"),
  LOCALAPPDATA: join(home, "localappdata"),
  STORAGE_HEADLESS: process.env.STORAGE_HEADLESS ?? "1",
};
delete env.ELECTRON_RUN_AS_NODE;

let app;
try {
  app = await _electron.launch({ executablePath: electron, args: ["."], env });
  const page = await app.firstWindow();
  page.setDefaultTimeout(12000);

  // 1. Settings reports Quick Capture enabled by default.
  const initial = await page.evaluate(() =>
    window.storageDesktop.readSettings(),
  );
  assert.equal(initial.quickCapture?.enabled, true);
  assert.equal(initial.quickCapture?.accelerator, "CommandOrControl+Alt+N");

  // 2. Toggle Quick Capture off and back on via Settings -> Shortcuts UI.
  await page.getByRole("button", { name: /Settings|Настройки/i }).click();
  await page.getByRole("button", { name: /^Shortcuts$|^Клавиши$/i }).click();
  const toggle = page.getByRole("switch", {
    name: /Quick Capture|быстрый захват/i,
  });
  await toggle.waitFor();
  assert.equal(await toggle.isChecked(), true);
  await toggle.click();
  await page.waitForFunction(
    async () => !(await window.storageDesktop.readSettings()).quickCapture.enabled,
  );
  await toggle.click();
  await page.waitForFunction(
    async () => (await window.storageDesktop.readSettings()).quickCapture.enabled,
  );

  // 3. Triggering Quick Capture from main process closes Settings and focuses QuickAddBar.
  await app.evaluate(({ BrowserWindow }) => {
    BrowserWindow.getAllWindows()[0]?.webContents.send("storage:quick-capture");
  });
  const quickInput = page.locator(".quick input");
  await quickInput.waitFor();
  await page.waitForFunction(
    () => document.activeElement === document.querySelector(".quick input"),
  );

  // 4. Typing + Enter creates a card immediately.
  await quickInput.fill("Captured thought via hotkey");
  await quickInput.press("Enter");
  await page.getByText("Captured thought via hotkey").first().waitFor();

  // 5. Pasting a file (screenshot) into QuickAddBar creates an attachment card.
  await page.evaluate(() => {
    const input = document.querySelector(".quick input");
    const dt = new DataTransfer();
    const bytes = new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10]);
    dt.items.add(new File([bytes], "clipboard-shot.png", { type: "image/png" }));
    const ev = new ClipboardEvent("paste", {
      clipboardData: dt,
      bubbles: true,
      cancelable: true,
    });
    input.dispatchEvent(ev);
  });
  await page.getByText("clipboard-shot.png").first().waitFor();
  // Save the pasted card so the editor is not dirty on quit.
  const saveBtn = page.getByRole("button", { name: /Save|Сохранить/i });
  if (await saveBtn.isVisible().catch(() => false)) {
    await saveBtn.click();
    await saveBtn.waitFor({ state: "detached" });
  }
  await app.evaluate(({ dialog }) => {
    dialog.showMessageBoxSync = () => 1;
  });

  console.log("Global Quick Capture IPC, settings toggle and clipboard paste passed");
  await Promise.all([
    app.waitForEvent("close", { timeout: 15000 }),
    app.evaluate(({ app: electronApp }) => electronApp.quit()),
  ]);
  app = undefined;
} finally {
  if (app) {
    try {
      await Promise.all([
        app.waitForEvent("close", { timeout: 5000 }),
        app.evaluate(({ app: electronApp }) => electronApp.quit()),
      ]);
    } catch {
      await app.close();
    }
  }
  cleanup();
}
