import type { Transaction } from "@electric-sql/pglite";
import type { BoardLayout, FileLayout } from "../../packages/contracts";
import { preferenceKeys } from "../../packages/contracts";
import { parseShortcuts } from "../../packages/contracts/shortcuts";
import { hasSearchFilters } from "../../packages/contracts/search";
import { randomUUID } from "node:crypto";
import { z } from "zod";
import { searchFilters, searchKind } from "./search-cards";
import { all } from "./library-schema";
import { readAgentAccess, setAgentAccess } from "./agent-access";
import { countPendingProposals } from "./agent-proposals";
import { logFocusSession, readFocus, setFocusConfig } from "./focus";
import { readLibrarySchema, saveLibrarySchema } from "./schema";
import { readListViews, saveListViews } from "./list-views";
import { readSidebarConfig, saveSidebarConfig } from "./sidebar";
import {
  readCardOrder,
  readFolderOrder,
  setCardOrder,
  setFolderOrder,
} from "./library-order";

export async function fileLayout(tx: Transaction): Promise<FileLayout> {
  const [row] = await all(
    tx,
    "select value from preferences where key='fileLayout'",
  );
  return row ? JSON.parse(row.value) : { version: 0, folders: [] };
}

export async function boardLayout(tx: Transaction): Promise<BoardLayout> {
  const [row] = await all(
    tx,
    "select value from preferences where key='boardLayout'",
  );
  return row ? JSON.parse(row.value) : { version: 0, columns: [] };
}

export async function snapshot(tx: Transaction, rev: number, base?: number) {
  const folderRows = await all(tx, "select * from folders order by name");
  const folders = folderRows.map(({ id, name, parent }) =>
    parent ? [id, name, parent] : [id, name],
  );

  const events = (
    await all(
      tx,
      "select seq,summary,jsonb_typeof(previous)='object' as recoverable from events order by seq desc limit 150",
    )
  ).map((r) => ({ ...r.summary, seq: r.seq, recoverable: r.recoverable }));
  // Only send a delta if the entire interval is covered by our recent event window.
  const changedIds =
    base !== undefined &&
    Number.isSafeInteger(base) &&
    base >= 0 &&
    base < rev &&
    rev - base <= 150
      ? [
          ...new Set<string>(
            events
              .filter((e) => e.seq > base && !e.folderEvent)
              .map((e) => e.id),
          ),
        ]
      : undefined;
  const items = (
    changedIds
      ? changedIds.length
        ? await all(tx, "select data from cards where id=any($1::uuid[])", [
            changedIds,
          ])
        : []
      : await all(tx, "select data from cards")
  ).map((r) => r.data);
  const language =
    (await all(tx, "select value from preferences where key='language'"))[0]
      ?.value || "en";
  const appThemeRow = (
    await all(tx, "select value from preferences where key='appTheme'")
  )[0];
  return {
    language,
    boardLayout: await boardLayout(tx),
    fileLayout: await fileLayout(tx),
    schema: await readLibrarySchema(tx),
    listViews: await readListViews(tx),
    sidebarConfig: await readSidebarConfig(tx),
    appTheme: (() => {
      try {
        const parsed = JSON.parse(appThemeRow?.value || "null");
        return parsed && typeof parsed === "object" ? parsed : undefined;
      } catch {
        return undefined;
      }
    })(),
    focus: await readFocus(tx),
    agentAccess: await readAgentAccess(tx),
    pendingProposals: await countPendingProposals(tx),
    folderOrder: await readFolderOrder(tx),
    cardOrder: await readCardOrder(tx),
    searches: JSON.parse(
      (await all(tx, "select value from preferences where key='searches'"))[0]
        ?.value || "[]",
    ),
    shortcuts: parseShortcuts(
      JSON.parse(
        (
          await all(tx, "select value from preferences where key='shortcuts'")
        )[0]?.value || "null",
      ),
    ),
    preferences: Object.fromEntries(
      (
        await all(
          tx,
          "select key,value from preferences where key = any($1::text[])",
          [preferenceKeys],
        )
      ).map((r) => [r.key, r.value === "true"]),
    ),
    rev,
    items,
    ...(changedIds ? { changedIds, base } : {}),
    events,
    folders,
    favoriteFolders: folderRows
      .filter((row) => row.favorite)
      .map((row) => row.id),
    folderNotes: Object.fromEntries(
      folderRows.filter((row) => row.notes).map((row) => [row.id, row.notes]),
    ),
    undo:
      events.length &&
      !events[0].folderEvent &&
      !events[0].batchMove &&
      !events[0].operationId &&
      [49, 50, 51].includes(events[0].action)
        ? { id: events[0].id }
        : null,
  };
}

export async function runPreferenceOp(
  tx: Transaction,
  op: string,
  arg: Record<string, any>,
  rev: number,
) {
  if (op === "agentAccess") return setAgentAccess(tx, arg);
  if (op === "focusConfig") return setFocusConfig(tx, arg);
  if (op === "focusSession") return logFocusSession(tx, arg);
  if (op === "folderOrder") return setFolderOrder(tx, arg);
  if (op === "cardOrder") return setCardOrder(tx, arg);
  if (op === "shortcuts") {
    const shortcuts = parseShortcuts(arg.shortcuts);
    if (!shortcuts)
      throw Error("Invalid shortcuts. / Недопустимые сочетания клавиш.");
    await tx.query(
      "insert into preferences values ('shortcuts',$1) on conflict(key) do update set value=excluded.value",
      [JSON.stringify(shortcuts)],
    );
    return { rev };
  }
  if (op === "searches") {
    const searches = z
      .array(
        z
          .object({
            query: z.string().trim().max(250),
            filter: searchKind,
            grid: z.boolean(),
            filters: searchFilters.optional(),
          })
          .refine(
            (search) => !!search.query || hasSearchFilters(search.filters),
            {
              message:
                "Enter a query or choose filters. / Введите запрос или выберите фильтры.",
            },
          ),
      )
      .max(50)
      .parse(arg.searches);
    await tx.query(
      "insert into preferences values ('searches',$1) on conflict(key) do update set value=excluded.value",
      [JSON.stringify(searches)],
    );
    return { rev };
  }
  if (op === "preference") {
    const key = z.enum(preferenceKeys).parse(arg.key);
    await tx.query(
      "insert into preferences values ($1,$2) on conflict(key) do update set value=excluded.value",
      [key, String(z.boolean().parse(arg.value))],
    );
    return { rev };
  }
  if (op === "language") {
    await tx.query(
      "insert into preferences values ('language',$1) on conflict(key) do update set value=excluded.value",
      [z.enum(["en", "ru"]).parse(arg.language)],
    );
    return { rev };
  }
  if (op === "fileFolders") {
    const { path, create } = z
      .object({
        path: z.string().max(2048).default(""),
        create: z.boolean().default(false),
      })
      .strict()
      .parse(arg);
    const layout = await fileLayout(tx);
    let parent: string | undefined;
    let created = 0;
    for (const part of path ? path.split("/") : []) {
      const name = part.trim();
      if (
        !name ||
        name.length > 80 ||
        name === "." ||
        name === ".." ||
        name.includes("\\")
      )
        throw Error("Invalid folder path. / Недопустимый путь к папке.");
      const found = layout.folders.find(
        (f) =>
          f.parent === parent && f.name.toLowerCase() === name.toLowerCase(),
      );
      if (found) parent = found.id;
      else {
        if (!create)
          throw Error("File folder not found. / Папка файлов не найдена.");
        const id = randomUUID();
        layout.folders.push({ id, name, parent });
        parent = id;
        created++;
      }
    }
    if (created) {
      layout.version++;
      await tx.query(
        "insert into preferences values ('fileLayout',$1) on conflict(key) do update set value=excluded.value",
        [JSON.stringify(layout)],
      );
    }
    return {
      id: parent,
      created,
      children: layout.folders.filter((f) => f.parent === parent),
    };
  }
  if (op === "fileLayout") {
    const current = await fileLayout(tx);
    if (current.version !== arg.version)
      throw Error(
        "File folders changed. Try again. / Папки файлов изменились. Повторите действие.",
      );
    const parsed = z
      .array(
        z.object({
          id: z.uuid(),
          name: z.string().trim().min(1).max(80),
          parent: z.uuid().optional(),
        }),
      )
      .safeParse(arg.folders);
    if (
      !parsed.success ||
      new Set(parsed.data.map((f) => f.id)).size !== parsed.data.length ||
      new Set(
        parsed.data.map((f) => (f.parent ?? "") + "/" + f.name.toLowerCase()),
      ).size !== parsed.data.length
    )
      throw Error(
        "Use unique file folder names. / Укажите разные названия папок файлов.",
      );
    const parents = new Map(parsed.data.map((f) => [f.id, f.parent]));
    const checked = new Set<string>();
    for (const folder of parsed.data) {
      const path = new Set<string>();
      let id: string | undefined = folder.id;
      while (id && !checked.has(id)) {
        if (path.has(id) || !parents.has(id))
          throw Error("Invalid folder path. / Недопустимый путь к папке.");
        path.add(id);
        id = parents.get(id);
      }
      for (const key of path) checked.add(key);
    }
    const layout = { version: current.version + 1, folders: parsed.data };
    await tx.query(
      "insert into preferences values ('fileLayout',$1) on conflict(key) do update set value=excluded.value",
      [JSON.stringify(layout)],
    );
    return { fileLayout: layout };
  }
  if (op === "boardLayout") {
    const current = await boardLayout(tx);
    if (arg.version !== current.version)
      throw Error(
        "Columns changed. Reopen the editor. / Колонки изменились. Откройте редактор заново.",
      );
    const columns = z
      .array(
        z.object({ id: z.uuid(), name: z.string().trim().min(1).max(48) }),
      )
      .max(20)
      .parse(arg.columns);
    if (
      new Set(columns.map((c) => c.id)).size !== columns.length ||
      new Set(columns.map((c) => c.name.toLowerCase())).size !== columns.length
    )
      throw Error("Duplicate columns. / Колонки не должны повторяться.");
    const hidden = [
      ...new Set(
        z
          .array(z.enum(["todo", "doing", "done"]))
          .default([])
          .parse(arg.hidden),
      ),
    ];
    if (hidden.length === 3 && !columns.length)
      throw Error("Keep at least one column. / Оставьте хотя бы одну колонку.");
    const layout = { version: current.version + 1, columns, hidden };
    await tx.query(
      "insert into preferences values ('boardLayout',$1) on conflict(key) do update set value=excluded.value",
      [JSON.stringify(layout)],
    );
    return { boardLayout: layout };
  }
  if (op === "getSchema") {
    return { schema: await readLibrarySchema(tx) };
  }
  if (op === "saveSchema") {
    return { schema: await saveLibrarySchema(tx, arg.schema) };
  }
  if (op === "saveListViews") {
    return { listViews: await saveListViews(tx, arg) };
  }
  if (op === "saveSidebarConfig") {
    return { sidebarConfig: await saveSidebarConfig(tx, arg.config) };
  }
  if (op === "saveTheme") {
    const reqHex = z.string().regex(/^#[0-9a-f]{6}$/i);
    const hexColor = reqHex.optional();
    const savedThemeSchema = z.object({
      id: z.string().trim().min(1).max(80),
      name: z.string().trim().min(1).max(40),
      bg: reqHex,
      sidebar: reqHex,
      surface: reqHex,
      accent: reqHex,
    });
    const appTheme = z
      .object({
        preset: z
          .enum(["black", "mono", "graphite", "midnight", "forest", "espresso", "light"])
          .optional(),
        activeCustomId: z.string().trim().max(80).optional(),
        custom: z
          .object({
            bg: hexColor,
            sidebar: hexColor,
            surface: hexColor,
            accent: hexColor,
          })
          .optional(),
        savedThemes: z.array(savedThemeSchema).max(20).optional(),
      })
      .parse(arg.theme ?? {});
    await tx.query(
      "insert into preferences values ('appTheme',$1) on conflict(key) do update set value=excluded.value",
      [JSON.stringify(appTheme)],
    );
    return { appTheme };
  }
  return undefined;
}
