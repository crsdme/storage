import {
  resolveEntityTypeId,
  type Card,
  type LabelColor,
  type Language,
  type LibrarySchema,
  type ListViewDefinition,
  type PropertyDefinition,
  type PropertyValue,
} from "../../../../packages/contracts";
import { getEntityTypes } from "../../lib/entity-types";
import { day } from "../../lib/data";
import { fileExtension } from "../../../../packages/contracts/search";

export function allSchemaProperties(
  schema: LibrarySchema | undefined,
  lang: Language,
  entityTypeId?: string,
): PropertyDefinition[] {
  const types = getEntityTypes(schema, lang);
  const subset = entityTypeId ? types.filter((t) => t.id === entityTypeId) : types;
  const seen = new Map<string, PropertyDefinition>();
  for (const et of subset) {
    for (const p of et.properties) {
      if (!seen.has(p.id)) seen.set(p.id, p);
    }
  }
  return [...seen.values()];
}

export function groupableProperties(
  schema: LibrarySchema | undefined,
  lang: Language,
  entityTypeId?: string,
): PropertyDefinition[] {
  return allSchemaProperties(schema, lang, entityTypeId).filter(
    (p) => p.type === "select" || p.type === "checkbox" || p.type === "color",
  );
}

export function readPropValue(card: Card, prop: PropertyDefinition): PropertyValue {
  if (prop.id === "done" && prop.type === "checkbox") return Boolean(card.done);
  if (prop.id === "due" && prop.type === "date") return card.due || null;
  if (prop.id === "remind" && prop.type === "reminder") return card.remind || null;
  if (prop.id === "color" && prop.type === "color") return card.color ?? null;
  if (prop.id === "tags" && prop.type === "multi_select") return card.tags ?? [];
  if (prop.id === "list" && prop.type === "list") return card.folder || "inbox";
  return card.props?.[prop.id] ?? null;
}

export function writePropValue(
  card: Card,
  prop: PropertyDefinition,
  val: PropertyValue,
): Card {
  if (prop.id === "done" && prop.type === "checkbox")
    return { ...card, done: Boolean(val) };
  if (prop.id === "due" && prop.type === "date")
    return { ...card, due: typeof val === "string" ? val : "" };
  if (prop.id === "remind" && prop.type === "reminder")
    return { ...card, remind: typeof val === "string" ? val : "" };
  if (prop.id === "color" && prop.type === "color")
    return { ...card, color: typeof val === "string" ? (val as LabelColor) : undefined };
  if (prop.id === "tags" && prop.type === "multi_select") {
    const arr = Array.isArray(val) ? val : [];
    return { ...card, tags: arr.length ? arr : undefined };
  }
  if (prop.id === "list" && prop.type === "list")
    return { ...card, folder: typeof val === "string" && val ? val : "inbox" };

  const next = { ...(card.props ?? {}) };
  if (val === null || val === "" || (Array.isArray(val) && !val.length)) {
    delete next[prop.id];
  } else {
    next[prop.id] = val;
  }
  return { ...card, props: Object.keys(next).length ? next : undefined };
}

export function filterAndSortForView(
  cards: Card[],
  view: ListViewDefinition,
  schema: LibrarySchema | undefined,
  lang: Language,
): Card[] {
  let list = view.entityTypeId
    ? cards.filter((c) => resolveEntityTypeId(c) === view.entityTypeId)
    : cards;

  if (view.folderFilter && view.folderFilter !== "__all__") {
    list = list.filter((c) => c.folder === view.folderFilter);
  }

  if (view.starOnly) {
    list = list.filter((c) => !!c.star);
  }

  if (view.statusFilter === "open") {
    list = list.filter((c) => !c.done);
  } else if (view.statusFilter === "done") {
    list = list.filter((c) => !!c.done);
  }

  if (view.tagFilter) {
    const targetTag = view.tagFilter.toLowerCase();
    list = list.filter((c) =>
      c.tags?.some((t) => t.toLowerCase() === targetTag),
    );
  }

  if (view.fileFilter) {
    const f = view.fileFilter.toLowerCase();
    if (f === "none") {
      list = list.filter((c) => !c.files?.length);
    } else {
      const imageExts = new Set(["png", "jpg", "jpeg", "webp", "gif", "svg", "bmp", "avif"]);
      list = list.filter((c) => {
        if (!c.files?.length) return false;
        if (f === "any") return true;
        if (f === "image")
          return c.files.some((a) => imageExts.has(fileExtension(a.name).toLowerCase()));
        if (f === "pdf")
          return c.files.some((a) => fileExtension(a.name).toLowerCase() === "pdf");
        return c.files.some((a) => fileExtension(a.name).toLowerCase() === f);
      });
    }
  }

  if (view.dueFilter) {
    const today = day();
    list = list.filter((c) => {
      if (view.dueFilter === "none") return !c.due;
      if (c.done) return false;
      if (view.dueFilter === "overdue") return !!c.due && c.due < today;
      if (view.dueFilter === "upcoming") return !!c.due && c.due > today;
      if (view.dueFilter === "today") {
        const remindDay = c.remind ? c.remind.slice(0, 10) : "";
        return (!!c.due && c.due <= today) || remindDay === today;
      }
      return true;
    });
  }

  if (!view.sortBy) return list;
  const dir = view.sortDir === "desc" ? -1 : 1;
  const prop = allSchemaProperties(schema, lang, view.entityTypeId).find(
    (p) => p.id === view.sortBy,
  );
  list = [...list].sort((a, b) => {
    if (view.sortBy === "title")
      return a.name.localeCompare(b.name, lang) * dir;
    if (view.sortBy === "updated")
      return ((a.time ?? 0) - (b.time ?? 0)) * dir;
    if (prop) {
      const va = readPropValue(a, prop);
      const vb = readPropValue(b, prop);
      if (va === vb) return 0;
      if (va === null || va === "") return 1;
      if (vb === null || vb === "") return -1;
      if (typeof va === "number" && typeof vb === "number")
        return (va - vb) * dir;
      if (typeof va === "boolean" && typeof vb === "boolean")
        return (Number(va) - Number(vb)) * dir;
      return String(va).localeCompare(String(vb), lang) * dir;
    }
    return 0;
  });
  return list;
}
