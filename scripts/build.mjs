import pkg from "../package.json" with { type: "json" };
import { build } from "esbuild";
import { build as viteBuild } from "vite";
import { existsSync } from "node:fs";
import { copyFile, mkdir, writeFile } from "node:fs/promises";
import { Data } from "resedit";
import sharp from "sharp";

const args = new Set(process.argv.slice(2));
const skipWeb = args.has("--no-web");
const cleanAssets = args.has("--clean-assets");

await Promise.all([
  mkdir("dist/bin", { recursive: true }),
  mkdir("dist/fonts", { recursive: true }),
]);

async function ensureFonts() {
  const fonts = [
    [
      "node_modules/@fontsource-variable/inter/files/inter-latin-wght-normal.woff2",
      "dist/fonts/inter-latin.woff2",
    ],
    [
      "node_modules/@fontsource-variable/inter/files/inter-cyrillic-wght-normal.woff2",
      "dist/fonts/inter-cyrillic.woff2",
    ],
  ];
  await Promise.all(
    fonts
      .filter(([, dest]) => cleanAssets || !existsSync(dest))
      .map(([src, dest]) => copyFile(src, dest)),
  );
}

async function ensureIcons() {
  if (!cleanAssets && existsSync("dist/icon.png") && existsSync("dist/icon.ico")) {
    return;
  }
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
}

async function ensureBin() {
  const dest = "dist/bin/storage.cmd";
  if (!cleanAssets && existsSync(dest)) return;
  await writeFile(
    dest,
    '@echo off\r\nsetlocal\r\nset "ELECTRON_RUN_AS_NODE=1"\r\nif exist "%~dp0..\\app.asar.unpacked\\dist\\storage.mjs" (\r\n  "%~dp0..\\..\\Storage.exe" "%~dp0..\\app.asar.unpacked\\dist\\storage.mjs" %*\r\n) else (\r\n  "%~dp0..\\..\\Storage.exe" "%~dp0..\\app\\dist\\storage.mjs" %*\r\n)\r\n',
  );
}

async function buildWeb() {
  if (skipWeb) return;
  await viteBuild();
  await copyFile("dist/web/index.html", "Storage.html");
}

const bundles = [
  ["apps/cli/index.ts", "storage", "esm"],
  ["apps/server/library.ts", "library", "esm"],
  ["apps/server/attachment-text.ts", "attachment-text", "esm"],
  ["apps/server/backup.ts", "backup", "esm"],
  ["apps/server/auto-backup.ts", "auto-backup", "esm"],
  ["apps/server/file-export.ts", "file-export", "esm"],
  ["apps/server/reminders.ts", "reminders", "esm"],
  ["apps/desktop/main.ts", "main", "cjs"],
  ["apps/desktop/preload.ts", "preload", "cjs"],
];

await Promise.all([
  ensureFonts(),
  ensureIcons(),
  ensureBin(),
  buildWeb(),
  ...bundles.map(([source, name, format]) =>
    build({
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
    }),
  ),
]);
