import { _electron } from "playwright-core";
import electron from "electron";
import { build } from "esbuild";
import { generateKeyPairSync, createHash, sign } from "node:crypto";
import { join, resolve } from "node:path";
import {
  mkdirSync,
  mkdtempSync,
  readFileSync,
  writeFileSync,
  cpSync,
  rmSync,
} from "node:fs";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { existsSync } from "node:fs";
import { setTimeout as sleep } from "node:timers/promises";

const root = mkdtempSync(resolve(".update-test-"));
const folder = join(root, "Storage", "Updates");
const key = generateKeyPairSync("ed25519");
let fixture;
const expected = join(root, "launched.txt");
function publish(version, signer = key.privateKey) {
  const file = join(folder, "Storage-" + version + "-win-x64-Setup.exe");
  writeFileSync(file, fixture);
  const payload = JSON.stringify({
    version,
    sha256: createHash("sha256").update(fixture).digest("hex"),
  });
  writeFileSync(
    join(folder, "storage-update.json"),
    JSON.stringify({
      payload,
      signature: sign(null, Buffer.from(payload), signer).toString("base64"),
    }),
  );
  return file;
}
let app;
try {
  mkdirSync(folder, { recursive: true });
  const stub = join(root, "Installer.cs");
  writeFileSync(
    stub,
    `class Installer {
    static void Main(string[] args) {
      System.IO.File.WriteAllLines(@"${expected}", System.Environment.GetCommandLineArgs());
    }
  }`,
  );
  const exe = join(root, "Installer.exe");
  execFileSync(
    join(
      process.env.SystemRoot,
      "Microsoft.NET",
      "Framework64",
      "v4.0.30319",
      "csc.exe",
    ),
    ["/nologo", "/target:winexe", "/codepage:65001", "/out:" + exe, stub],
  );
  fixture = readFileSync(exe);
  cpSync("dist", join(root, "dist"), { recursive: true });
  writeFileSync(
    join(root, "package.json"),
    JSON.stringify({ name: "storage", main: "dist/main.cjs", type: "module" }),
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
      "process.env.STORAGE_UPDATE_KEY": JSON.stringify(
        key.publicKey.export({ format: "pem", type: "spki" }),
      ),
    },
  });
  const env = {
    ...process.env,
    LOCALAPPDATA: root,
    APPDATA: root,
    STORAGE_HOME: join(root, "library"),
  };
  delete env.ELECTRON_RUN_AS_NODE;
  const version = "0.9.0-alpha.2";
  publish(version);
  app = await _electron.launch({ executablePath: electron, args: [root], env });
  const p = await app.firstWindow();
  p.setDefaultTimeout(9000);
  await p.locator("aside footer").getByText("↑ Update").click();
  await p.getByRole("combobox", { name: "Language" }).click();
  await p.getByRole("option", { name: "Русский" }).click();
  const install = p.getByRole("button", { name: "Установить " + version });
  await install.waitFor();
  if (process.argv.includes("--screenshot")) {
    await p.mouse.move(1, 1);
    await p
      .locator(".settings .form")
      .screenshot({ path: "release/updates-ru.png", animations: "disabled" });
  }
  await app.evaluate(({ dialog }) => {
    dialog.showMessageBoxSync = () => 0;
  });
  await install.click();
  await p.waitForFunction(
    () => !document.querySelector(".settings .actions button")?.disabled,
  );
  const check = () => p.evaluate(() => window.storageDesktop.checkUpdate());
  const file = publish(version);
  writeFileSync(file, "changed");
  assert.ok((await check()).failed);
  await p.getByRole("button", { name: "Проверить", exact: true }).click();
  await install.waitFor({ state: "detached" });
  publish(version, generateKeyPairSync("ed25519").privateKey);
  assert.ok((await check()).failed);
  for (const older of ["0.8.0", "0.9.0-alpha.1"]) {
    publish(older);
    const result = await check();
    assert.ok(!result.failed && !result.available);
  }
  publish(version);
  await p.getByRole("button", { name: "Проверить", exact: true }).click();
  await install.waitFor();
  await app.evaluate(({ dialog }) => {
    dialog.showMessageBoxSync = () => 1;
  });
  await Promise.all([
    app.waitForEvent("close", { timeout: 15000 }),
    install.click(),
  ]);
  app = undefined;
  for (let n = 0; n < 100 && !existsSync(expected); n++) await sleep(100);
  const [execPath, ...args] = readFileSync(expected, "utf8")
    .trim()
    .split(/\r?\n/);
  assert.deepEqual(args, []);
  assert.ok(execPath.startsWith(join(folder, "verified-")));
  assert.deepEqual(readFileSync(execPath), fixture);
  console.log(
    "Update indicator, signatures, version ordering, cancellation and setup handoff passed",
  );
} finally {
  await app?.close();
  rmSync(root, { recursive: true, maxRetries: 5 });
}
