import pkg from "../package.json" with { type: "json" };
import { build } from "esbuild";
import { build as viteBuild } from "vite";
import { copyFile, mkdir, readFile } from "node:fs/promises";
import sharp from "sharp";
await mkdir("dist", { recursive: true });
const updateKey = await readFile("scripts/update-public.pem", "utf8");
await viteBuild();
await copyFile("dist/web/index.html", "Storage.html");
const png = await sharp(
  Buffer.from(
    `<svg viewBox="0 0 128 128" width="256" height="256" xmlns="http://www.w3.org/2000/svg"><rect x="3" y="3" width="122" height="122" rx="29" fill="#131623"/><g stroke="#8db4ff" stroke-width="7" stroke-linejoin="round" stroke-linecap="round" fill="none"><path d="M20 44L64 23L108 44L64 65Z" fill="#315bc2"/><path d="M20 65L64 86L108 65M20 86L64 107L108 86"/></g></svg>`,
  ),
)
  .png()
  .toFile("dist/icon.png");
for (const [source, name, format] of [
  ["apps/cli/index.ts", "storage", "esm"],
  ["apps/server/library.ts", "library", "esm"],
  ["apps/server/attachment-text.ts", "attachment-text", "esm"],
  ["apps/server/backup.ts", "backup", "esm"],
  ["apps/server/reminders.ts", "reminders", "esm"],
  ["apps/desktop/main.ts", "main", "cjs"],
  ["apps/desktop/preload.ts", "preload", "cjs"],
]) {
  await build({
    entryPoints: [source],
    bundle: true,
    define: {
      "process.env.STORAGE_BUILD_VERSION": JSON.stringify(pkg.version),
      "process.env.STORAGE_UPDATE_KEY": JSON.stringify(updateKey),
    },
    packages: "external",
    platform: "node",
    target: "node24",
    format,
    outfile: "dist/" + name + (format === "esm" ? ".mjs" : ".cjs"),
  });
}
