import { spawn } from "node:child_process";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { libraryHome } from "./location";
import { setTimeout as sleep } from "node:timers/promises";
import type { Session } from "../contracts";
import type { ApiArg, ApiOp, ApiResult } from "../contracts/rpc";
export const home = libraryHome();
export const endpoint = join(home, "session.json");

export const tools = ["add", "search", "folders", "read"];

export async function call<K extends ApiOp>(
  session: Session,
  op: K,
  arg?: ApiArg<K>,
  actor?: string,
): Promise<ApiResult<K>>;
export async function call(
  session: Session,
  op: string,
  arg?: unknown,
  actor?: string,
): Promise<Record<string, unknown>>;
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
  return r.json();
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
        env: { ...process.env, STORAGE_HOME: home, ELECTRON_RUN_AS_NODE: "1" },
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
