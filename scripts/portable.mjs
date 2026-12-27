import {
  cp,
  copyFile,
  mkdir,
  mkdtemp,
  readdir,
  writeFile,
  readFile,
  access,
  rm,
} from "node:fs/promises";
import { existsSync } from "node:fs";
import { join, dirname, resolve } from "node:path";
import { execFileSync } from "node:child_process";
import { NtExecutable, NtExecutableResource, Resource, Data } from "resedit";
import sharp from "sharp";
import electron from "electron";
if (process.platform !== "win32" || process.arch !== "x64")
  throw Error("Build on Windows x64");
const pkg = JSON.parse(await readFile("package.json", "utf8"));
const lock = JSON.parse(await readFile("package-lock.json", "utf8"));
const installer = process.argv.includes("--installer");
const local = process.argv.includes("--local");
const name = "Storage-" + pkg.version + "-win-x64";
const setup = resolve("release", name + "-Setup.exe");
await mkdir("release", { recursive: true });
const release = installer
  ? await mkdtemp(resolve("release", ".setup-"))
  : await mkdtemp(resolve("release", name + "-" + Date.now() + "-"));
const root = join(release, "Storage");
const app = join(root, "resources", "app");
await mkdir(app, { recursive: true });
await cp(dirname(electron), root, {
  recursive: true,
  filter: (p) => p !== electron && !p.endsWith("default_app.asar"),
});
const exe = NtExecutable.from(await readFile(electron), { ignoreCert: true });
const res = NtExecutableResource.from(exe);
const icons = await Promise.all(
  [16, 24, 32, 48, 64, 128, 256].map(async (n) =>
    Data.RawIconItem.from(
      await sharp("dist/icon.png").resize(n, n).png().toBuffer(),
      n,
      n,
      32,
    ),
  ),
);
Resource.IconGroupEntry.replaceIconsForResource(res.entries, 1, 1033, icons);
const [version] = Resource.VersionInfo.fromEntries(res.entries);
version.setStringValues(
  { lang: 1033, codepage: 1200 },
  {
    ProductName: "Storage",
    FileDescription: "Storage",
    InternalName: "Storage",
    OriginalFilename: "Storage.exe",
    ProductVersion: pkg.version,
    FileVersion: pkg.version,
  },
);
version.outputToResourceEntries(res.entries);
res.outputResource(exe);
await writeFile(join(root, "Storage.exe"), Buffer.from(exe.generate()));
await cp("dist", join(app, "dist"), { recursive: true });
await writeFile(
  join(app, "package.json"),
  JSON.stringify({
    name: "storage",
    version: pkg.version,
    main: pkg.main,
    type: "module",
  }),
);
for (const [p, meta] of Object.entries(lock.packages)) {
  if (!p.startsWith("node_modules/") || meta.link || meta.dev) continue;
  if (meta.optional && !existsSync(p)) continue;
  await access(p);
  await cp(p, join(app, p), {
    recursive: true,
    filter: (file) => !file.slice(p.length).includes("node_modules"),
  });
}
await mkdir(join(root, "bin"));
await writeFile(
  join(root, "bin", "storage.cmd"),
  '@echo off\r\nsetlocal\r\nset "ELECTRON_RUN_AS_NODE=1"\r\n"%~dp0..\\Storage.exe" "%~dp0..\\resources\\app\\dist\\storage.mjs" %*\r\n',
);
await writeFile(
  join(root, "README.txt"),
  "Extract the entire folder and run Storage.exe. CLI: bin\\storage.cmd status. Quit from the system tray before updating. Your existing library stays in %LOCALAPPDATA%\\Storage\\Library.",
);
const zip = installer ? join(release, "app.zip") : release + ".zip";
if (!local || installer)
  execFileSync("tar.exe", ["-a", "-cf", zip, "-C", release, "Storage"]);
if (installer) {
  const icon = new Data.IconFile();
  icon.icons = icons.map((data) => ({ data }));
  const ico = join(release, "setup.ico");
  await writeFile(ico, Buffer.from(icon.generate()));
  const compiler = join(
    process.env.SystemRoot,
    "Microsoft.NET",
    "Framework64",
    "v4.0.30319",
    "csc.exe",
  );
  execFileSync(
    compiler,
    [
      "/nologo",
      "/target:winexe",
      "/platform:x64",
      "/codepage:65001",
      "/reference:System.IO.Compression.dll",
      "/reference:System.IO.Compression.FileSystem.dll",
      "/resource:" + zip + ",app.zip",
      "/win32icon:" + ico,
      "/out:" + setup,
      resolve("scripts", "Setup.cs"),
    ],
    { stdio: "inherit" },
  );
  await rm(release, { recursive: true });
  if (process.argv.includes("--sign-update")) {
    const { signUpdate } = await import("./sign-update.mjs");
    await signUpdate(setup, pkg.version);
    if (process.argv.includes("--publish")) {
      const updatesDir = join(process.env.LOCALAPPDATA, "Storage", "Updates");
      await mkdir(updatesDir, { recursive: true });
      const setupName = name + "-Setup.exe";
      await copyFile(setup, join(updatesDir, setupName));
      await copyFile(
        join(dirname(setup), "storage-update.json"),
        join(updatesDir, "storage-update.json"),
      );
      for (const entry of await readdir(updatesDir)) {
        if (
          entry !== setupName &&
          /^Storage-.*-win-x64-Setup\.exe$/i.test(entry)
        ) {
          await rm(join(updatesDir, entry), { force: true }).catch(() => {});
        }
      }
      console.log("Published update to " + updatesDir);
    }
  }
} else {
  const exe = join(root, "Storage.exe");
  execFileSync(process.execPath, ["tests/test-desktop.mjs", exe], {
    stdio: "inherit",
  });
  execFileSync(
    "powershell.exe",
    [
      "-NoProfile",
      "-NonInteractive",
      "-ExecutionPolicy",
      "Bypass",
      "-File",
      resolve("scripts", "shortcut.ps1"),
      exe,
    ],
    { stdio: "inherit", windowsHide: true },
  );
}
console.log(installer ? setup : local ? root : zip);
