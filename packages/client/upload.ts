import { open } from "node:fs/promises";
import { basename } from "node:path";
import type { Session } from "../contracts";

export async function uploadFile(session: Session, filename: string) {
  const file = await open(filename, "r");
  try {
    const before = await file.stat();
    if (!before.isFile())
      throw Error("Expected a regular file. / Выберите обычный файл.");
    const response = await fetch(session.origin + "/objects", {
      method: "PUT",
      redirect: "error",
      headers: {
        Authorization: "Bearer " + session.agentKey,
        "Content-Length": String(before.size),
      },
      duplex: "half",
      body: before.size
        ? file.createReadStream({ autoClose: false })
        : Buffer.alloc(0),
    } as unknown as RequestInit);
    if (!response.ok) throw Error(await response.text());
    const info = await response.json();
    const after = await file.stat();
    if (before.size !== after.size || before.mtimeMs !== after.mtimeMs)
      throw Error(
        "Source changed during import. / Файл изменился во время импорта.",
      );
    return { ...(info as object), name: basename(filename) };
  } finally {
    await file.close();
  }
}
