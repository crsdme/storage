import { createHash } from "node:crypto";
import { createWriteStream } from "node:fs";
import { mkdtemp, realpath, rm, stat } from "node:fs/promises";
import { isAbsolute, join, relative, resolve, sep } from "node:path";
import { pipeline } from "node:stream/promises";
import { call, home } from "../../packages/client";
import { savedWorkspace, workspaceRoot } from "../../packages/client/workspace";
import type { Session } from "../../packages/contracts";

function inside(root: string, path: string) {
  const rel = relative(root, path);
  return !isAbsolute(rel) && rel !== ".." && !rel.startsWith(".." + sep);
}

export async function importSource(path: string, directory = false) {
  const root = await workspaceRoot(
    process.env.STORAGE_WORKSPACE || process.cwd(),
  );
  const source = resolve(root, path);
  const denied = new Error(
    `Choose a valid ${directory ? "directory" : "file"} inside / Выберите ${directory ? "папку" : "файл"} внутри: ${root}`,
  );
  if (
    !inside(root, source) ||
    inside(home, source) ||
    source.slice(2).includes(":")
  )
    throw denied;
  const actual = await realpath(source).catch(() => null);
  if (
    !actual ||
    !inside(root, actual) ||
    inside(home, actual) ||
    !(directory
      ? (await stat(actual)).isDirectory()
      : (await stat(actual)).isFile())
  )
    throw denied;
  return actual;
}

export async function exportFile(
  session: Session,
  file: { id: string; name: string; hash: string },
) {
  const root = await workspaceRoot(
    process.env.STORAGE_WORKSPACE || (await savedWorkspace()) || process.cwd(),
  );
  if (
    /[<>:"/\\|?*\x00-\x1f]|[. ]$|^(con|prn|aux|nul|com[0-9¹²³]|lpt[0-9¹²³]) *(?:\.|$)/i.test(
      file.name,
    )
  )
    throw Error("Invalid Windows file name. / Недопустимое имя файла Windows.");
  const ticket = await call(session, "exportFile", file, "MCP");
  const dir = await mkdtemp(join(root, "Storage-"));
  const path = join(dir, file.name);
  try {
    const response = await fetch(session.origin + ticket.url, {
      redirect: "error",
    });
    if (!response.ok || !response.body)
      throw Error("Download failed. / Ошибка загрузки.");
    const hash = createHash("sha256");
    let size = 0;
    await pipeline(
      async function* () {
        for await (const chunk of response.body!) {
          hash.update(chunk);
          size += chunk.length;
          yield chunk;
        }
      },
      createWriteStream(path, { flags: "wx" }),
    );
    if (hash.digest("hex") !== file.hash)
      throw Error("Checksum mismatch. / Контрольная сумма не совпала.");
    return { path, size };
  } catch (error) {
    await rm(dir, { recursive: true, force: true });
    throw error;
  }
}
