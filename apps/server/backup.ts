import type {
  Session,
  Archive,
  BackupReport,
  IntegrityReport,
} from "../../packages/contracts";
import {
  copyFile,
  readdir,
  rm,
  mkdir,
  readFile,
  writeFile,
  rename,
  mkdtemp,
  lstat,
  realpath,
} from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, dirname, relative, sep, isAbsolute } from "node:path";
import { digest, attachment } from "./objects";

async function target(src: string, dest: string) {
  const parent = await realpath(dirname(dest));
  const rel = relative(await realpath(src), parent);
  if (!isAbsolute(rel) && rel !== ".." && !rel.startsWith(".." + sep))
    throw Error("Choose a destination outside the source");
  try {
    await lstat(dest);
    throw Error("Destination exists");
  } catch (e) {
    if (e.code !== "ENOENT") throw e;
  }
  return mkdtemp(join(parent, ".storage-partial-"));
}
async function publish<T>(
  src: string,
  dest: string,
  build: (tmp: string) => Promise<T>,
) {
  const tmp = await target(src, dest);
  try {
    const result = await build(tmp);
    await rename(tmp, dest);
    return result;
  } catch (error) {
    // Only remove the private directory allocated by this invocation.
    await rm(tmp, { recursive: true, force: true, maxRetries: 3 });
    throw error;
  }
}
function referenced(data: Archive) {
  if (data.version !== 1) throw Error("Unknown backup format");
  const hashes = new Set<string>();
  for (const card of [
    ...data.cards.map((r) => r.data),
    ...data.events.map((r) => r.previous),
    ...(data.proposals ?? [])
      .filter((r) => r.status === "pending")
      .map((r) => r.payload),
  ]) {
    for (const file of card?.files ?? [])
      hashes.add(attachment.parse(file).hash);
  }
  return hashes;
}
export async function check(
  home: string,
  session: Session,
): Promise<IntegrityReport> {
  const hashes = referenced(await archive(session));
  const missing: string[] = [],
    corrupt: string[] = [],
    unreferenced: string[] = [];
  const root = join(home, "objects");
  for (const hash of hashes) {
    try {
      if ((await digest(join(root, hash.slice(0, 2), hash))) !== hash)
        corrupt.push(hash);
    } catch (e) {
      if ((e as NodeJS.ErrnoException).code !== "ENOENT") throw e;
      missing.push(hash);
    }
  }
  try {
    for (const dir of await readdir(root, { withFileTypes: true })) {
      if (!dir.isDirectory() || !/^[a-f0-9]{2}$/.test(dir.name)) continue;
      for (const file of await readdir(join(root, dir.name), {
        withFileTypes: true,
      })) {
        if (
          file.isFile() &&
          file.name.startsWith(dir.name) &&
          /^[a-f0-9]{64}$/.test(file.name) &&
          !hashes.has(file.name)
        )
          unreferenced.push(file.name);
      }
    }
  } catch (e) {
    if ((e as NodeJS.ErrnoException).code !== "ENOENT") throw e;
  }
  return { referenced: hashes.size, missing, corrupt, unreferenced };
}
async function copyObjects(data: Archive, src: string, dest: string) {
  const hashes = referenced(data);
  for (const hash of hashes) {
    const sub = join("objects", hash.slice(0, 2));
    await mkdir(join(dest, sub), { recursive: true });
    const file = join(dest, sub, hash);
    await copyFile(join(src, sub, hash), file);
    if ((await digest(file)) !== hash)
      throw Error("Object checksum mismatch: " + hash);
  }
  return hashes.size;
}
async function archive(session: Session) {
  const res = await fetch(session.origin + "/api", {
    method: "POST",
    headers: { Authorization: "Bearer " + session.key },
    body: JSON.stringify({ op: "backup" }),
  });
  if (!res.ok) throw Error(await res.text());
  return (await res.json()) as Archive;
}
export async function backup(home: string, dest: string, session: Session) {
  const data = await archive(session);
  return publish(home, dest, async (tmp) => {
    const count = await copyObjects(data, home, tmp);
    const file = join(tmp, "library.json");
    await writeFile(file, JSON.stringify(data), { flush: true });
    await writeFile(join(tmp, "library.sha256"), await digest(file));

    return { dest, objects: count, cards: data.cards.length };
  });
}
async function readBackup(src: string): Promise<Archive> {
  const file = join(src, "library.json");
  if (
    (await digest(file)) !==
    (await readFile(join(src, "library.sha256"), "utf8")).trim()
  )
    throw Error("Backup checksum mismatch");
  const data = JSON.parse(await readFile(file, "utf8")) as Archive;
  if (data.version !== 1) throw Error("Unknown backup format");
  return data;
}
export async function restore(src: string, dest: string) {
  const data = await readBackup(src);
  return copyLibrary(src, dest, data);
}
export async function verifyBackup(src: string) {
  const data = await readBackup(src);
  const hashes = referenced(data);
  const root = join(src, "objects");
  for (const hash of hashes) {
    try {
      if ((await digest(join(root, hash.slice(0, 2), hash))) !== hash)
        throw Error("Object checksum mismatch: " + hash);
    } catch (e) {
      if ((e as NodeJS.ErrnoException).code === "ENOENT")
        throw Error("Missing object: " + hash);
      throw e;
    }
  }
  const probe = await mkdtemp(join(tmpdir(), "storage-verify-"));
  try {
    const dest = join(probe, "library");
    const restored = await copyLibrary(src, dest, data);
    const lib = await (await import("./library")).library(dest);
    try {
      const snap = (await lib.run("sync")) as {
        items: unknown[];
        folders: unknown[];
      };
      if (
        snap.items.length !== data.cards.length ||
        snap.folders.length !== data.folders.length
      )
        throw Error("Restored library count mismatch");
    } finally {
      await lib.close();
    }
    return {
      src,
      cards: data.cards.length,
      objects: restored.objects,
      folders: data.folders.length,
      verified: true as const,
    };
  } finally {
    await rm(probe, { recursive: true, force: true, maxRetries: 5 });
  }
}
export async function backupAndVerify(
  home: string,
  dest: string,
  session: Session,
): Promise<BackupReport> {
  const health = await check(home, session);
  if (health.missing.length || health.corrupt.length)
    throw Error(
      `Library integrity check failed (missing: ${health.missing.length}, corrupt: ${health.corrupt.length})`,
    );
  await backup(home, dest, session);
  const verified = await verifyBackup(dest);
  return {
    dest,
    cards: verified.cards,
    objects: verified.objects,
    folders: verified.folders,
    unreferenced: health.unreferenced.length,
    verified: true,
  };
}
export async function exportArchive(
  home: string,
  destFile: string,
  session: Session,
) {
  const parent = await realpath(dirname(destFile));
  const rel = relative(await realpath(home), parent);
  if (!isAbsolute(rel) && rel !== ".." && !rel.startsWith(".." + sep))
    throw Error("Choose a destination outside the source");
  const data = await archive(session);
  const tmp = join(parent, `.storage-export-${Date.now()}-${process.pid}.tmp`);
  try {
    await writeFile(tmp, JSON.stringify(data, null, 2) + "\n", { flush: true });
    await rename(tmp, destFile);
  } catch (error) {
    await rm(tmp, { force: true, maxRetries: 3 });
    throw error;
  }
  return {
    file: destFile,
    cards: data.cards.length,
    folders: data.folders.length,
  };
}

export async function copyLibrary(src: string, dest: string, data: Archive) {
  return publish(src, dest, async (tmp) => {
    const count = await copyObjects(data, src, tmp);
    const lib = await (await import("./library")).library(tmp);
    try {
      await lib.restoreData(data);
    } finally {
      await lib.close();
    }

    return { dest, objects: count, cards: data.cards.length };
  });
}
