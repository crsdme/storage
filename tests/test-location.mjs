import { _electron } from "playwright-core";
import electron from "electron";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StdioClientTransport } from "@modelcontextprotocol/sdk/client/stdio.js";
import {
  mkdtempSync,
  rmSync,
  existsSync,
  renameSync,
  readFileSync,
  writeFileSync,
  mkdirSync,
} from "node:fs";
import { execFileSync, spawnSync } from "node:child_process";
import { tmpdir } from "node:os";
import { join } from "node:path";
import assert from "node:assert/strict";

const root = mkdtempSync(join(tmpdir(), "Storage choice "));
const target = join(root, "Second library");
const prefs = join(root, "Storage", "library-path.txt");
const env = {
  ...process.env,
  LOCALAPPDATA: root,
  APPDATA: root,
  STORAGE_HEADLESS: process.env.STORAGE_HEADLESS ?? "1",
};
delete env.STORAGE_HOME;
delete env.STORAGE_WORKSPACE;
delete env.ELECTRON_RUN_AS_NODE;
const cli = (args, home) =>
  execFileSync(process.execPath, ["dist/storage.mjs", ...args], {
    encoding: "utf8",
    env: home ? { ...env, STORAGE_HOME: home } : env,
  });
const launch = () =>
  _electron.launch({
    executablePath: process.argv[2] || electron,
    args: process.argv[2] ? [] : ["."],
    env,
  });
let app;
try {
  cli(["add", "Second library fixture"], target);
  cli(["stop"], target);
  app = await launch();
  const page = await app.firstWindow();
  page.setDefaultTimeout(9000);
  await page.locator("nav").waitFor();
  await page.keyboard.press("Control+,");
  await page
    .locator(".settingTabs")
    .getByText("Storage", { exact: true })
    .click();
  const choose = page.getByRole("button", { name: "Open another library" });
  await app.evaluate(({ dialog, app }, root) => {
    dialog.showOpenDialog = async () => ({
      canceled: false,
      filePaths: [root],
    });
    app.relaunch = () => {};
  }, root);
  await choose.click();
  await page.getByRole("alert").waitFor();
  await app.evaluate(({ dialog }, target) => {
    dialog.showOpenDialog = async () => ({
      canceled: false,
      filePaths: [target],
    });
    dialog.showMessageBoxSync = () => 0;
  }, target);
  await page.evaluate(() => window.storageDesktop.chooseLibrary());
  assert.ok(!existsSync(prefs));
  await app.evaluate(({ dialog }) => {
    dialog.showMessageBoxSync = () => 1;
  });
  await Promise.all([
    app.waitForEvent("close", { timeout: 15000 }),
    choose.click(),
  ]);
  app = undefined;
  assert.equal(readFileSync(prefs, "utf8"), target);
  app = await launch();
  await (
    await app.firstWindow()
  )
    .getByText("Second library fixture", { exact: true })
    .first()
    .waitFor({ timeout: 10000 });
  assert.equal(JSON.parse(cli(["status"])).home, target);
  assert.equal(
    JSON.parse(cli(["mcp-config"])).mcpServers.storage.env.STORAGE_HOME,
    target,
  );
  const second = await app.firstWindow();
  const source = join(root, "fixture.txt");
  writeFileSync(source, "Transfer example");
  cli(["import", source]);
  const workspace = join(root, "MCP exports");
  mkdirSync(workspace);
  await second.keyboard.press("Control+,");
  await second
    .locator(".settingTabs")
    .getByText("Storage", { exact: true })
    .click();
  const selectFolder = (path) =>
    app.evaluate(({ dialog }, path) => {
      dialog.showOpenDialog = async () => ({
        canceled: false,
        filePaths: [path],
      });
    }, path);
  const pick = second.getByRole("button", { name: "MCP export folder" });
  await selectFolder(target);
  await pick.click();
  await second.getByRole("alert").waitFor();
  const client = new Client({ name: "location", version: "1" });
  try {
    await client.connect(
      new StdioClientTransport({
        command: process.execPath,
        args: ["dist/storage.mjs", "mcp"],
        env,
      }),
    );
    await selectFolder(workspace);
    await pick.click();
    await second.getByText(workspace, { exact: true }).waitFor();
    const invoke = async (name, args) => {
      const result = await client.callTool({ name, arguments: args });
      assert.ok(!result.isError, result.content[0].text);
      return JSON.parse(result.content[0].text);
    };
    const [{ id, name, hash }] = await invoke("storage_find_files", {
      query: "fixture.txt",
    });
    const copy = await invoke("storage_export", { id, name, hash });
    assert.ok(copy.path.startsWith(join(workspace, "Storage-")));
    assert.equal(readFileSync(copy.path, "utf8"), "Transfer example");
    await second.getByRole("button", { name: "Reset MCP folder" }).click();
    await second.getByText("MCP working directory", { exact: true }).waitFor();
    assert.equal(
      await second.evaluate(
        async () => (await window.storageDesktop.readSettings()).workspace,
      ),
      null,
    );
  } finally {
    await client.close();
  }
  await app.evaluate(({ app, dialog }) => {
    app.relaunch = () => {};
    dialog.showMessageBoxSync = () => 1;
    dialog.showErrorBox = () => {
      globalThis.failedTransfer = true;
    };
  });
  const move = second.getByRole("button", {
    name: "Move library",
    exact: true,
  });
  await selectFolder(target);
  await move.click();
  for (
    let n = 0;
    n < 50 && !(await app.evaluate(() => globalThis.failedTransfer));
    n++
  )
    await second.waitForTimeout(100);
  assert.ok(await app.evaluate(() => globalThis.failedTransfer));
  assert.equal(JSON.parse(cli(["status"])).home, target);
  await selectFolder(root);
  await Promise.all([
    app.waitForEvent("close", { timeout: 30000 }),
    move.click(),
  ]);
  app = undefined;
  const moved = join(root, "Storage Library");
  assert.equal(readFileSync(prefs, "utf8"), moved);
  assert.equal(JSON.parse(cli(["status"])).home, moved);
  assert.equal(JSON.parse(cli(["check"])).referenced, 1);
  assert.equal(JSON.parse(cli(["search", "Second library fixture"])).length, 1);
  cli(["stop"]);
  assert.ok(existsSync(join(target, "db", "PG_VERSION")));
  writeFileSync(prefs, target);
  renameSync(target, target + "-offline");
  assert.notEqual(
    spawnSync(process.execPath, ["dist/storage.mjs", "mcp-config"], { env })
      .status,
    0,
  );
  assert.ok(!existsSync(target));
  assert.equal(
    JSON.parse(cli(["mcp-config"], target + "-offline")).mcpServers.storage.env
      .STORAGE_HOME,
    target + "-offline",
  );
  console.log(
    "Library selection, MCP export folder, transfer, restart and missing path passed",
  );
} finally {
  await app?.close();
  rmSync(root, { recursive: true, maxRetries: 5 });
}
