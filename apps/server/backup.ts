import type {
  Session,
  Archive,
  Reminder,
  Card,
} from "../../packages/contracts";
import {
  copyFile,
  mkdir,
  readFile,
  writeFile,
  rename,
  mkdtemp,
  lstat,
  realpath,
} from "node:fs/promises";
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
async function copyObjects(data: Archive, src: string, dest: string) {
  if (data.version !== 1) throw Error("Unknown backup format");
  const hashes = new Set<string>();
  for (const card of [
    ...data.cards.map((r) => r.data),
    ...data.events.map((r) => r.previous),
  ]) {
    for (const file of card?.files ?? [])
      hashes.add(attachment.parse(file).hash);
  }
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
export async function backup(home: string, dest: string, session: Session) {
  const res = await fetch(session.origin + "/api", {
    method: "POST",
    headers: { Authorization: "Bearer " + session.key },
    body: JSON.stringify({ op: "backup" }),
  });
  if (!res.ok) throw Error(await res.text());
  const data = (await res.json()) as Archive;
  const tmp = await target(home, dest);
  const count = await copyObjects(data, home, tmp);
  const file = join(tmp, "library.json");
  await writeFile(file, JSON.stringify(data), { flush: true });
  await writeFile(join(tmp, "library.sha256"), await digest(file));
  await rename(tmp, dest);
  return { dest, objects: count, cards: data.cards.length };
}
export async function restore(src: string, dest: string) {
  const file = join(src, "library.json");
  if (
    (await digest(file)) !==
    (await readFile(join(src, "library.sha256"), "utf8"))
  )
    throw Error("Backup checksum mismatch");
  const data = JSON.parse(await readFile(file, "utf8"));
  const tmp = await target(src, dest);
  const count = await copyObjects(data, src, tmp);
  const lib = await (await import("./library")).library(tmp);
  try {
    await lib.restoreData(data);
  } finally {
    await lib.close();
  }
  await rename(tmp, dest);
  return { dest, objects: count, cards: data.cards.length };
}
