import { createServer } from "node:http";
import { createHash } from "node:crypto";
import { join, resolve } from "node:path";
import {
  mkdirSync,
  mkdtempSync,
  writeFileSync,
  cpSync,
  rmSync,
} from "node:fs";
import assert from "node:assert/strict";
import { _electron } from "playwright-core";
import electron from "electron";
import { build } from "esbuild";

const root = mkdtempSync(resolve(".update-test-"));
const version = "0.9.0-alpha.2";
const fileName = `Storage-${version}-win-x64-Setup.exe`;
const fakeInstaller = Buffer.from("MZ-fake-nsis-installer-payload-" + "x".repeat(4096));
const sha512 = createHash("sha512").update(fakeInstaller).digest("base64");

let mode = "ok";
let app, server;

try {
  server = createServer((req, res) => {
    if (req.url?.startsWith("/latest.yml")) {
      if (mode === "offline") {
        res.writeHead(404).end();
        return;
      }
      const ver = mode === "same" ? "0.9.0-alpha.1" : version;
      const hash = mode === "bad-hash" ? createHash("sha512").update("wrong").digest("base64") : sha512;
      const yml = [
        `version: ${ver}`,
        `files:`,
        `  - url: ${fileName}`,
        `    sha512: ${hash}`,
        `    size: ${fakeInstaller.length}`,
        `path: ${fileName}`,
        `sha512: ${hash}`,
        `releaseDate: '2026-12-27T00:00:00.000Z'`,
        ``,
      ].join("\n");
      res.writeHead(200, { "Content-Type": "text/yaml; charset=utf-8" });
      res.end(yml);
      return;
    }
    if (req.url === "/" + fileName) {
      res.writeHead(200, {
        "Content-Type": "application/octet-stream",
        "Content-Length": fakeInstaller.length,
      });
      res.end(fakeInstaller);
      return;
    }
    res.writeHead(404).end();
  });
  await new Promise((ok) => server.listen(0, "127.0.0.1", ok));
  const port = server.address().port;

  cpSync("dist", join(root, "dist"), { recursive: true });
  writeFileSync(
    join(root, "package.json"),
    JSON.stringify({
      name: "storage",
      version: "0.9.0-alpha.1",
      main: "dist/main.cjs",
      type: "module",
    }),
  );
  await build({
    entryPoints: ["apps/desktop/main.ts"],
    bundle: true,
    platform: "node",
    format: "cjs",
    packages: "external",
    outfile: join(root, "dist", "main.cjs"),
    banner: {
      js: 'Object.defineProperty(require("electron").app,"isPackaged",{value:true});',
    },
    define: {
      "process.env.STORAGE_BUILD_VERSION": JSON.stringify("0.9.0-alpha.1"),
    },
  });

  const env = {
    ...process.env,
    LOCALAPPDATA: root,
    APPDATA: root,
    STORAGE_HOME: join(root, "library"),
    STORAGE_UPDATE_URL: `http://127.0.0.1:${port}`,
    STORAGE_HEADLESS: process.env.STORAGE_HEADLESS ?? "1",
  };
  delete env.ELECTRON_RUN_AS_NODE;

  app = await _electron.launch({ executablePath: electron, args: [root], env });
  const p = await app.firstWindow();
  p.setDefaultTimeout(12000);

  // Open updates via sidebar settings button with update indicator dot.
  await p.locator("aside footer .updateDot").waitFor();
  await p.locator("aside footer button:has(.updateDot)").click();
  await p.getByRole("combobox", { name: "Language" }).click();
  await p.getByRole("option", { name: "Русский" }).click();
  const install = p.getByRole("button", { name: "Установить " + version });
  await install.waitFor();

  // Check offline (404) returns offline: true without failed: true.
  const check = () => p.evaluate(() => window.storageDesktop.checkUpdate());
  mode = "offline";
  const off = await check();
  assert.equal(off.offline, true);
  assert.ok(!off.failed && !off.available);

  // Check same version returns up to date.
  mode = "same";
  const same = await check();
  assert.ok(!same.offline && !same.failed && !same.available);

  // Check valid newer version returns available.
  mode = "ok";
  const avail = await check();
  assert.equal(avail.available, version);
  assert.equal(avail.source, "remote");

  // Cancel in dialog keeps app open.
  await app.evaluate(({ dialog }) => {
    dialog.showMessageBoxSync = () => 0;
  });
  await install.click();
  await p.waitForFunction(
    () => !document.querySelector(".settingCardActions button")?.disabled,
  );

  // Bad SHA-512 fails download safely.
  mode = "bad-hash";
  await app.evaluate(({ dialog }) => {
    dialog.showMessageBoxSync = () => 1;
  });
  await install.click();
  await p.getByRole("alert").waitFor();

  // Local folder feed (%LOCALAPPDATA%\Storage\Updates) takes precedence for local testing.
  const localDir = join(root, "Storage", "Updates");
  const localVer = "0.9.0-alpha.9";
  const localExe = `Storage-${localVer}-win-x64-Setup.exe`;
  mkdirSync(localDir, { recursive: true });
  writeFileSync(join(localDir, localExe), fakeInstaller);
  writeFileSync(
    join(localDir, "latest.yml"),
    [
      `version: ${localVer}`,
      `files:`,
      `  - url: ${localExe}`,
      `    sha512: ${sha512}`,
      `    size: ${fakeInstaller.length}`,
      `path: ${localExe}`,
      `sha512: ${sha512}`,
      `releaseDate: '2026-12-27T00:00:00.000Z'`,
      ``,
    ].join("\n"),
  );
  const localCheck = await check();
  assert.equal(localCheck.available, localVer);
  assert.equal(localCheck.source, "local");

  console.log("electron-updater check, offline, version ordering, cancel, checksum and local feed passed");
} finally {
  await app?.close();
  server?.close();
  rmSync(root, { recursive: true, maxRetries: 5 });
}
