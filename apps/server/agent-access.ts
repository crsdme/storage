import type { Transaction } from "@electric-sql/pglite";
import {
  agentAccessLevels,
  type AgentAccess,
  type AgentAccessMap,
} from "../../packages/contracts";
import { z } from "zod";
import { all, id } from "./library-schema";

const validAccess = new Set<string>(agentAccessLevels);

export const agentAccessDenied =
  "Agent access to this folder is denied. / Доступ агентов к этой папке запрещён.";
export const agentReadOnly =
  "Folder is read-only for agents. / Папка доступна агентам только для чтения.";

export async function readAgentAccess(
  tx: Transaction,
): Promise<AgentAccessMap> {
  const [row] = await all<{ value: string }>(
    tx,
    "select value from preferences where key='agentAccess'",
  );
  if (!row) return {};
  try {
    const raw = JSON.parse(row.value);
    if (!raw || typeof raw !== "object") return {};
    const out: AgentAccessMap = {};
    for (const [k, v] of Object.entries(raw)) {
      if (typeof v === "string" && validAccess.has(v))
        out[k] = v as AgentAccess;
    }
    return out;
  } catch {
    return {};
  }
}

export function resolveFolderAccess(
  parents: Map<string, string | null>,
  rules: AgentAccessMap,
  folderId: string,
): AgentAccess {
  if (folderId === "inbox") return rules.inbox ?? "write";
  const seen = new Set<string>();
  let cur: string | null = folderId;
  while (cur && !seen.has(cur)) {
    seen.add(cur);
    const direct = rules[cur];
    if (direct) return direct;
    cur = parents.get(cur) ?? null;
  }
  return "write";
}

export async function getReadableAgentFolders(
  tx: Transaction,
): Promise<string[] | null> {
  const rules = await readAgentAccess(tx);
  if (!Object.keys(rules).length) return null;
  const rows = await all<{ id: string; parent: string | null }>(
    tx,
    "select id,parent from folders",
  );
  const parents = new Map(rows.map((r) => [r.id, r.parent]));
  const readable: string[] = [];
  let hidden = false;
  if (resolveFolderAccess(parents, rules, "inbox") !== "none")
    readable.push("inbox");
  else hidden = true;
  for (const row of rows) {
    if (resolveFolderAccess(parents, rules, row.id) !== "none")
      readable.push(row.id);
    else hidden = true;
  }
  return hidden ? readable : null;
}

export async function resolveAgentWriteMode(
  tx: Transaction,
  folderId: string,
): Promise<"write" | "review"> {
  const rules = await readAgentAccess(tx);
  if (!Object.keys(rules).length) return "write";
  const rows = await all<{ id: string; parent: string | null }>(
    tx,
    "select id,parent from folders",
  );
  const parents = new Map(rows.map((r) => [r.id, r.parent]));
  const level = resolveFolderAccess(parents, rules, folderId);
  if (level === "none") throw Error(agentAccessDenied);
  if (level === "read") throw Error(agentReadOnly);
  return level === "review" ? "review" : "write";
}

export async function assertAgentAccess(
  tx: Transaction,
  folderId: string,
  need: "read" | "write",
) {
  const rules = await readAgentAccess(tx);
  if (!Object.keys(rules).length) return;
  const rows = await all<{ id: string; parent: string | null }>(
    tx,
    "select id,parent from folders",
  );
  const parents = new Map(rows.map((r) => [r.id, r.parent]));
  const level = resolveFolderAccess(parents, rules, folderId);
  if (level === "none") throw Error(agentAccessDenied);
  if (need === "write" && level === "read") throw Error(agentReadOnly);
}

export async function filterAgentFolders<
  T extends { id: string; name: string; parent: string | null },
>(tx: Transaction, rows: T[]): Promise<T[]> {
  const rules = await readAgentAccess(tx);
  if (!Object.keys(rules).length) return rows;
  const parents = new Map(rows.map((r) => [r.id, r.parent]));
  const allowed = new Set<string>();
  for (const row of rows) {
    if (resolveFolderAccess(parents, rules, row.id) !== "none")
      allowed.add(row.id);
  }
  return rows
    .filter((row) => allowed.has(row.id))
    .map((row) =>
      row.parent && !allowed.has(row.parent) ? { ...row, parent: null } : row,
    );
}

export async function setAgentAccess(
  tx: Transaction,
  arg: Record<string, unknown>,
): Promise<{ agentAccess: AgentAccessMap }> {
  const { folder, access } = z
    .object({
      folder: z.union([id, z.literal("inbox")]),
      access: z.enum(["write", "review", "read", "none", "inherit"]),
    })
    .parse(arg);
  const rows = await all<{ id: string; parent: string | null }>(
    tx,
    "select id,parent from folders",
  );
  const parents = new Map(rows.map((r) => [r.id, r.parent]));
  if (folder !== "inbox" && !parents.has(folder))
    throw Error("Folder not found. / Папка не найдена.");

  const rules = await readAgentAccess(tx);
  for (const key of Object.keys(rules)) {
    if (key !== "inbox" && !parents.has(key)) delete rules[key];
  }
  const hasParent = folder !== "inbox" && !!parents.get(folder);
  if (access === "inherit" || (!hasParent && access === "write")) {
    delete rules[folder];
  } else {
    rules[folder] = access;
  }
  await tx.query(
    "insert into preferences values ('agentAccess',$1) on conflict(key) do update set value=excluded.value",
    [JSON.stringify(rules)],
  );
  return { agentAccess: rules };
}
