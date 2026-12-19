import type { Stats } from "node:fs";
import type { Library } from "./library";
import type {
  Session,
  Archive,
  Reminder,
  Card,
} from "../../packages/contracts";
import { createReadStream } from "node:fs";
import { mkdir, readdir, lstat } from "node:fs/promises";
import { join } from "node:path";
import { createHash } from "node:crypto";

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
export async function inbox(home: string, lib: Library) {
  const path = join(home, "Inbox");
  await mkdir(path, { recursive: true });
  let pending = new Map<string, number>(),
    active: Promise<void> | undefined,
    lastError: string | null = null;
  const seen = new Set();
  async function scan() {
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
        seen.add(sig);
      } catch (err) {
        lastError = name + ": " + err.message;
      }
    }
    pending = next;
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
  const timer = setInterval(tick, 2000);
  tick();
  return {
    path,
    status: () => ({ path, error: lastError }),
    async stop() {
      clearInterval(timer);
      await active;
    },
  };
}
