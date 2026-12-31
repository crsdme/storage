import type { Stats } from "node:fs";
import type { Library } from "./library";
import { createReadStream } from "node:fs";
import {
  mkdir,
  readdir,
  readFile,
  lstat,
  realpath,
  rename,
  rm,
  stat,
  writeFile,
} from "node:fs/promises";
import { tmpdir } from "node:os";
import { dirname, isAbsolute, join, relative, sep } from "node:path";
import { createHash, randomUUID } from "node:crypto";

function signature(name: string, s: Stats) {
  return JSON.stringify([name, s.ino, s.birthtimeMs, s.size, s.mtimeMs]);
}
// A retry after a crash must identify the same capture, including after an undo.
function requestId(signature: string) {
  const h = createHash("sha256")
    .update("storage-inbox:v1:" + signature)
    .digest("hex");
  return [
    h.slice(0, 8),
    h.slice(8, 12),
    "8" + h.slice(13, 16),
    "a" + h.slice(17, 20),
    h.slice(20, 32),
  ].join("-");
}

function inboxPrefFile(home: string) {
  const base = process.env.LOCALAPPDATA || tmpdir();
  const profile = createHash("sha256").update(home.toLowerCase()).digest("hex");
  return join(base, "Storage", "inbox-watch", profile + ".txt");
}

async function readSavedInboxDir(home: string): Promise<string | null> {
  try {
    const raw = (await readFile(inboxPrefFile(home), "utf8")).trim();
    return raw || null;
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== "ENOENT") throw error;
    return null;
  }
}

async function writeSavedInboxDir(home: string, target: string | null) {
  const file = inboxPrefFile(home);
  if (!target) {
    await rm(file, { force: true });
    return;
  }
  await mkdir(dirname(file), { recursive: true });
  const tmp = file + "." + randomUUID();
  try {
    await writeFile(tmp, target, { flag: "wx" });
    await rename(tmp, file);
  } finally {
    await rm(tmp, { force: true });
  }
}

async function validateWatchDir(home: string, dest: string): Promise<string> {
  const info = await lstat(dest);
  if (info.isSymbolicLink())
    throw Error("Inbox cannot be a link. / Папка не может быть ссылкой.");
  if (!info.isDirectory())
    throw Error("Choose a folder. / Выберите папку.");
  const root = await realpath(dest);
  const libRoot = await realpath(home);
  const rel = relative(libRoot, root);
  if (!isAbsolute(rel) && rel !== ".." && !rel.startsWith(".." + sep)) {
    throw Error(
      "Choose a folder outside Storage. / Выберите папку вне библиотеки.",
    );
  }
  return root;
}

export async function inbox(home: string, lib: Library, onChange?: () => void) {
  const defaultPath = join(home, "Inbox");
  await mkdir(defaultPath, { recursive: true });

  let currentPath = defaultPath;
  let custom = false;
  const saved = await readSavedInboxDir(home).catch(() => null);
  if (saved) {
    try {
      currentPath = await validateWatchDir(home, saved);
      custom = true;
    } catch {
      currentPath = defaultPath;
      custom = false;
    }
  }

  let pending = new Map<string, number>(),
    active: Promise<void> | undefined,
    lastError: string | null = null;
  const seen = new Set<string>();

  async function scan() {
    const path = currentPath;
    const next = new Map<string, number>();
    lastError = null;
    if ((await lstat(path)).isSymbolicLink())
      throw Error("Inbox cannot be a link");
    for (const entry of await readdir(path, { withFileTypes: true })) {
      const name = entry.name;
      if (
        !entry.isFile() ||
        /^(\.|~\$)|\.(tmp|crdownload|part|partial|download)$|^(desktop\.ini|thumbs\.db)$/i.test(
          name,
        )
      )
        continue;
      try {
        const src = join(path, name),
          s = await lstat(src);
        if (!s.isFile()) continue;
        const sig = signature(name, s);
        if (seen.has(sig)) continue;
        const rid = requestId(sig);
        if (!pending.has(sig)) {
          if (await lib.hasRequest(rid)) {
            seen.add(sig);
            continue;
          }
          next.set(sig, Date.now());
          continue;
        }
        if (Date.now() - pending.get(sig)! < 1500) {
          next.set(sig, pending.get(sig)!);
          continue;
        }
        const obj = await lib.store.put(createReadStream(src), s.size);
        if (signature(name, await lstat(src)) !== sig) continue;
        await lib.run(
          "import",
          { name, files: [{ name, ...obj }], requestId: rid },
          "Inbox",
        );
        onChange?.();
        seen.add(sig);
      } catch (err) {
        lastError = name + ": " + (err as Error).message;
      }
    }
    if (currentPath === path) pending = next;
  }

  function tick() {
    if (!active)
      active = scan()
        .catch((err) => {
          lastError = err.message;
        })
        .finally(() => {
          active = undefined;
        });
    return active;
  }

  async function setPath(nextPath: string | null) {
    if (nextPath === null) {
      await mkdir(defaultPath, { recursive: true });
      await writeSavedInboxDir(home, null);
      currentPath = defaultPath;
      custom = false;
    } else {
      const validated = await validateWatchDir(home, nextPath);
      if (!(await stat(validated)).isDirectory())
        throw Error("Choose a folder. / Выберите папку.");
      await writeSavedInboxDir(home, validated);
      currentPath = validated;
      custom = true;
    }
    pending = new Map();
    seen.clear();
    lastError = null;
    tick();
    return status();
  }

  const status = () => ({ path: currentPath, custom, error: lastError });
  const timer = setInterval(tick, 2000);
  tick();
  return {
    get path() {
      return currentPath;
    },
    status,
    setPath,
    async stop() {
      clearInterval(timer);
      await active;
    },
  };
}
