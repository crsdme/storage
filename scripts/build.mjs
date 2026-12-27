import pkg from "../package.json" with { type: "json" };
import { build } from "esbuild";
import { build as viteBuild } from "vite";
import { copyFile, mkdir, writeFile } from "node:fs/promises";
import { Data } from "resedit";
import sharp from "sharp";

await mkdir("dist/bin", { recursive: true });
await viteBuild();
await copyFile("dist/web/index.html", "Storage.html");

const iconSvg = Buffer.from(
  `<svg viewBox="0 0 128 128" width="256" height="256" xmlns="http://www.w3.org/2000/svg"><rect x="3" y="3" width="122" height="122" rx="29" fill="#131623"/><g stroke="#8db4ff" stroke-width="7" stroke-linejoin="round" stroke-linecap="round" fill="none"><path d="M20 44L64 23L108 44L64 65Z" fill="#315bc2"/><path d="M20 65L64 86L108 65M20 86L64 107L108 86"/></g></svg>`,
);
await sharp(iconSvg).png().toFile("dist/icon.png");

const ico = new Data.IconFile();
ico.icons = (
  await Promise.all(
    [16, 24, 32, 48, 64, 128, 256].map(async (n) =>
      Data.RawIconItem.from(
        await sharp("dist/icon.png").resize(n, n).png().toBuffer(),
        n,
        n,
        32,
      ),
    ),
  )
).map((data) => ({ data }));
await writeFile("dist/icon.ico", Buffer.from(ico.generate()));

await writeFile(
  "dist/bin/storage.cmd",
  '@echo off\r\nsetlocal\r\nset "ELECTRON_RUN_AS_NODE=1"\r\n"%~dp0..\\..\\Storage.exe" "%~dp0..\\app\\dist\\storage.mjs" %*\r\n',
);

for (const [source, name, format] of [
  ["apps/cli/index.ts", "storage", "esm"],
  ["apps/server/library.ts", "library", "esm"],
  ["apps/server/attachment-text.ts", "attachment-text", "esm"],
  ["apps/server/backup.ts", "backup", "esm"],
  ["apps/server/file-export.ts", "file-export", "esm"],
  ["apps/server/reminders.ts", "reminders", "esm"],
  ["apps/desktop/main.ts", "main", "cjs"],
  ["apps/desktop/preload.ts", "preload", "cjs"],
]) {
  await build({
    entryPoints: [source],
    bundle: true,
    define: {
      "process.env.STORAGE_BUILD_VERSION": JSON.stringify(pkg.version),
    },
    packages: "external",
    platform: "node",
    target: "node24",
    format,
    outfile: "dist/" + name + (format === "esm" ? ".mjs" : ".cjs"),
  });
}
