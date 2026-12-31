import type { Transaction } from "@electric-sql/pglite";
import { z } from "zod";
import {
  listViewKinds,
  type ListViewDefinition,
  type ListViewsMap,
} from "../../packages/contracts";
import { all } from "./library-schema";

const listViewSchema = z.object({
  id: z.string().trim().min(1).max(64),
  name: z.string().trim().min(1).max(64),
  kind: z.enum(listViewKinds),
  entityTypeId: z.string().trim().min(1).max(64).optional(),
  folderFilter: z.string().trim().min(1).max(64).optional(),
  dueFilter: z.enum(["today", "overdue", "upcoming", "none"]).optional(),
  starOnly: z.boolean().optional(),
  statusFilter: z.enum(["open", "done"]).optional(),
  tagFilter: z.string().trim().min(1).max(64).optional(),
  fileFilter: z.string().trim().min(1).max(64).optional(),
  showTodaySummary: z.boolean().optional(),
  groupBy: z.string().trim().min(1).max(64).optional(),
  sortBy: z.string().trim().min(1).max(64).optional(),
  sortDir: z.enum(["asc", "desc"]).optional(),
  visibleProps: z.array(z.string().trim().min(1).max(64)).max(30).optional(),
});

const saveListViewsInput = z.object({
  folder: z.string().trim().min(1).max(64),
  views: z.array(listViewSchema).min(0).max(20),
});

export async function readListViews(tx: Transaction): Promise<ListViewsMap> {
  const [row] = await all(
    tx,
    "select value from preferences where key='listViews'",
  );
  if (!row) return {};
  try {
    return JSON.parse(row.value) as ListViewsMap;
  } catch {
    return {};
  }
}

export async function saveListViews(
  tx: Transaction,
  raw: unknown,
): Promise<ListViewsMap> {
  const { folder, views } = saveListViewsInput.parse(raw);
  const ids = new Set<string>();
  for (const v of views) {
    if (ids.has(v.id)) {
      throw Error(`Duplicate view ID: ${v.id}`);
    }
    ids.add(v.id);
  }
  const current = await readListViews(tx);
  const next: ListViewsMap = {
    ...current,
    [folder]: views as ListViewDefinition[],
  };
  await tx.query(
    "insert into preferences values ('listViews',$1) on conflict(key) do update set value=excluded.value",
    [JSON.stringify(next)],
  );
  return next;
}
