import { randomUUID } from "node:crypto";
import {
  mkdirSync,
  readFileSync,
  realpathSync,
  renameSync,
  rmSync,
  statSync,
  writeFileSync,
} from "node:fs";
import { isAbsolute, join, resolve } from "node:path";

const profile = join(process.env.LOCALAPPDATA!, "Storage");
const selection = join(profile, "library-path.txt");

export function existingLibrary(path: string) {
  try {
    if (
      isAbsolute(path) &&
      statSync(join(path, "db", "PG_VERSION")).isFile() &&
      statSync(join(path, "objects")).isDirectory()
    )
      return realpathSync.native(path);
  } catch {}
  throw Error(
    "Select an existing Storage library. / Выберите существующую библиотеку Storage.",
  );
}

export function libraryHome() {
  if (!process.env.STORAGE_HOME) {
    let saved: string | undefined;
    try {
      saved = readFileSync(selection, "utf8").trim();
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code !== "ENOENT") throw error;
    }
    if (saved !== undefined) {
      try {
        return existingLibrary(saved);
      } catch {
        throw Error(
          "Library unavailable. Reconnect the drive or rename the settings file. / Библиотека недоступна. Подключите диск или переименуйте файл настроек.\n" +
            saved +
            "\n" +
            selection,
        );
      }
    }
  }
  const dir = resolve(process.env.STORAGE_HOME || join(profile, "Library"));
  mkdirSync(dir, { recursive: true });
  return realpathSync.native(dir);
}

export function selectLibrary(path: string) {
  const target = existingLibrary(path);
  const temp = selection + "." + randomUUID();
  try {
    writeFileSync(temp, target, { flag: "wx" });
    renameSync(temp, selection);
  } finally {
    rmSync(temp, { force: true });
  }
}
