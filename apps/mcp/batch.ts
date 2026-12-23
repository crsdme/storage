import { randomUUID } from "node:crypto";
import { readdir, stat } from "node:fs/promises";
import { join } from "node:path";
import { z } from "zod";
import { call, connect } from "../../packages/client";
import { uploadFile } from "../../packages/client/upload";
import { importSource } from "./files";

const path = z.string().min(1).max(32767);
const item = z
  .object({
    path,
    name: z.string().trim().min(1).max(512).optional(),
    body: z.string().max(10000).optional(),
  })
  .strict();
export const destination = z.string().trim().min(1).max(2048).optional();
export const batchSchema = z
  .object({
    directory: path.optional(),
    latest: z.number().int().min(1).max(100).optional(),
    files: z
      .array(z.union([path, item]))
      .min(1)
      .max(100)
      .optional(),
    destination,
    model: z.string().trim().min(1).max(96).optional(),
  })
  .strict();

export async function fileSession(script: string) {
  const session = await connect(script);
  if (!(await call(session, "ping")).batchImport)
    throw Error(
      "Restart the updated Storage server. / Перезапустите обновлённый сервер Storage.",
    );
  return session;
}

export async function targetFolder(
  session: Awaited<ReturnType<typeof connect>>,
  path?: string,
) {
  if (!path) return undefined;
  const { id } = await call(
    session,
    "fileFolders",
    { path, create: true },
    "MCP",
  );
  if (!id) throw Error("Missing folder. / Папка не найдена.");
  return id;
}

async function photos(directory: string, latest?: number) {
  const root = await importSource(directory, true);
  const entries = (await readdir(root, { withFileTypes: true }))
    .filter(
      (e) =>
        e.isFile() &&
        /\.(avif|bmp|gif|heic|heif|jpe?g|png|tiff?|webp)$/i.test(e.name),
    )
    .map((e) => ({ path: join(root, e.name) }));
  if (!latest) {
    if (entries.length > 100)
      throw Error(
        "Over 100 photos. Select files or latest. / Больше 100 фото. Укажите files или latest.",
      );
    return entries;
  }
  const timed = [];
  for (const entry of entries)
    timed.push({ ...entry, time: (await stat(entry.path)).mtimeMs });
  return timed
    .sort((a, b) => b.time - a.time || a.path.localeCompare(b.path))
    .slice(0, latest);
}

export async function importBatch(
  script: string,
  args: z.infer<typeof batchSchema>,
) {
  if (!!args.directory === !!args.files || (args.latest && !args.directory))
    throw Error(
      "Use directory with optional latest, or files. / Укажите directory с необязательным latest либо files.",
    );
  const items: z.infer<typeof item>[] = args.files
    ? args.files.map((f) => (typeof f === "string" ? { path: f } : f))
    : await photos(args.directory!, args.latest);
  if (!items.length) throw Error("No photos found. / Фотографии не найдены.");
  const session = await fileSession(script);
  const operationId = randomUUID();
  const container = await targetFolder(session, args.destination);
  let imported = 0,
    skipped = 0;
  const failed: number[] = [];
  const errors: { index: number; file: string; error: string }[] = [];
  for (const [index, entry] of items.entries()) {
    try {
      const source = await importSource(entry.path);
      const file = await uploadFile(session, source);
      const result = await call(
        session,
        "import",
        {
          name: entry.name ?? file.name,
          body: entry.body ?? "",
          model: args.model,
          files: [{ ...file, container }],
          operationId,
          skipExisting: true,
        },
        "MCP",
      );
      if (result.skipped) skipped++;
      else imported++;
    } catch (err) {
      failed.push(index);
      const detail = {
        index,
        file: entry.path.slice(-160),
        error: String(err).slice(0, 160),
      };
      if (Buffer.byteLength(JSON.stringify([...errors, detail])) <= 3400)
        errors.push(detail);
    }
  }
  return {
    total: items.length,
    imported,
    skipped,
    failed,
    ...(failed.length ? { errors } : {}),
  };
}
