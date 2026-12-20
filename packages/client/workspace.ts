import { createHash, randomUUID } from "node:crypto";
import {
  mkdir,
  readFile,
  realpath,
  rename,
  rm,
  stat,
  writeFile,
} from "node:fs/promises";
import { dirname, join, relative, isAbsolute, sep } from "node:path";
import { home } from "./index";

function preference() {
  const profile = createHash("sha256").update(home.toLowerCase()).digest("hex");
  return join(
    process.env.LOCALAPPDATA!,
    "Storage",
    "workspaces",
    profile + ".txt",
  );
}

export async function savedWorkspace() {
  try {
    return await readFile(preference(), "utf8");
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== "ENOENT") throw error;
    return null;
  }
}

export async function workspaceRoot(path: string) {
  const root = await realpath(path);
  const rel = relative(home, root);
  if (
    (!isAbsolute(rel) && rel !== ".." && !rel.startsWith(".." + sep)) ||
    !(await stat(root)).isDirectory()
  )
    throw Error(
      "Choose a folder outside Storage. / Выберите папку вне библиотеки.",
    );
  return root;
}

export async function saveWorkspace(path: string | null) {
  const file = preference();
  if (!path) return rm(file, { force: true });
  const root = await workspaceRoot(path);
  await mkdir(dirname(file), { recursive: true });
  const tmp = file + "." + randomUUID();
  try {
    await writeFile(tmp, root, { flag: "wx" });
    await rename(tmp, file);
  } finally {
    await rm(tmp, { force: true });
  }
}
