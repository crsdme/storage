import type { Transaction } from "@electric-sql/pglite";
import type { BoardLayout, FileLayout } from "../../packages/contracts";
import { parseShortcuts } from "../../packages/contracts/shortcuts";
import { labelColors, preferenceKeys } from "../../packages/contracts";
import { scheduleTask } from "../../packages/contracts/repeat";
import {
  normalizeTags,
  tagError,
  validTags,
} from "../../packages/contracts/tags";
import { hasSearchFilters } from "../../packages/contracts/search";
import { findCards, searchFilters, searchKind } from "./search-cards";
export type Library = Awaited<ReturnType<typeof library>>;
import type {
  Session,
  Archive,
  Reminder,
  Card,
} from "../../packages/contracts";
import { PGlite } from "@electric-sql/pglite";
import { pg_trgm } from "@electric-sql/pglite/contrib/pg_trgm";
import { randomUUID } from "node:crypto";
import { join } from "node:path";
import { z } from "zod";
import { attachment, objects, migrate } from "./objects";
import { attachmentIndex, setupAttachmentIndex } from "./attachment-index";
import { reviewOperation, undoOperation, versions } from "./operations";

const id = z.uuid();
const idOfEvent = (value: unknown) => z.number().int().positive().parse(value);
// Only the latest deletion of an absent card can be restored.
const deletedCard = `
  from events e
  where (e.summary->>'action'='51' or e.summary->>'trashed'='true')
    and e.summary->>'folderEvent' is distinct from 'true'
    and jsonb_typeof(e.previous)='object'
    and not exists (select 1 from cards where id=(e.summary->>'id')::uuid)
    and not exists (select 1 from events n where n.summary->>'id'=e.summary->>'id' and n.seq>e.seq)`;
const title = z.string().trim().min(1).max(512);
const folderConflict =
  "Folder changed. Refresh the folder list. / Папка изменилась. Обновите список папок.";
export const fields = {
  name: title,
  model: z.string().trim().min(1).max(96).optional(),
  body: z.string().max(500000).default(""),
  folder: z.union([id, z.literal("inbox")]).default("inbox"),
  due: z.union([z.iso.date(), z.literal("")]).default(""),
  remind: z
    .union([z.iso.datetime({ offset: true }), z.literal("")])
    .default("")
    .transform((v) => (v ? new Date(v).toISOString() : "")),
};
const card = z.object({
  ...fields,
  bodyFormat: z.literal("markdown").optional(),
  id,
  type: z.literal([31, 32, 33]),
  star: z.boolean().default(false),
  pin: z.boolean().default(false),
  done: z.boolean().default(false),
  inProgress: z.boolean().optional(),
  boardColumn: z.uuid().optional(),
  steps: z
    .array(z.object({ name: title, done: z.boolean().default(false) }))
    .max(100)
    .default([]),
  files: z
    .array(attachment.extend({ container: z.uuid().optional() }))
    .default([]),
});
export const additions = z.object({
  ...fields,
  kind: z.enum(["note", "task"]).default("note"),
  steps: z.array(title).max(100).optional(),
  requestId: id.optional(),
  operationId: id.toLowerCase().optional(),
});
const searchable = (x: Card) =>
  [
    x.name,
    x.body,
    ...(x.steps ?? []).map((s) => s.name),
    ...x.files.map((f) => f.name),
  ]
    .join(" ")
    .toLowerCase();
export async function library(home: string) {
  const store = await objects(home);
  const db = new PGlite(join(home, "db"), { extensions: { pg_trgm } });
  await db.exec(`
 CREATE EXTENSION IF NOT EXISTS pg_trgm;
 CREATE TABLE IF NOT EXISTS preferences (key text primary key, value text not null);
 CREATE TABLE IF NOT EXISTS folders(id uuid primary key, name text not null,parent uuid references folders(id));
 ALTER TABLE folders ADD COLUMN IF NOT EXISTS notes text;
 ALTER TABLE folders ADD COLUMN IF NOT EXISTS favorite boolean;
 CREATE UNIQUE INDEX IF NOT EXISTS unique_folder ON folders(lower(name),parent) NULLS NOT DISTINCT;
 CREATE TABLE IF NOT EXISTS cards(id uuid primary key,data jsonb not null,txt text not null);
 CREATE INDEX IF NOT EXISTS next_reminder ON cards ((data->>'remind')) WHERE data->>'remind'<>'' AND data->>'done'='false';
 CREATE INDEX IF NOT EXISTS terms ON cards USING gin(to_tsvector('russian',txt));
 CREATE INDEX IF NOT EXISTS grams ON cards USING gin(txt gin_trgm_ops);
 CREATE TABLE IF NOT EXISTS events(seq serial primary key,summary jsonb not null, previous jsonb,request_id uuid unique,payload jsonb);
 CREATE INDEX IF NOT EXISTS event_card_seq ON events ((summary->>'id'),seq);
 CREATE INDEX IF NOT EXISTS event_operation ON events ((summary->>'operationId')) WHERE summary->>'operationId' IS NOT NULL;
 `);
  await db.transaction(async (tx) => {
    if (
      !(await tx.query("select 1 from preferences where key='objects-v1'")).rows
        .length
    ) {
      await migrate(tx, store);
      await tx.query("insert into preferences values ('objects-v1','ready')");
    }
    await setupAttachmentIndex(tx);
  });
  const index = attachmentIndex(db, store.path);
  index.wake();
  const all = async <T = Record<string, any>>(
    tx: Transaction | PGlite,
    sql: string,
    args: unknown[] = [],
  ) => (await tx.query<T>(sql, args)).rows;
  const revision = async (tx: Transaction) =>
    (await all(tx, "select coalesce(max(seq),0) as n from events"))[0].n;
  async function fileLayout(tx: Transaction): Promise<FileLayout> {
    const [row] = await all(
      tx,
      "select value from preferences where key='fileLayout'",
    );
    return row ? JSON.parse(row.value) : { version: 0, folders: [] };
  }
  async function boardLayout(tx: Transaction): Promise<BoardLayout> {
    const [row] = await all(
      tx,
      "select value from preferences where key='boardLayout'",
    );
    return row ? JSON.parse(row.value) : { version: 0, columns: [] };
  }
  async function snapshot(tx: Transaction, rev: number, base?: number) {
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
    return {
      language,
      boardLayout: await boardLayout(tx),
      fileLayout: await fileLayout(tx),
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
  async function run(op: string, arg: Record<string, any> = {}, actor = "CLI") {
    const result = await db.transaction(async (tx) => {
      let rev = await revision(tx);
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
            parsed.data.map(
              (f) => (f.parent ?? "") + "/" + f.name.toLowerCase(),
            ),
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
          new Set(columns.map((c) => c.name.toLowerCase())).size !==
            columns.length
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
          throw Error(
            "Keep at least one column. / Оставьте хотя бы одну колонку.",
          );
        const layout = { version: current.version + 1, columns, hidden };
        await tx.query(
          "insert into preferences values ('boardLayout',$1) on conflict(key) do update set value=excluded.value",
          [JSON.stringify(layout)],
        );
        return { boardLayout: layout };
      }
      if (op === "sync") {
        const indexRev = index.revision();
        if (rev === arg.rev) {
          const layout = await boardLayout(tx);
          const files = await fileLayout(tx);
          return {
            rev,
            indexRev,
            ...(files.version !== (arg.fileVersion ?? 0) && {
              fileLayout: files,
            }),
            ...(layout.version !== (arg.boardVersion ?? 0) && {
              boardLayout: layout,
            }),
          };
        }
        return {
          ...(await snapshot(
            tx,
            rev,
            arg.delta === true ? arg.rev : undefined,
          )),
          indexRev,
        };
      }
      if (op === "trash")
        return all(
          tx,
          `select e.seq,e.summary->>'id' as id,e.previous->>'name' as name,
          e.previous->>'folder' as folder, (e.summary->>'time')::float8 as time,
          jsonb_array_length(e.previous->'files') as attachments
          ${deletedCard} and ($1::int is null or e.seq<$1) order by e.seq desc limit 51`,
          [arg.before == null ? null : idOfEvent(arg.before)],
        );
      if (op === "versions") return versions(tx, idOfEvent(arg.seq));
      if (op === "operation") return reviewOperation(tx, idOfEvent(arg.seq));
      if (op === "undoOperation") {
        await undoOperation(tx, idOfEvent(arg.seq), arg.count, searchable);
        return snapshot(
          tx,
          await revision(tx),
          arg.delta === true ? arg.rev : undefined,
        );
      }
      if (op === "previous") {
        const old = (
          await all(tx, "select previous from events where seq=$1", [
            z.number().int().positive().parse(arg.seq),
          ])
        )[0]?.previous;
        if (!old) throw Error("No previous version");
        return old;
      }
      if (op === "folders")
        return all(tx, "select id,name,parent from folders order by name");
      if (op === "search" || op === "searchCards")
        return findCards(tx, arg, op === "searchCards");
      if (op === "findFiles") {
        const { query, extension, folder, offset, limit } = z
          .object({
            query: z.string().trim().max(250).default(""),
            extension: z.string().min(1).max(60).optional(),
            folder: z.union([id, z.literal("inbox")]).optional(),
            offset: z.number().int().nonnegative().default(0),
            limit: z.number().int().min(1).max(51),
          })
          .parse(arg);
        return all(
          tx,
          `select id, left(data->>'name',160) as title, data->>'folder' as folder,
          f->>'name' as name, f->>'hash' as hash, f->'size' as size
          from cards cross join lateral jsonb_array_elements(data->'files') with ordinality as files(f,n)
          where (strpos(lower(f->>'name'),lower($1))>0 or strpos(lower(data->>'name'),lower($1))>0)
          and ($2::text is null or lower(substring(f->>'name' from '[.]([^.]+)$'))=lower($2))
          and ($3::text is null or data->>'folder'=$3)
          order by (data->>'time')::bigint desc,id,n limit $4 offset $5`,
          [
            query,
            extension?.replace(/^\./, "") ?? null,
            folder ?? null,
            limit,
            offset,
          ],
        );
      }
      if (op === "read" || op === "exportFile") {
        const x = (
          await all(tx, "select data from cards where id=$1", [
            id.parse(arg.id),
          ])
        )[0]?.data;
        if (!x) throw Error("Card not found. / Карточка не найдена.");
        if (op === "exportFile") {
          const file = x.files.find(
            (f: Card["files"][number]) =>
              f.hash === arg.hash && f.name === arg.name,
          );
          if (!file)
            throw Error(
              "Attachment changed or missing. / Вложение изменилось или отсутствует.",
            );
          return file;
        }
        const { linkedIds, tags, color, repeat, monthDay, ...visible } = x;
        return {
          ...visible,
          files: x.files.map((f: { name: string }) => f.name),
        };
      }
      if (op === "moveCards" || op === "removeCards") {
        const removing = op === "removeCards";
        const request = z
          .object({
            folder: removing
              ? z.undefined().optional()
              : z.union([id, z.literal("inbox")]),
            cards: z
              .array(z.object({ id, rev: z.number().int().nonnegative() }))
              .min(1),
          })
          .safeParse(arg);
        if (!request.success)
          throw Error("Invalid selection. / Некорректный выбор карточек.");
        const { cards } = request.data;
        const folder = request.data.folder?.toLowerCase();
        if (
          folder &&
          folder !== "inbox" &&
          !(await all(tx, "select 1 from folders where id=$1", [folder])).length
        )
          throw Error(
            "Destination folder no longer exists. / Папка назначения больше не существует.",
          );

        const entries = await all<{ data: Card | null; stale: boolean }>(
          tx,
          `select c.data, r.rev > $2 or exists (
              select 1 from events e where e.seq > r.rev
                and e.summary->>'id'=r.id::text
                and e.summary->>'folderEvent' is distinct from 'true'
            ) as stale
            from jsonb_to_recordset($1::jsonb) as r(id uuid, rev bigint)
            left join cards c on c.id=r.id`,
          [JSON.stringify(cards), rev],
        );
        if (
          new Set(cards.map((card) => card.id.toLowerCase())).size !==
            cards.length ||
          entries.some(({ data, stale }) => !data || stale)
        )
          throw Error(
            "Selection changed. Refresh and select the cards again. / Выбранные карточки изменились. Обновите список и выделите их заново.",
          );

        const time = Date.now();
        const operationId = randomUUID();
        const changes = entries.flatMap(({ data: previous }) => {
          if (!previous || previous.folder === folder) return [];
          return [
            {
              id: previous.id,
              next: removing ? null : { ...previous, folder, time },
              previous,
              summary: {
                id: previous.id,
                name: previous.name,
                folder: folder ?? previous.folder,
                author: actor,
                time,
                ...(removing
                  ? { action: 51, batchRemove: true }
                  : { action: 49, batchMove: true }),
                operationId,
              },
            },
          ];
        });
        await tx.query(
          `with changes as (
             select * from jsonb_to_recordset($1::jsonb) as x(id uuid, next jsonb, previous jsonb, summary jsonb)
           ), changed as (
             ${removing ? "delete from cards c using changes x where c.id=x.id" : "update cards c set data=x.next from changes x where c.id=x.id"}
           )
           insert into events(summary,previous) select summary,previous from changes`,
          [JSON.stringify(changes)],
        );
        return snapshot(
          tx,
          await revision(tx),
          arg.delta === true ? arg.rev : undefined,
        );
      }
      if (!["add", "import"].includes(op) && arg.rev !== rev) {
        // A concurrent capture in another card must not invalidate this draft.
        const unaffected =
          ["put", "remove"].includes(op) &&
          Number.isSafeInteger(arg.rev) &&
          arg.rev >= 0 &&
          arg.rev < rev &&
          !(
            await all(
              tx,
              "select 1 from events where seq>$1 and summary->>'id'=$2 limit 1",
              [arg.rev, id.parse(arg.item.id)],
            )
          ).length;
        if (op === "deleteFolder") throw Error(folderConflict);
        if (!unaffected)
          throw Error("Conflict: reload the current version / Обновите данные");
      }
      const time = Date.now();
      let summary,
        previous = null,
        payload = null,
        requestId = null;
      if (op === "deleteFolder") {
        const [key, name, parent] = z
          .tuple([id, title, id.nullish()])
          .parse(arg.row);
        const [existing] = await all(
          tx,
          "select name,parent,notes from folders where id=$1",
          [key],
        );
        if (
          !existing ||
          existing.name !== name ||
          existing.parent !== (parent ?? null)
        )
          throw Error(folderConflict);
        const [{ occupied }] = await all<{ occupied: boolean }>(
          tx,
          `select exists(select 1 from folders where parent=$1::uuid)
               or exists(select 1 from cards where lower(data->>'folder')=$1::uuid::text) as occupied`,
          [key],
        );
        if (occupied)
          throw Error(
            "Move cards and subfolders first. / Сначала переместите карточки и подпапки.",
          );
        if (existing.notes)
          throw Error(
            "Clear folder notes first. / Сначала очистите заметки папки.",
          );
        await tx.query("delete from folders where id=$1", [key]);
        summary = {
          id: key,
          name,
          author: actor,
          action: 51,
          time,
          folderEvent: true,
        };
      } else if (op === "folder" || op === "updateFolder") {
        const row = z.tuple([id, title, id.nullish()]).parse(arg.row);
        const notes = z
          .string()
          .trim()
          .max(8000)
          .optional()
          .safeParse(arg.notes);
        if (!notes.success)
          throw Error(
            "Folder notes must be text up to 8000 characters. / Заметки папки должны быть текстом до 8000 символов.",
          );
        if (op === "updateFolder") {
          const [existing] = await all(
            tx,
            "select name,parent,notes from folders where id=$1",
            [row[0]],
          );
          if (
            !existing ||
            existing.name !== arg.before?.[0] ||
            existing.parent !== (arg.before?.[1] ?? null) ||
            (notes.data !== undefined &&
              (existing.notes ?? "") !== arg.beforeNotes)
          )
            throw Error("Folder changed / Папка изменилась");
          if (
            row[2] &&
            (
              await all(
                tx,
                `with recursive subtree as (select id from folders where id=$1 union select f.id from folders f join subtree s on f.parent=s.id) select 1 from subtree where id=$2`,
                [row[0], row[2]],
              )
            ).length
          )
            throw Error("Circular nesting / Циклическая вложенность");
        }
        if (arg.favorite !== undefined && typeof arg.favorite !== "boolean")
          throw Error(
            "Invalid favorite setting / Некорректная настройка избранного",
          );
        await tx.query(
          op === "updateFolder"
            ? "update folders set name=$2,parent=$3,notes=coalesce($4,notes),favorite=coalesce($5,favorite) where id=$1"
            : "insert into folders(id,name,parent,notes,favorite) values ($1,$2,$3,$4,$5)",
          [
            row[0],
            row[1],
            row[2] ?? null,
            notes.data ?? null,
            arg.favorite ?? null,
          ],
        );
        summary = {
          id: row[0],
          name: row[1],
          author: actor,
          action: op === "folder" ? 50 : 49,
          time,
          folderEvent: true,
        };
      } else {
        let next, key, action;
        let trashed = false;
        if (op === "restoreCard") {
          const [deleted] = await all(
            tx,
            `select e.previous ${deletedCard} and e.seq=$1`,
            [idOfEvent(arg.seq)],
          );
          if (!deleted)
            throw Error(
              "Card no longer in trash / Карточки больше нет в корзине",
            );
          next = deleted.previous;
          key = next.id;
          if (
            next.folder !== "inbox" &&
            !(await all(tx, "select 1 from folders where id=$1", [next.folder]))
              .length
          )
            next.folder = "inbox";
          action = 50;
        } else if (op === "undo") {
          const last = (
            await all(tx, "select * from events where seq=$1", [rev])
          )[0];
          if (
            !last ||
            last.summary.folderEvent ||
            last.summary.batchMove ||
            last.summary.operationId ||
            last.summary.action === 28
          )
            throw Error("Nothing to undo");
          key = last.summary.id;
          next = last.previous;
          trashed = !!last.summary.restored;
          action = 28;
        } else if (op === "add" || op === "import") {
          payload =
            op === "import"
              ? z
                  .object({
                    ...fields,
                    files: z.array(attachment).min(1),
                    requestId: id.optional(),
                    operationId: id.toLowerCase().optional(),
                  })
                  .parse(arg)
              : additions.parse(arg);
          if (
            op === "import" &&
            payload.folder !== "inbox" &&
            !payload.body.trim()
          )
            throw Error("Provide --context outside Inbox");
          requestId = payload.requestId ?? null;
          if (requestId) {
            const prior = (
              await all(
                tx,
                'select summary,(\'{"remind":""}\'::jsonb || payload)=$2::jsonb as same from events where request_id=$1',
                [requestId, JSON.stringify(payload)],
              )
            )[0];
            if (prior) {
              if (!prior.same) throw Error("Request ID reused");
              return prior.summary;
            }
          }
          key = randomUUID();
          next = card.parse({
            ...payload,
            steps: ("steps" in payload ? payload.steps : undefined)?.map(
              (name) => ({ name, done: false }),
            ),
            id: key,
            type:
              op === "import"
                ? 33
                : "kind" in payload && payload.kind === "task"
                  ? 31
                  : 32,
          });
        } else if (op === "put" || op === "remove") {
          key = id.parse(arg.item.id);
          next = op === "put" ? card.parse(arg.item) : null;
        } else throw Error("Unknown operation");
        previous =
          (await all(tx, "select data from cards where id=$1", [key]))[0]
            ?.data ?? null;
        if (next && op === "put") {
          if (
            next.files.some((file: Card["files"][number]) => file.container)
          ) {
            const valid = new Set(
              (await fileLayout(tx)).folders.map((f) => f.id),
            );
            for (const file of next.files) {
              if (!file.container || valid.has(file.container)) continue;
              if (
                !previous?.files.some(
                  (old: Card["files"][number]) =>
                    old.container === file.container &&
                    old.hash === file.hash &&
                    old.name === file.name,
                )
              )
                throw Error(
                  "File folder no longer exists. / Папка файлов больше не существует.",
                );
              delete file.container;
            }
          }
          next.repeat =
            arg.item.repeat === undefined ? previous?.repeat : arg.item.repeat;
          scheduleTask(next, previous, new Date(time));
          const color = z
            .enum(labelColors)
            .nullish()
            .safeParse(
              arg.item.color === undefined ? previous?.color : arg.item.color,
            );
          if (!color.success)
            throw Error("Invalid label color / Недопустимый цвет метки");
          if (color.data) next.color = color.data;
          const tags = z
            .array(z.string())
            .transform(normalizeTags)
            .refine(validTags)
            .safeParse(
              arg.item.tags === undefined
                ? (previous?.tags ?? [])
                : arg.item.tags,
            );
          if (!tags.success) throw Error(tagError.en + " / " + tagError.ru);
          if (tags.data.length) next.tags = tags.data;
          const links = z
            .array(id.toLowerCase())
            .safeParse(
              arg.item.linkedIds === undefined
                ? (previous?.linkedIds ?? [])
                : arg.item.linkedIds,
            );
          if (
            !links.success ||
            links.data.includes(key.toLowerCase()) ||
            new Set(links.data).size !== links.data.length
          )
            throw Error(
              "Invalid or repeated card link. / Некорректная или повторная ссылка на карточку.",
            );
          const retained = new Set<string>(previous?.linkedIds);
          const added = links.data.filter((target) => !retained.has(target));
          if (
            added.length &&
            (
              await all(tx, "select id from cards where id = any($1::uuid[])", [
                added,
              ])
            ).length !== added.length
          )
            throw Error(
              "Linked card no longer exists. Remove the link. / Карточка удалена. Уберите ссылку на неё.",
            );
          if (links.data.length) next.linkedIds = links.data;
        }
        if (next) {
          for (const f of next.files) await store.verify(f);
          if (
            next.folder !== "inbox" &&
            !(await all(tx, "select 1 from folders where id=$1", [next.folder]))
              .length
          )
            throw Error("Folder not found");
          if (next.due && next.type !== 31)
            throw Error("Only tasks have due dates");
          if (next.done || next.type !== 31 || !next.inProgress)
            delete next.inProgress;
          const column = next.boardColumn;
          if (!next.inProgress) delete next.boardColumn;
          else if (
            column &&
            !(await boardLayout(tx)).columns.some((c) => c.id === column)
          ) {
            if (op === "put" && previous?.boardColumn !== next.boardColumn)
              throw Error(
                "Column no longer exists. / Колонка больше не существует.",
              );
            delete next.boardColumn;
          }
          if (!action)
            next = {
              ...next,
              time,
              author: previous?.author || actor,
              model:
                previous?.model ??
                (op === "add" || op === "import" ? next.model : undefined),
              doneAt: next.done ? previous?.doneAt || time : null,
            };
          await tx.query(
            "insert into cards values ($1,$2,$3) on conflict(id) do update set data=excluded.data,txt=excluded.txt",
            [key, JSON.stringify(next), searchable(next)],
          );
        } else {
          if (!previous) throw Error("Card not found");
          await tx.query("delete from cards where id=$1", [key]);
        }
        const { name, folder } = next || previous;
        summary = {
          id: key,
          name,
          folder,
          time,
          author: actor,
          model: payload?.model,
          operationId: payload?.operationId,
          restored: op === "restoreCard" || undefined,
          trashed: trashed || undefined,
          action: action ?? (!next ? 51 : previous ? 49 : 50),
        };
      }
      await tx.query(
        "insert into events(summary,previous,request_id,payload) values($1,$2,$3,$4)",
        [
          JSON.stringify(summary),
          JSON.stringify(previous),
          requestId,
          JSON.stringify(payload),
        ],
      );
      if (op === "add" || op === "import") return summary;
      return snapshot(
        tx,
        await revision(tx),
        arg.delta === true ? arg.rev : undefined,
      );
    });
    if (
      ["add", "import", "put", "undo", "restoreCard", "undoOperation"].includes(
        op,
      )
    )
      index.wake();
    return result;
  }
  const hasRequest = async (requestId: string) =>
    (await db.query("select 1 from events where request_id=$1", [requestId]))
      .rows.length > 0;
  // The receipt includes the chosen instant. Edits to the title or body do not re-arm an alert.
  const pendingSQL = `select data->>'name' as name, data->>'remind' as instant,
     'notified:'||c.id::text||':'||(data->>'remind') as receipt,
     (select value from preferences where key='language') as language
     from cards c where data->>'remind'<>'' and data->>'done'='false'
     and not exists (select 1 from preferences where key='notifications' and value='false')
     and not exists (select 1 from preferences where key='notified:'||c.id::text||':'||(data->>'remind'))`;
  const pendingReminders = (until: number) =>
    all<Reminder>(
      db,
      pendingSQL + " and data->>'remind' <= $1 order by instant",
      [new Date(until).toISOString()],
    );
  const hasReminders = async () =>
    !!(await all(db, pendingSQL + " limit 1")).length;
  const privateAlerts = async () =>
    !!(
      await all(
        db,
        "select 1 from preferences where key='privateAlerts' and value='true'",
      )
    ).length;
  const recordReminders = (rows: Reminder[]) =>
    db.transaction(async (tx) => {
      for (const row of rows)
        await tx.query(
          "insert into preferences(key,value) values ($1,$2) on conflict do nothing",
          [row.receipt, new Date().toISOString()],
        );
    });
  const tables = ["preferences", "folders", "cards", "events"] as const;
  const exportData = () =>
    db.transaction(async (tx) => {
      const data: Record<string, unknown> = { version: 1 };
      for (const table of tables)
        data[table] = await all(tx, "select * from " + table);
      return data;
    });
  // Called only for a fresh, private recovery directory.
  const restoreData = async (data: Archive) => {
    await db.transaction(async (tx) => {
      if ((await revision(tx)) !== 0) throw Error("Non-empty destination");
      await tx.query("delete from preferences");
      for (const table of tables) {
        await tx.query(
          "insert into " +
            table +
            " select * from jsonb_populate_recordset(null::" +
            table +
            ",$1::jsonb)",
          [JSON.stringify(data[table])],
        );
      }
      const last = await revision(tx);
      if (last)
        await tx.query("select setval('events_seq_seq',$1,true)", [last]);
    });
    index.wake();
  };
  return {
    run,
    store,
    hasRequest,
    exportData,
    restoreData,
    pendingReminders,
    hasReminders,
    privateAlerts,
    recordReminders,
    indexing: index.busy,
    async close() {
      await index.close();
      await db.close();
    },
  };
}
