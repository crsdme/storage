import type { Transaction } from "@electric-sql/pglite";
import type { Card } from "../../packages/contracts";
import { createHash, randomUUID } from "node:crypto";
import { createReadStream, createWriteStream } from "node:fs";
import {
  mkdir,
  link,
  stat,
  unlink,
  readFile,
  rename,
  readdir,
} from "node:fs/promises";
import { join } from "node:path";
import { pipeline } from "node:stream/promises";
import { Transform } from "node:stream";
import { z } from "zod";

let sharpLoader: Promise<(typeof import("sharp"))["default"]> | undefined;
function loadSharp() {
  if (!sharpLoader) {
    sharpLoader = import("sharp").then((mod) => {
      const sharp = mod.default;
      sharp.cache(false);
      sharp.concurrency(1);
      return sharp;
    });
  }
  return sharpLoader;
}

const hash = z.string().regex(/^[a-f0-9]{64}$/);
export const attachment = z.object({
  name: z.string().trim().min(1).max(512),
  hash,
  size: z.number().int().nonnegative(),
});
export async function digest(path: string) {
  const h = createHash("sha256");
  for await (const chunk of createReadStream(path)) h.update(chunk);
  return h.digest("hex");
}
export async function objects(home: string) {
  const staging = join(home, "staging"),
    cache = join(home, "cache"),
    root = join(home, "objects");
  for (const dir of [staging, cache, root])
    await mkdir(dir, { recursive: true });
  // Only the process holding this library's exclusive lock reaches startup.
  for (const name of await readdir(staging)) {
    if (/^storage-[a-f0-9-]{36}\.part$/.test(name))
      await unlink(join(staging, name));
  }
  const path = (h: string) => join(root, hash.parse(h).slice(0, 2), h);
  async function put(
    source: AsyncIterable<Uint8Array> | Buffer[],
    expected: number,
  ) {
    const tmp = join(staging, "storage-" + randomUUID() + ".part");
    const sha = createHash("sha256");
    let size = 0;
    try {
      await pipeline(
        source,
        new Transform({
          transform(chunk, _, cb) {
            size += chunk.length;
            sha.update(chunk);
            cb(null, chunk);
          },
        }),
        createWriteStream(tmp, { flags: "wx", flush: true }),
      );
      if (expected !== undefined && size !== expected)
        throw Error("Incomplete upload");
      const h = sha.digest("hex");
      await mkdir(join(root, h.slice(0, 2)), { recursive: true });
      // Publish only complete files. Concurrent writers cannot replace an existing object.
      try {
        await link(tmp, path(h));
      } catch (e) {
        if (e.code !== "EEXIST") throw e;
        if ((await digest(path(h))) !== h) throw Error("Damaged object: " + h);
      }
      return { hash: h, size };
    } finally {
      await unlink(tmp).catch((e) => {
        if (e.code !== "ENOENT") throw e;
      });
    }
  }
  async function verify(f: z.infer<typeof attachment>) {
    if ((await stat(path(f.hash))).size !== f.size)
      throw Error("Invalid object size");
  }
  const pendingPreviews = new Map<string, Promise<string>>();
  const previewQueue: Array<() => void> = [];
  let activePreviews = 0;
  async function withPreviewSlot<T>(task: () => Promise<T>): Promise<T> {
    if (activePreviews >= 2)
      await new Promise<void>((resolve) => previewQueue.push(resolve));
    activePreviews++;
    try {
      return await task();
    } finally {
      activePreviews--;
      previewQueue.shift()?.();
    }
  }
  async function previewPath(h: string, gallery = false) {
    const src = path(h),
      dest = join(cache, h + (gallery ? "-gallery.webp" : ".webp"));
    try {
      await stat(dest);
      return dest;
    } catch (e) {
      if (e.code !== "ENOENT") throw e;
    }
    const existing = pendingPreviews.get(dest);
    if (existing) return existing;
    const job = withPreviewSlot(async () => {
      try {
        await stat(dest);
        return dest;
      } catch (e) {
        if (e.code !== "ENOENT") throw e;
      }
      const sharp = await loadSharp();
      const image = sharp(src, { limitInputPixels: 50000000 });
      const meta = await image.metadata();
      if (!["jpeg", "png", "webp", "gif", "avif", "heif"].includes(meta.format))
        throw Error("No preview");
      const tmp = join(staging, "storage-" + randomUUID() + ".part");
      try {
        await image
          .autoOrient()
          .resize(gallery ? 2560 : 640, gallery ? 1600 : 480, {
            fit: "inside",
            withoutEnlargement: true,
          })
          .webp({ quality: 81 })
          .toFile(tmp);
        await rename(tmp, dest);
      } catch (e) {
        await unlink(tmp).catch((err) => {
          if (err.code !== "ENOENT") throw err;
        });
        throw e;
      }
      return dest;
    }).finally(() => {
      pendingPreviews.delete(dest);
    });
    pendingPreviews.set(dest, job);
    return job;
  }
  async function preview(h: string, gallery = false) {
    return readFile(await previewPath(h, gallery));
  }
  return { put, verify, path, preview, previewPath };
}

export async function migrate(
  tx: Transaction,
  store: Awaited<ReturnType<typeof objects>>,
) {
  // Rewrite the live and undo records together so both formats remain recoverable on failure.
  for (const [table, key, column] of [
    ["cards", "id", "data"],
    ["events", "seq", "previous"],
  ]) {
    const rows = (
      await tx.query<{ k: string | number; doc: Card }>(
        `select ${key} as k,${column} as doc from ${table} where jsonb_path_exists(${column}, '$.files[*].url')`,
      )
    ).rows;
    for (const { k, doc } of rows) {
      for (const f of doc.files) {
        if (!f.url) continue;
        const match = /^data:[^,]*;base64,([a-zA-Z0-9+/]*={0,2})$/.exec(f.url);
        if (!match) throw Error("Invalid legacy attachment");
        const bytes = Buffer.from(match[1], "base64");
        if (bytes.toString("base64") !== match[1])
          throw Error("Incomplete legacy attachment");
        Object.assign(f, await store.put([bytes], bytes.length));
        delete f.url;
      }
      await tx.query(`update ${table} set ${column}=$1 where ${key}=$2`, [
        JSON.stringify(doc),
        k,
      ]);
    }
  }
}
