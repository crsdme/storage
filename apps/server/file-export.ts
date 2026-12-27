import { createHash, randomUUID } from "node:crypto";
import {
  copyFile,
  mkdir,
  readFile,
  realpath,
  rename,
  rm,
  stat,
  writeFile,
} from "node:fs/promises";
import { tmpdir } from "node:os";
import { dirname, extname, isAbsolute, join, relative, sep } from "node:path";
import type {
  Card,
  FileExportReport,
  FileLayout,
  Session,
} from "../../packages/contracts";
import { digest } from "./objects";

type FileFolder = FileLayout["folders"][number];

const WINDOWS_RESERVED = /^(con|prn|aux|nul|com[1-9¹²³]|lpt[1-9¹²³])(\.|$)/i;
const MAX_SEGMENT = 120;

function preferenceFile(home: string) {
  const base = process.env.LOCALAPPDATA || tmpdir();
  const profile = createHash("sha256").update(home.toLowerCase()).digest("hex");
  return join(base, "Storage", "file-exports", profile + ".txt");
}

export async function assertOutsideLibrary(home: string, dest: string) {
  const root = await realpath(dest);
  const libRoot = await realpath(home);
  const rel = relative(libRoot, root);
  if (
    (!isAbsolute(rel) && rel !== ".." && !rel.startsWith(".." + sep)) ||
    !(await stat(root)).isDirectory()
  ) {
    throw Error(
      "Choose a folder outside Storage. / Выберите папку вне библиотеки.",
    );
  }
  return root;
}

export async function savedFileExportDir(home: string) {
  try {
    return (await readFile(preferenceFile(home), "utf8")).trim() || null;
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== "ENOENT") throw error;
    return null;
  }
}

export async function saveFileExportDir(home: string, path: string | null) {
  const file = preferenceFile(home);
  if (!path) {
    await rm(file, { force: true });
    return null;
  }
  const root = await assertOutsideLibrary(home, path);
  await mkdir(dirname(file), { recursive: true });
  const tmp = file + "." + randomUUID();
  try {
    await writeFile(tmp, root, { flag: "wx" });
    await rename(tmp, file);
  } finally {
    await rm(tmp, { force: true });
  }
  return root;
}

function cleanSegment(raw: string, fallback: string) {
  const cleaned = Array.from(
    raw
      .replace(/[<>:"/\\|?*\u0000-\u001f]/g, "_")
      .trim()
      .replace(/[. ]+$/, ""),
  )
    .slice(0, MAX_SEGMENT)
    .join("")
    .replace(/[. ]+$/, "");
  if (!cleaned || cleaned === "." || cleaned === "..") return fallback;
  return WINDOWS_RESERVED.test(cleaned) ? "_" + cleaned : cleaned;
}

function splitFileName(raw: string) {
  const ext = extname(raw);
  const safeExt =
    ext && ext.length <= 24 && !/[<>:"/\\|?*\u0000-\u001f]/.test(ext)
      ? ext.replace(/[. ]+$/, "")
      : "";
  const stemRaw = safeExt ? raw.slice(0, raw.length - ext.length) : raw;
  const maxStem = Math.max(1, MAX_SEGMENT - safeExt.length);
  const cleanedStem = Array.from(
    stemRaw
      .replace(/[<>:"/\\|?*\u0000-\u001f]/g, "_")
      .trim()
      .replace(/[. ]+$/, ""),
  )
    .slice(0, maxStem)
    .join("")
    .replace(/[. ]+$/, "");
  const stem =
    !cleanedStem || cleanedStem === "." || cleanedStem === ".."
      ? "file"
      : WINDOWS_RESERVED.test(cleanedStem)
        ? "_" + cleanedStem
        : cleanedStem;
  return { stem, ext: safeExt };
}

function uniqueName(
  used: Set<string>,
  stem: string,
  ext = "",
): string {
  let candidate = stem + ext;
  let counter = 2;
  while (used.has(candidate.toLowerCase())) {
    const suffix = ` (${counter++})`;
    const trimmedStem = Array.from(stem)
      .slice(0, Math.max(1, MAX_SEGMENT - ext.length - suffix.length))
      .join("")
      .replace(/[. ]+$/, "");
    candidate = (trimmedStem || "item") + suffix + ext;
  }
  used.add(candidate.toLowerCase());
  return candidate;
}

async function fetchSync(session: Session) {
  const res = await fetch(session.origin + "/api", {
    method: "POST",
    headers: { Authorization: "Bearer " + session.key },
    body: JSON.stringify({ op: "sync", arg: {} }),
  });
  if (!res.ok) throw Error(await res.text());
  return (await res.json()) as {
    items: Card[];
    fileLayout?: FileLayout;
  };
}

export async function exportFilesTree(
  home: string,
  dest: string,
  session: Session,
): Promise<FileExportReport> {
  const root = await assertOutsideLibrary(home, dest);
  const snap = await fetchSync(session);
  const folders: FileFolder[] = snap.fileLayout?.folders ?? [];
  const byId = new Map(folders.map((f) => [f.id, f]));

  // Track used case-insensitive entry names per directory ("" = root).
  const usedNames = new Map<string, Set<string>>();
  const namesIn = (dirId: string) => {
    let set = usedNames.get(dirId);
    if (!set) {
      set = new Set<string>();
      usedNames.set(dirId, set);
    }
    return set;
  };

  // Resolve folder paths deterministically, parent before children.
  const childrenByParent = new Map<string, FileFolder[]>();
  for (const folder of folders) {
    const parentId = folder.parent && byId.has(folder.parent) ? folder.parent : "";
    const list = childrenByParent.get(parentId) ?? [];
    list.push(folder);
    childrenByParent.set(parentId, list);
  }
  for (const list of childrenByParent.values()) {
    list.sort(
      (a, b) =>
        a.name.toLowerCase().localeCompare(b.name.toLowerCase()) ||
        a.id.localeCompare(b.id),
    );
  }

  const folderPaths = new Map<string, string>([["", root]]);
  const queue: string[] = [""];
  let createdFolders = 0;
  while (queue.length) {
    const parentId = queue.shift()!;
    const parentPath = folderPaths.get(parentId)!;
    const used = namesIn(parentId);
    for (const child of childrenByParent.get(parentId) ?? []) {
      const safe = uniqueName(used, cleanSegment(child.name, "folder"));
      const fullPath = join(parentPath, safe);
      await mkdir(fullPath, { recursive: true });
      folderPaths.set(child.id, fullPath);
      createdFolders++;
      queue.push(child.id);
    }
  }

  // Collect all attachments deterministically.
  const entries = snap.items
    .flatMap((card) =>
      card.files.map((file, index) => ({
        cardId: card.id,
        index,
        file,
        dirId:
          file.container && folderPaths.has(file.container)
            ? file.container
            : "",
      })),
    )
    .sort(
      (a, b) =>
        a.dirId.localeCompare(b.dirId) ||
        a.file.name.toLowerCase().localeCompare(b.file.name.toLowerCase()) ||
        String(a.cardId).localeCompare(String(b.cardId)) ||
        a.index - b.index,
    );

  let written = 0;
  let unchanged = 0;
  for (const entry of entries) {
    const hash = entry.file.hash;
    if (!hash) continue;
    const srcPath = join(home, "objects", hash.slice(0, 2), hash);
    const dirPath = folderPaths.get(entry.dirId)!;
    const { stem, ext } = splitFileName(entry.file.name);
    const fileName = uniqueName(namesIn(entry.dirId), stem, ext);
    const targetPath = join(dirPath, fileName);

    let same = false;
    try {
      const info = await stat(targetPath);
      if (info.isFile() && (await digest(targetPath)) === hash) same = true;
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code !== "ENOENT") throw error;
    }
    if (same) {
      unchanged++;
      continue;
    }

    const tmp = join(dirPath, `.storage-export-${randomUUID()}.tmp`);
    try {
      await copyFile(srcPath, tmp);
      if ((await digest(tmp)) !== hash)
        throw Error("Object checksum mismatch: " + hash);
      await rename(tmp, targetPath);
    } catch (error) {
      await rm(tmp, { force: true, maxRetries: 3 });
      throw error;
    }
    written++;
  }

  return {
    dest: root,
    folders: createdFolders,
    files: written + unchanged,
    written,
    unchanged,
  };
}
