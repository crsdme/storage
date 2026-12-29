import { copyFile, mkdir, readdir, readFile, rm } from "node:fs/promises";
import { existsSync } from "node:fs";
import { join, resolve } from "node:path";

const pkg = JSON.parse(await readFile("package.json", "utf8"));
const setupName = `Storage-${pkg.version}-win-x64-Setup.exe`;
const blockmapName = `${setupName}.blockmap`;
const releaseDir = resolve("release");
const updatesDir = join(process.env.LOCALAPPDATA, "Storage", "Updates");

for (const file of [setupName, "latest.yml"]) {
  if (!existsSync(join(releaseDir, file))) {
    throw Error(`Missing ${file} in release/. Run npm run installer first.`);
  }
}

await mkdir(updatesDir, { recursive: true });
for (const entry of await readdir(updatesDir)) {
  if (
    entry !== setupName &&
    entry !== blockmapName &&
    /^Storage-.*-Setup\.exe(\.blockmap)?$/i.test(entry)
  ) {
    await rm(join(updatesDir, entry), { force: true }).catch(() => {});
  }
}

await copyFile(join(releaseDir, setupName), join(updatesDir, setupName));
if (existsSync(join(releaseDir, blockmapName))) {
  await copyFile(join(releaseDir, blockmapName), join(updatesDir, blockmapName));
}
await copyFile(join(releaseDir, "latest.yml"), join(updatesDir, "latest.yml"));

console.log(
  `Local update ${pkg.version} copied to ${updatesDir}. Click Check in Storage.`,
);
