import type { Transaction } from "@electric-sql/pglite";
import { z } from "zod";
import {
  emptySidebarConfig,
  type SidebarConfig,
} from "../../packages/contracts/sidebar";
import { all } from "./library-schema";

const linkSchema = z.object({
  id: z.string().trim().min(1).max(80),
  label: z.string().trim().min(1).max(120),
  target: z.string().trim().min(1).max(2000),
  kind: z.enum(["url", "path"]),
  icon: z.string().trim().max(64).optional(),
  color: z.string().trim().max(32).optional(),
});

const sectionItemSchema = z.object({
  kind: z.enum(["view", "folder", "smart", "link", "card", "separator"]),
  id: z.string().min(1).max(500),
  label: z.string().trim().max(80).optional(),
});

const sectionSchema = z.object({
  id: z.string().trim().min(1).max(80),
  name: z.string().trim().min(1).max(80),
  icon: z.string().trim().max(64).optional(),
  color: z.string().trim().max(32).optional(),
  collapsed: z.boolean().optional(),
  items: z.array(sectionItemSchema).max(200),
});

const listMetaEntrySchema = z.object({
  icon: z.string().trim().max(64).optional(),
  color: z.string().trim().max(32).optional(),
});

const sidebarConfigSchema = z.object({
  topItems: z.array(sectionItemSchema).max(200).optional(),
  hiddenBlocks: z.array(z.enum(["smart", "lists", "favorites"])).max(10).optional(),
  sections: z.array(sectionSchema).max(60),
  links: z.array(linkSchema).max(200),
  pinnedCards: z.array(z.string().trim().min(1).max(80)).max(100),
  listMeta: z.record(z.string().trim().min(1).max(80), listMetaEntrySchema).optional(),
});

export function normalizeSidebarConfig(raw: unknown): SidebarConfig {
  const parsed = sidebarConfigSchema.safeParse(raw);
  if (!parsed.success) return emptySidebarConfig();
  const seenLinks = new Set<string>();
  const links = parsed.data.links.filter((l) => {
    if (seenLinks.has(l.id)) return false;
    seenLinks.add(l.id);
    return true;
  });
  const seenSections = new Set<string>();
  const sections = parsed.data.sections
    .filter((s) => {
      if (seenSections.has(s.id)) return false;
      seenSections.add(s.id);
      return true;
    })
    .map((s) => {
      const seenItems = new Set<string>();
      const items = s.items.filter((it) => {
        const key = `${it.kind}:${it.id}`;
        if (seenItems.has(key)) return false;
        seenItems.add(key);
        return true;
      });
      return { ...s, items };
    });
  const pinnedCards = [...new Set(parsed.data.pinnedCards)];
  const topSeen = new Set<string>();
  const topItems = parsed.data.topItems?.filter((it) => {
    const key = `${it.kind}:${it.id}`;
    if (topSeen.has(key)) return false;
    topSeen.add(key);
    return true;
  });
  const hiddenBlocks = parsed.data.hiddenBlocks
    ? [...new Set(parsed.data.hiddenBlocks)]
    : undefined;
  let listMeta: SidebarConfig["listMeta"];
  if (parsed.data.listMeta !== undefined) {
    listMeta = {};
    for (const [k, v] of Object.entries(parsed.data.listMeta)) {
      const icon = v.icon || undefined;
      const color = v.color || undefined;
      if (icon || color) listMeta[k] = { ...(icon ? { icon } : {}), ...(color ? { color } : {}) };
    }
  }
  return {
    ...(topItems !== undefined ? { topItems } : {}),
    ...(hiddenBlocks?.length ? { hiddenBlocks } : {}),
    ...(listMeta !== undefined ? { listMeta } : {}),
    sections,
    links,
    pinnedCards,
  };
}

export async function readSidebarConfig(
  tx: Transaction,
): Promise<SidebarConfig> {
  const [row] = await all(
    tx,
    "select value from preferences where key='sidebarConfig'",
  );
  if (!row?.value) return emptySidebarConfig();
  try {
    return normalizeSidebarConfig(JSON.parse(row.value));
  } catch {
    return emptySidebarConfig();
  }
}

export async function saveSidebarConfig(
  tx: Transaction,
  raw: unknown,
): Promise<SidebarConfig> {
  const parsed = sidebarConfigSchema.safeParse(raw);
  if (!parsed.success) throw Error("Invalid sidebar config.");
  const next = normalizeSidebarConfig(parsed.data);
  await tx.query(
    "insert into preferences(key,value) values('sidebarConfig',$1) on conflict(key) do update set value=excluded.value",
    [JSON.stringify(next)],
  );
  return next;
}
