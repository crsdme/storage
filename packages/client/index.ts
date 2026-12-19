import { spawn } from "node:child_process";
import { mkdirSync, readFileSync, realpathSync } from "node:fs";
import { resolve, join } from "node:path";
import { setTimeout as sleep } from "node:timers/promises";
import type { Session } from "../contracts";
const dir = resolve(
  process.env.STORAGE_HOME ||
    join(process.env.LOCALAPPDATA!, "Storage", "Library"),
);
mkdirSync(dir, { recursive: true });
export const home = realpathSync.native(dir);
export const endpoint = join(home, "session.json");

export const tools = ["add", "search", "folders", "read"];

export async function call(
  session: Session,
  op: string,
  arg?: unknown,
  actor = "CLI",
) {
  const r = await fetch(session.origin + "/api", {
    method: "POST",
    headers: { Authorization: "Bearer " + session.agentKey },
    body: JSON.stringify({ op, arg, actor }),
    signal: AbortSignal.timeout(15000),
  });
  if (!r.ok) throw Error(await r.text());
  return r.json() as Promise<Record<string, unknown>>;
}
export async function connect(script: string): Promise<Session> {
  for (let i = 0; i < 120; i++) {
    try {
      const session = JSON.parse(readFileSync(endpoint, "utf8"));
      if (
        /^http:\/\/127\.0\.0\.1:\d+$/.test(session.origin) &&
        (await call(session, "ping")).home === home
      )
        return session;
    } catch {}
    if (!i)
      spawn(process.execPath, [script, "serve"], {
        env: { ...process.env, ELECTRON_RUN_AS_NODE: "1" },
        detached: true,
        stdio: "ignore",
        windowsHide: true,
      }).unref();
    await sleep(125);
  }
  throw Error(
    "Storage startup failed. Run node core/storage.mjs serve for diagnostics.",
  );
}
