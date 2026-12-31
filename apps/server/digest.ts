import type { Transaction } from "@electric-sql/pglite";
import { z } from "zod";
import {
  resolveEntityTypeId,
  type Card,
  type DigestItem,
  type DigestReport,
} from "../../packages/contracts";
import { getReadableAgentFolders } from "./agent-access";
import { all } from "./library-schema";
import { readLibrarySchema } from "./schema";

const digestArgs = z
  .object({
    days: z.number().int().min(1).max(90).default(7),
    staleDays: z.number().int().min(3).max(180).default(14),
    limit: z.number().int().min(1).max(50).default(15),
    folder: z.string().trim().min(1).max(160).optional(),
    view: z.enum(["inbox", "today", "stars", "tasks"]).optional(),
    entityType: z.string().trim().min(1).max(64).optional(),
  })
  .default({ days: 7, staleDays: 14, limit: 15 });

function localDay(date: Date) {
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

function addDays(base: Date, offset: number) {
  const d = new Date(base.getFullYear(), base.getMonth(), base.getDate());
  d.setDate(d.getDate() + offset);
  return localDay(d);
}

function shortDate(ms?: number) {
  if (!ms || !Number.isFinite(ms)) return undefined;
  return localDay(new Date(ms));
}

function countDuplicateGroups(cards: Card[]) {
  const byTitle = new Map<string, number>();
  const byHash = new Map<string, number>();
  for (const card of cards) {
    const key = card.name.trim().toLowerCase();
    if (key.length >= 3) byTitle.set(key, (byTitle.get(key) ?? 0) + 1);
    for (const f of card.files ?? []) {
      if (f.hash) byHash.set(f.hash, (byHash.get(f.hash) ?? 0) + 1);
    }
  }
  let groups = 0;
  for (const n of byTitle.values()) if (n > 1) groups++;
  for (const n of byHash.values()) if (n > 1) groups++;
  return groups;
}

function collectFolderSubtree(
  rootId: string,
  rows: { id: string; parent: string | null }[],
): Set<string> {
  const set = new Set<string>([rootId]);
  let changed = true;
  while (changed) {
    changed = false;
    for (const row of rows) {
      if (row.parent && set.has(row.parent) && !set.has(row.id)) {
        set.add(row.id);
        changed = true;
      }
    }
  }
  return set;
}

function formatMarkdown(report: Omit<DigestReport, "markdown">): string {
  const scopePart = report.scope ? ` · ${report.scope}` : "";
  const lines: string[] = [
    `# Storage Digest${scopePart} (last ${report.days} days · ${report.date})`,
    "",
  ];
  const section = (
    title: string,
    total: number,
    items: DigestItem[],
    meta: (item: DigestItem) => string,
  ) => {
    lines.push(`## ${title} (${total})`);
    if (!items.length) {
      lines.push("- None");
    } else {
      for (const item of items) {
        const extra = meta(item);
        lines.push(
          `- [${item.id}] ${item.name}${extra ? ` — ${extra}` : ""} (List: ${item.folder})`,
        );
      }
      if (total > items.length) {
        lines.push(`- … and ${total - items.length} more`);
      }
    }
    lines.push("");
  };

  section("Overdue", report.overdueTotal, report.overdue, (i) =>
    i.due ? `due ${i.due}` : "",
  );
  section(
    "Due today & next 3 days",
    report.upcomingTotal,
    report.upcoming,
    (i) => (i.due ? `due ${i.due}` : ""),
  );
  section(
    `Stale / Stuck (open > ${report.staleDays} days)`,
    report.staleTotal,
    report.stale,
    (i) => (i.updated ? `updated ${i.updated}` : ""),
  );
  section(
    `Completed in last ${report.days} days`,
    report.completedTotal,
    report.completed,
    (i) => i.updated ?? "",
  );
  section("Inbox (unsorted)", report.inboxTotal, report.inbox, () => "");
  if (report.byEntityType && Object.keys(report.byEntityType).length) {
    lines.push("## By entity type");
    for (const [label, count] of Object.entries(report.byEntityType)) {
      lines.push(`- ${label}: ${count}`);
    }
    lines.push("");
  }
  lines.push(`## Possible duplicate groups: ${report.duplicateGroups}`);
  lines.push(`## Pending agent proposals: ${report.pendingProposals}`);
  return lines.join("\n");
}

export async function buildDigest(
  tx: Transaction,
  rawArg: Record<string, unknown>,
  isAgent: boolean,
): Promise<DigestReport> {
  const { days, staleDays, limit, folder, view, entityType } = digestArgs.parse(
    rawArg ?? {},
  );
  const schema = await readLibrarySchema(tx);
  const typeNameById = new Map(schema.entityTypes.map((t) => [t.id, t.name]));
  const allowed = isAgent ? await getReadableAgentFolders(tx) : null;

  const folderRows = await all<{
    id: string;
    name: string;
    parent: string | null;
  }>(tx, "select id,name,parent from folders");
  const folderNames = new Map<string, string>([
    ["inbox", "Inbox"],
    ...folderRows.map((f): [string, string] => [f.id, f.name]),
  ]);

  let targetFolders: Set<string> | null = null;
  const scopeParts: string[] = [];

  if (folder) {
    const q = folder.toLowerCase();
    if (q === "inbox") {
      targetFolders = new Set(["inbox"]);
      scopeParts.push("List: Inbox");
    } else {
      const matched = folderRows.find(
        (f) => f.id.toLowerCase() === q || f.name.toLowerCase() === q,
      );
      if (matched) {
        targetFolders = collectFolderSubtree(matched.id, folderRows);
        scopeParts.push(`List: ${matched.name}`);
      } else {
        targetFolders = new Set();
        scopeParts.push(`List: ${folder}`);
      }
    }
  }
  if (view) {
    scopeParts.push(`View: ${view}`);
  }
  if (entityType) {
    scopeParts.push(`Type: ${typeNameById.get(entityType) ?? entityType}`);
  }

  let effectiveAllowed = allowed;
  if (targetFolders) {
    const ids = [...targetFolders];
    effectiveAllowed = allowed
      ? ids.filter((id) => allowed.includes(id))
      : ids;
  }

  let cards: Card[] = [];
  if (!effectiveAllowed || effectiveAllowed.length > 0) {
    const rows = await all<{ data: Card }>(
      tx,
      effectiveAllowed
        ? "select data from cards where data->>'folder' = any($1::text[])"
        : "select data from cards",
      effectiveAllowed ? [effectiveAllowed] : [],
    );
    cards = rows.map((r) => r.data);
  }

  const now = new Date();
  const today = localDay(now);

  if (view === "inbox") {
    cards = cards.filter((c) => c.folder === "inbox");
  } else if (view === "stars") {
    cards = cards.filter((c) => Boolean(c.star));
  } else if (view === "tasks") {
    cards = cards.filter((c) => c.type === 31);
  } else if (view === "today") {
    cards = cards.filter(
      (c) => (c.due && c.due <= today) || Boolean(c.pin),
    );
  }

  if (entityType) {
    cards = cards.filter((c) => resolveEntityTypeId(c) === entityType);
  }

  const byEntityType: Record<string, number> = {};
  for (const c of cards) {
    const tid = resolveEntityTypeId(c);
    const label = typeNameById.get(tid) ?? tid;
    byEntityType[label] = (byEntityType[label] ?? 0) + 1;
  }

  let pendingProposals = 0;
  try {
    const pRows = await all<{ count: string | number }>(
      tx,
      "select count(*)::int as count from proposals where status='pending'",
    );
    pendingProposals = Number(pRows[0]?.count ?? 0);
  } catch {
    pendingProposals = 0;
  }

  const soonLimit = addDays(now, 3);
  const completedSinceMs = now.getTime() - days * 86_400_000;
  const staleBeforeMs = now.getTime() - staleDays * 86_400_000;

  const toItem = (c: Card): DigestItem => ({
    id: String(c.id),
    name: c.name,
    folder: folderNames.get(c.folder) ?? c.folder,
    ...(c.due ? { due: c.due } : {}),
    ...(c.doneAt || c.time ? { updated: shortDate(c.doneAt ?? c.time) } : {}),
  });

  const overdueAll = cards
    .filter((c) => c.type === 31 && !c.done && c.due && c.due < today)
    .sort((a, b) => (a.due || "").localeCompare(b.due || ""));

  const upcomingAll = cards
    .filter(
      (c) =>
        c.type === 31 && !c.done && c.due && c.due >= today && c.due <= soonLimit,
    )
    .sort((a, b) => (a.due || "").localeCompare(b.due || ""));

  const staleAll = cards
    .filter(
      (c) =>
        c.type === 31 &&
        !c.done &&
        typeof c.time === "number" &&
        c.time < staleBeforeMs,
    )
    .sort((a, b) => (a.time ?? 0) - (b.time ?? 0));

  const completedAll = cards
    .filter((c) => {
      if (c.type !== 31 || !c.done) return false;
      const ts = c.doneAt ?? c.time ?? 0;
      return ts >= completedSinceMs;
    })
    .sort((a, b) => (b.doneAt ?? b.time ?? 0) - (a.doneAt ?? a.time ?? 0));

  const inboxAll = cards
    .filter((c) => c.folder === "inbox" && !c.done)
    .sort((a, b) => (b.time ?? 0) - (a.time ?? 0));

  const base = {
    date: today,
    days,
    staleDays,
    ...(scopeParts.length ? { scope: scopeParts.join(" · ") } : {}),
    overdue: overdueAll.slice(0, limit).map(toItem),
    overdueTotal: overdueAll.length,
    upcoming: upcomingAll.slice(0, limit).map(toItem),
    upcomingTotal: upcomingAll.length,
    stale: staleAll.slice(0, limit).map(toItem),
    staleTotal: staleAll.length,
    completed: completedAll.slice(0, limit).map(toItem),
    completedTotal: completedAll.length,
    inbox: inboxAll.slice(0, limit).map(toItem),
    inboxTotal: inboxAll.length,
    duplicateGroups: countDuplicateGroups(cards),
    pendingProposals,
    ...(Object.keys(byEntityType).length ? { byEntityType } : {}),
  };

  return {
    ...base,
    markdown: formatMarkdown(base),
  };
}
