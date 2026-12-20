import { _electron } from "playwright-core";
import electron from "electron";
import { request } from "node:http";
import {
  readFileSync,
  readdirSync,
  mkdtempSync,
  existsSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { execFileSync } from "node:child_process";
import { join } from "node:path";
import { tmpdir } from "node:os";
import assert from "node:assert/strict";
import { setTimeout as sleep } from "node:timers/promises";
const sandbox = mkdtempSync(join(tmpdir(), "Storage-electron-"));
const env = {
  ...process.env,
  STORAGE_HOME: join(sandbox, "library"),
  APPDATA: sandbox,
  STORAGE_IDLE_MS: "25000",
};
delete env.ELECTRON_RUN_AS_NODE;
const packaged = process.argv[2];
const launch = () =>
  _electron.launch({
    executablePath: packaged || electron,
    args: packaged ? [] : ["."],
    env,
    timeout: 18000,
  });
let expectedWidth;
const cli = (...args) =>
  JSON.parse(
    execFileSync(process.execPath, ["core/storage.mjs", ...args], {
      env,
      encoding: "utf8",
    }),
  );
for (const first of [true, false]) {
  const app = await launch();
  app
    .process()
    .stderr.on("data", (buf) => console.log(buf.toString().slice(-350)));
  try {
    const p = await app.firstWindow({ timeout: 17000 });
    p.setDefaultTimeout(7500);
    p.on("pageerror", (e) => console.log(e));
    await p.locator("nav").waitFor();
    await p.locator(".grip.left").waitFor();
    if (first) {
      // Hold a request open, then quit from the tray. A refusal must preserve the window.
      const session = JSON.parse(
        readFileSync(join(env.STORAGE_HOME, "session.json"), "utf8"),
      );
      const upload = request(session.origin + "/objects", {
        method: "PUT",
        headers: {
          Authorization: "Bearer " + session.agentKey,
          "Content-Length": "10",
        },
      });
      upload.on("error", () => {});
      upload.write("123");
      try {
        for (
          let n = 0;
          n < 80 && !readdirSync(join(env.STORAGE_HOME, "staging")).length;
          n++
        )
          await sleep(50);
        assert.ok(readdirSync(join(env.STORAGE_HOME, "staging")).length);
        const message = await app.evaluate(
          ({ app, dialog }) =>
            new Promise((resolve) => {
              const original = dialog.showErrorBox;
              dialog.showErrorBox = (_, msg) => {
                dialog.showErrorBox = original;
                resolve(msg);
              };
              app.quit();
            }),
        );
        assert.match(message, /Import in progress/);
        assert.ok(
          await app.evaluate(({ BrowserWindow }) =>
            BrowserWindow.getAllWindows()[0].isEnabled(),
          ),
        );
      } finally {
        upload.destroy();
      }
      for (
        let n = 0;
        n < 80 && readdirSync(join(env.STORAGE_HOME, "staging")).length;
        n++
      )
        await sleep(50);
      assert.equal(readdirSync(join(env.STORAGE_HOME, "staging")).length, 0);
      const sidebar = p.locator("main > aside");
      const original = (await sidebar.boundingBox()).width;
      await p.locator(".grip.left").press("ArrowRight");
      await p.waitForFunction(
        (w) => document.querySelector("main > aside").offsetWidth > w,
        original,
      );
      expectedWidth = (await sidebar.boundingBox()).width;
      if (packaged) {
        await p.getByText("Settings", { exact: true }).click();
        await p
          .getByRole("switch", { name: "Start in tray with Windows" })
          .waitFor();
        await p.keyboard.press("Escape");
      }
    } else
      await p.waitForFunction(
        (w) => document.querySelector("main > aside").offsetWidth === w,
        expectedWidth,
      );
    assert.equal(
      await p.evaluate(
        () =>
          !!window.storageDesktop &&
          !window.require &&
          !window.process &&
          !location.hash,
      ),
      true,
    );
    if (first) {
      await p.keyboard.press("Control+k");
      const palette = p.getByRole("combobox");
      await palette.fill("Keyboard shortcuts");
      await palette.press("Enter");
      await p.locator(".shortcuts").waitFor();
      await p.keyboard.press("Escape");
      await p.keyboard.press("Control+k");
      await palette.fill("New folder");
      await palette.press("Enter");
      const bar = await p.locator(".workspace > header").boundingBox();
      const panel = await p.locator(".surface").boundingBox();
      assert.ok(panel.y >= bar.y + bar.height - 1);
      await p.getByPlaceholder("Title").fill("Ideas");
      await p.getByText("Save", { exact: true }).click();
      const ideas = p
        .locator("nav .folder")
        .getByText("Ideas", { exact: true });
      await ideas.click({ button: "right" });
      await p.getByRole("menuitem", { name: "Edit folder" }).click();
      await p.getByPlaceholder("Title").fill("Sketches");
      await p.getByText("Save", { exact: true }).click();
      const sketches = p.locator("nav .folder").filter({ hasText: "Sketches" });
      await sketches.waitFor();
      await p.getByTitle("New folder", { exact: true }).click();
      await p.getByPlaceholder("Title").fill("Archive");
      await p.getByText("Save", { exact: true }).click();
      const archive = p.locator("nav .folder").filter({ hasText: "Archive" });
      await archive.waitFor();
      await sketches.dragTo(archive);
      await p
        .locator('nav .folder[style*="12px"]')
        .filter({ hasText: "Sketches" })
        .waitFor();
      const archiveToggle = archive
        .getByRole("button", { name: "Archive", exact: true })
        .last();
      await archiveToggle.click();
      await sketches.waitFor({ state: "detached" });
      await archiveToggle.click();
      await sketches.waitFor();
      await archive.dragTo(sketches);
      await sketches.dragTo(p.locator("nav h4").filter({ hasText: "Folders" }));
      await p
        .locator('nav .folder[style*="0px"]')
        .filter({ hasText: "Sketches" })
        .waitFor();
      await archive
        .getByText("Archive", { exact: true })
        .click({ button: "right" });
      await p.getByRole("menuitem", { name: "New subfolder" }).click();
      await p.getByPlaceholder("Title").fill("Empty child");
      await p.getByText("Save", { exact: true }).click();
      const empty = p.locator("nav .folder").filter({ hasText: "Empty child" });
      const emptyHeading = p.getByRole("heading", {
        name: "Empty child",
        exact: true,
      });
      await emptyHeading.waitFor();
      const deleteDialog = p.getByRole("dialog", { name: "Delete folder" });
      await empty.getByRole("button", { name: /More actions/ }).click();
      await p.getByRole("menuitem", { name: "Delete folder" }).click();
      await deleteDialog
        .getByText("Archive / Empty child", { exact: true })
        .waitFor();
      await p.keyboard.press("Escape");
      await deleteDialog.waitFor({ state: "detached" });
      await emptyHeading.waitFor();
      await empty
        .getByText("Empty child", { exact: true })
        .click({ button: "right" });
      await p.getByRole("menuitem", { name: "Delete folder" }).click();
      await deleteDialog.getByRole("button", { name: "Delete folder" }).click();
      await empty.waitFor({ state: "detached" });
      const archiveHeading = p.getByRole("heading", {
        name: "Archive",
        exact: true,
      });
      await archiveHeading.waitFor();
      await p.getByTitle("Previous", { exact: true }).click();
      await p.getByRole("heading", { name: "Sketches", exact: true }).waitFor();
      await p.getByTitle("Next", { exact: true }).click();
      await archiveHeading.waitFor();
      await p.locator("nav").getByText("Activity", { exact: true }).click();
      const folderEvents = p
        .locator(".event")
        .filter({ hasText: "Empty child" });
      await folderEvents
        .first()
        .getByText(/Deleted/)
        .waitFor();
      assert.equal(await folderEvents.count(), 2);
      assert.equal(
        await folderEvents
          .getByRole("button", { name: /Empty child/ })
          .evaluateAll((buttons) => buttons.every((button) => button.disabled)),
        true,
      );
      assert.equal(await p.getByText("Undo", { exact: true }).count(), 0);
      await p.locator("nav").getByText("Inbox", { exact: true }).click();
      const quick = p.locator(".quick input");
      await quick.fill("Сверить фотографии для нового каталога");
      await quick.press("Enter");
      await p
        .locator(".detail h2")
        .getByText("Сверить фотографии для нового каталога")
        .waitFor();
      assert.equal(await quick.inputValue(), "");
      await p.locator(".entry").first().click({ button: "right" });
      await p.getByRole("menuitem", { name: "Move to folder" }).click();
      await p.getByRole("option", { name: "Sketches", exact: true }).click();
      await p.getByRole("heading", { name: "Sketches", exact: true }).waitFor();
      await p.keyboard.press("Control+k");
      await palette.fill("Inbox");
      await palette.press("Enter");
      await p.getByRole("heading", { name: "Inbox", exact: true }).waitFor();
      await p.getByTitle("Switch item type").click();
      await quick.fill("Review sketches");
      await quick.press("Control+Enter");
      assert.equal(
        await p.getByPlaceholder("Title").inputValue(),
        "Review sketches",
      );
      const attach = await p.locator(".attachFiles").boundingBox();
      assert.ok(attach.height >= 48 && attach.width > 300);
      await p.keyboard.press("Escape");
      assert.equal(await quick.inputValue(), "Review sketches");
      await quick.press("Enter");
      await p.locator(".detail h2").getByText("Review sketches").waitFor();
      assert.equal(
        cli("read", cli("search", "Review sketches")[0].id).type,
        31,
      );
      const review = p.locator(".row").filter({ hasText: "Review sketches" });
      await review.dragTo(sketches);
      await p.getByRole("heading", { name: "Sketches", exact: true }).waitFor();
      assert.equal(
        cli("search", "Review sketches")[0].folder,
        cli("folders").find((f) => f.name === "Sketches").id,
      );
      await review.dragTo(p.locator("nav button").filter({ hasText: "Inbox" }));
      await p.getByRole("heading", { name: "Inbox", exact: true }).waitFor();
      assert.equal(cli("search", "Review sketches")[0].folder, "inbox");
      await p.locator(".detail footer").getByTitle("More actions").click();
      await p.getByRole("menuitem", { name: "Delete" }).waitFor();
      await p.keyboard.press("Escape");
      await sketches.evaluate((el) => {
        const dataTransfer = new DataTransfer();
        dataTransfer.items.add(new File(["drop"], "new-file.txt"));
        el.dispatchEvent(
          new DragEvent("drop", {
            dataTransfer,
            bubbles: true,
            cancelable: true,
          }),
        );
      });
      await p.getByPlaceholder("Title").waitFor();
      assert.equal(
        await p.getByPlaceholder("Title").inputValue(),
        "new-file.txt",
      );
      await p.locator(".surface .choice").getByText("Sketches").waitFor();
      await p.keyboard.press("Escape");
      await p.keyboard.press("Control+,");
      await p.getByRole("heading", { name: "General settings" }).waitFor();
      await p.getByText("Appearance", { exact: true }).click();
      await p.getByRole("button", { name: "Graphite" }).click();
      await p.locator("main.graphite").waitFor();
      await p.getByRole("switch", { name: "Compact rows" }).click();
      await p.locator("main.compact").waitFor();
      await p.getByText("Shortcuts", { exact: true }).click();
      const shortcuts = p.locator(".shortcuts");
      const searchBinding = shortcuts.getByRole("button", {
        name: /^Search all folders ·/,
      });
      await searchBinding.click();
      await searchBinding.press("Control+k");
      await shortcuts
        .getByRole("alert")
        .getByText("This shortcut is already in use.")
        .waitFor();
      await searchBinding.press("Control+Shift+f");
      await shortcuts.getByRole("button", { name: /Ctrl\+Shift\+F/ }).waitFor();
      const saveBinding = shortcuts.getByRole("button", {
        name: /^Save card or folder ·/,
      });
      await saveBinding.click();
      await saveBinding.press("Control+Shift+Enter");
      await shortcuts
        .getByRole("button", { name: /Ctrl\+Shift\+Enter/ })
        .waitFor();
      await p.keyboard.press("Escape");
      cli("add", "Integration test", "--task", "--model", "Example");
      await p.locator(".entry").getByText("Integration test").click();
      await p.locator(".detail").getByText("CLI · Example").waitFor();
      await p.getByText("Edit", { exact: true }).click();
      const linkedDraft =
        "**Draft**\n\n[Sample thread](t3-thread://v2/sample/project)";
      await p.locator("textarea").fill(linkedDraft);
      await p.getByRole("checkbox", { name: "Markdown" }).check();
      await p.locator("textarea").press("Control+a");
      assert.deepEqual(
        await p
          .locator("textarea")
          .evaluate((field) => [field.selectionStart, field.selectionEnd]),
        [0, linkedDraft.length],
      );
      await app.evaluate(({ BrowserWindow }) =>
        BrowserWindow.getAllWindows()[0].close(),
      );
      assert.equal(
        await app.evaluate(({ BrowserWindow }) =>
          BrowserWindow.getAllWindows()[0].isVisible(),
        ),
        false,
      );
      await app.evaluate(({ app }) => app.emit("second-instance"));
      assert.equal(await p.locator("textarea").inputValue(), linkedDraft);
      await p.locator("textarea").press("Control+Shift+Enter");
      await p
        .locator(".detail .markdownBody strong")
        .getByText("Draft")
        .waitFor();
      await p.locator(".threadLink").getByText("Sample thread").waitFor();
      await p.locator(".detail").getByText("CLI · Example").waitFor();
      await p.waitForTimeout(150);
      assert.equal(
        cli("read", cli("search", "Integration test")[0].id).body,
        linkedDraft,
      );
      for (const suffix of ["first", "second", "third"])
        cli("add", "Batch desktop " + suffix);
      await p.getByPlaceholder("Search", { exact: true }).fill("Batch desktop");
      const batchEntries = p
        .locator(".entry")
        .filter({ hasText: "Batch desktop" });
      await batchEntries.nth(2).waitFor();
      await batchEntries.nth(0).click();
      await batchEntries.nth(1).click({ modifiers: ["Control"] });
      const selection = p.locator(".selectionBar");
      await selection.getByRole("status").getByText("Selected: 2").waitFor();
      await p.keyboard.press("Escape");
      await selection.waitFor({ state: "detached" });
      assert.equal(await batchEntries.count(), 3);
      await batchEntries.first().click();
      await batchEntries.last().click({ modifiers: ["Shift"] });
      await selection.getByRole("status").getByText("Selected: 3").waitFor();
      await selection.getByRole("button", { name: "Move selected" }).click();
      await p
        .getByRole("combobox", { name: "Move selected (3)", exact: true })
        .waitFor();
      await p.keyboard.press("Escape");
      await selection.getByRole("status").getByText("Selected: 3").waitFor();
      await selection.getByRole("button", { name: "Move selected" }).click();
      await p.getByRole("option", { name: "Archive", exact: true }).click();
      await p.getByRole("heading", { name: "Archive", exact: true }).waitFor();
      assert.equal(await batchEntries.count(), 3);
      await selection.waitFor({ state: "detached" });
    } else {
      await p.locator("main.graphite").waitFor();
      await p.locator("main.compact").waitFor();
      assert.ok(cli("folders").some((f) => f.name === "Archive"));
      assert.ok(!cli("folders").some((f) => f.name === "Empty child"));
      const archive = cli("folders").find((f) => f.name === "Archive");
      const moved = cli("search", "Batch desktop");
      assert.equal(moved.length, 3);
      assert.ok(moved.every((card) => card.folder === archive.id));
      await p.locator(".entry").getByText("Integration test").click();
      await p
        .locator(".detail .markdownBody strong")
        .getByText("Draft")
        .waitFor();
      await p.locator(".threadLink").getByText("Sample thread").waitFor();
      await p.keyboard.press("Control+Shift+f");
      await p.waitForFunction(
        () => document.activeElement?.getAttribute("placeholder") === "Search",
      );
      await app.evaluate(({ BrowserWindow }) =>
        BrowserWindow.getAllWindows()[0].webContents.send(
          "storage:open-settings",
        ),
      );
      await p.getByRole("heading", { name: "General settings" }).waitFor();
      await p.getByText("Shortcuts", { exact: true }).click();
      await p
        .getByRole("button", { name: "Restore default shortcuts" })
        .click();
      await p
        .locator(".shortcuts")
        .getByRole("button", { name: "Search all folders · Ctrl+F" })
        .waitFor();
      await p.keyboard.press("Escape");
      const attachment = join(sandbox, "searchable.txt");
      writeFileSync(attachment, "Amphibian taxonomy");
      await p.getByPlaceholder("Search", { exact: true }).fill("amphibian");
      cli("import", attachment, "--group", "Packaged search fixture");
      await p
        .locator(".entry")
        .getByText("Packaged search fixture", { exact: true })
        .waitFor();
      await p.getByTitle("Search filters", { exact: true }).click();
      const filters = p.getByRole("region", {
        name: "Search filters",
        exact: true,
      });
      await filters.getByRole("combobox", { name: "Attachment type" }).click();
      await p.getByRole("option", { name: ".txt", exact: true }).click();
      await filters.getByRole("combobox", { name: "Created by" }).click();
      await p.getByRole("option", { name: "CLI", exact: true }).click();
      await p
        .locator(".entry")
        .getByText("Packaged search fixture", { exact: true })
        .waitFor();
      await p.getByTitle("Save search", { exact: true }).click();
      await p
        .locator("nav .folder")
        .getByText(/amphibian.*[.]txt/)
        .waitFor();
    }
  } finally {
    await app.evaluate(({ dialog }) => {
      dialog.showMessageBoxSync = () => 1;
    });
    await app.close();
  }
  for (
    let n = 0;
    n < 100 && existsSync(join(env.STORAGE_HOME, "session.json"));
    n++
  )
    await sleep(100);
  assert.ok(!existsSync(join(env.STORAGE_HOME, "session.json")));
}
rmSync(sandbox, { recursive: true, maxRetries: 4 });
console.log(
  "Electron, CLI integration, tray, clean shutdown and restart passed",
);
