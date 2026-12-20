import { createHash, verify } from "node:crypto";
import { createReadStream } from "node:fs";
import { copyFile, lstat, mkdtemp, readFile, rm } from "node:fs/promises";
import { join } from "node:path";
import { z } from "zod";
import type { UpdateStatus } from "../../packages/contracts";

const { gt, valid } = require("semver") as {
  gt: (a: string, b: string) => boolean;
  valid: (v: string) => string | null;
};

export async function checkUpdate(
  folder: string,
  current: string,
  key: string,
  stage = false,
) {
  const manifest = join(folder, "storage-update.json");
  const info = await lstat(manifest).catch((error) => {
    if (error.code !== "ENOENT") throw error;
  });
  if (!info) return null;
  if (!info.isFile() || info.size > 4096) throw Error("Invalid manifest");
  const { payload, signature } = z
    .object({ payload: z.string(), signature: z.string() })
    .parse(JSON.parse(await readFile(manifest, "utf8")));
  if (
    !verify(null, Buffer.from(payload), key, Buffer.from(signature, "base64"))
  )
    throw Error("Invalid signature");
  const { version, sha256 } = z
    .object({ version: z.string(), sha256: z.string().regex(/^[0-9a-f]{64}$/) })
    .parse(JSON.parse(payload));
  if (valid(version) !== version) throw Error("Invalid version");
  if (!gt(version, current)) return null;
  const name = "Storage-" + version + "-win-x64-Setup.exe";
  const source = join(folder, name);
  if (!(await lstat(source)).isFile()) throw Error("Invalid installer");
  const dir = stage ? await mkdtemp(join(folder, "verified-")) : null;
  const path = dir ? join(dir, name) : source;
  try {
    if (dir) await copyFile(source, path);
    const hash = createHash("sha256");
    for await (const chunk of createReadStream(path)) hash.update(chunk);
    if (hash.digest("hex") !== sha256) throw Error("Invalid installer");
    return { version, path };
  } catch (error) {
    if (dir) await rm(dir, { recursive: true, force: true });
    throw error;
  }
}

export const updatesFolder = join(
  process.env.LOCALAPPDATA!,
  "Storage",
  "Updates",
);
export const current = process.env.STORAGE_BUILD_VERSION!;
export const inspectUpdate = (stage = false) =>
  checkUpdate(updatesFolder, current, process.env.STORAGE_UPDATE_KEY!, stage);

export async function updateStatus(): Promise<UpdateStatus> {
  try {
    const result = await inspectUpdate();
    return { current, available: result?.version };
  } catch {
    return { current, failed: true };
  }
}
