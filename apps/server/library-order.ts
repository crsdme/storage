import type { Transaction } from "@electric-sql/pglite";
import { z } from "zod";
import { all, id } from "./library-schema";

export async function readFolderOrder(tx: Transaction): Promise<string[]> {
  const [row] = await all<{ value: string }>(
    tx,
    "select value from preferences where key='folderOrder'",
  );
  if (!row) return [];
  try {
    const raw = JSON.parse(row.value);
    if (!Array.isArray(raw)) return [];
    return raw.filter((v): v is string => typeof v === "string");
  } catch {
    return [];
  }
}

export async function readCardOrder(
  tx: Transaction,
): Promise<Record<string, string[]>> {
  const [row] = await all<{ value: string }>(
    tx,
    "select value from preferences where key='cardOrder'",
  );
  if (!row) return {};
  try {
    const raw = JSON.parse(row.value);
    if (!raw || typeof raw !== "object" || Array.isArray(raw)) return {};
    const out: Record<string, string[]> = {};
    for (const [k, v] of Object.entries(raw)) {
      if (Array.isArray(v)) {
        const list = v.filter((item): item is string => typeof item === "string");
        if (list.length) out[k] = list;
      }
    }
    return out;
  } catch {
    return {};
  }
}

export async function setFolderOrder(
  tx: Transaction,
  arg: Record<string, unknown>,
): Promise<{ folderOrder: string[] }> {
  const { order } = z
    .object({ order: z.array(id).max(2000) })
    .parse(arg);
  const existing = new Set(
    (await all<{ id: string }>(tx, "select id from folders")).map((r) => r.id),
  );
  const seen = new Set<string>();
  const clean: string[] = [];
  for (const key of order) {
    if (existing.has(key) && !seen.has(key)) {
      seen.add(key);
      clean.push(key);
    }
  }
  await tx.query(
    "insert into preferences values ('folderOrder',$1) on conflict(key) do update set value=excluded.value",
    [JSON.stringify(clean)],
  );
  return { folderOrder: clean };
}

export async function setCardOrder(
  tx: Transaction,
  arg: Record<string, unknown>,
): Promise<{ cardOrder: Record<string, string[]> }> {
  const { view, order } = z
    .object({
      view: z.string().trim().min(1).max(64),
      order: z.array(id).max(5000),
    })
    .parse(arg);
  const seen = new Set<string>();
  const clean: string[] = [];
  for (const key of order) {
    if (!seen.has(key)) {
      seen.add(key);
      clean.push(key);
    }
  }
  const current = await readCardOrder(tx);
  if (clean.length) current[view] = clean;
  else delete current[view];
  await tx.query(
    "insert into preferences values ('cardOrder',$1) on conflict(key) do update set value=excluded.value",
    [JSON.stringify(current)],
  );
  return { cardOrder: current };
}
