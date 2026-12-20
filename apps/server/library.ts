import type { Transaction } from "@electric-sql/pglite";
import { parseShortcuts } from "../../packages/contracts/shortcuts";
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

const id = z.uuid();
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
  steps: z
    .array(z.object({ name: title, done: z.boolean().default(false) }))
    .max(100)
    .default([]),
  files: z.array(attachment).default([]),
});
export const additions = z.object({
  ...fields,
  kind: z.enum(["note", "task"]).default("note"),
  steps: z.array(title).max(100).optional(),
  requestId: id.optional(),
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
 CREATE UNIQUE INDEX IF NOT EXISTS unique_folder ON folders(lower(name),parent) NULLS NOT DISTINCT;
 CREATE TABLE IF NOT EXISTS cards(id uuid primary key,data jsonb not null,txt text not null);
 CREATE INDEX IF NOT EXISTS next_reminder ON cards ((data->>'remind')) WHERE data->>'remind'<>'' AND data->>'done'='false';
 CREATE INDEX IF NOT EXISTS terms ON cards USING gin(to_tsvector('russian',txt));
 CREATE INDEX IF NOT EXISTS grams ON cards USING gin(txt gin_trgm_ops);
 CREATE TABLE IF NOT EXISTS events(seq serial primary key,summary jsonb not null, previous jsonb,request_id uuid unique,payload jsonb);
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
  async function snapshot(tx: Transaction, rev: number, base?: number) {
    const folders = (await all(tx, "select * from folders order by name")).map(
      ({ id, name, parent }) => (parent ? [id, name, parent] : [id, name]),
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
            "select key,value from preferences where key in ('compact','counts','notifications','privateAlerts','wide','graphite','motionless')",
          )
        ).map((r) => [r.key, r.value === "true"]),
      ),
      rev,
      items,
      ...(changedIds ? { changedIds, base } : {}),
      events,
      folders,
      undo:
        events.length &&
        !events[0].folderEvent &&
        !events[0].batchMove &&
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
            z.object({
              query: z.string().trim().min(1).max(250),
              filter: z.literal([9, 31, 32, 33]),
              grid: z.boolean(),
            }),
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
        const key = z
          .enum([
            "compact",
            "counts",
            "notifications",
            "privateAlerts",
            "wide",
            "graphite",
            "motionless",
          ])
          .parse(arg.key);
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
      if (op === "sync") {
        const indexRev = index.revision();
        return rev === arg.rev
          ? { rev, indexRev }
          : {
              ...(await snapshot(
                tx,
                rev,
                arg.delta === true ? arg.rev : undefined,
              )),
              indexRev,
            };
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
      if (op === "search") {
        const term = z
          .string()
          .max(250)
          .parse(arg.query ?? "")
          .trim()
          .normalize("NFC")
          .toLowerCase();
        const limit = z
          .number()
          .int()
          .min(1)
          .max(50)
          .parse(arg.limit ?? 5);
        const projection = `select id,data->>'name' as name,data->>'folder' as folder,case when data->>'type'='31' then 'task' when data->>'type'='33' then 'file' else 'note' end as kind,data->>'due' as due from cards`;
        if (!term)
          return all(
            tx,
            projection + " order by (data->>'time')::bigint desc,id limit $1",
            [limit],
          );
        const match = `txt like $3 escape '!'
          or to_tsvector('russian',txt) @@ plainto_tsquery('russian',$1)
          or to_tsvector('english',txt) @@ plainto_tsquery('english',$1)`;
        const hits = await all(
          tx,
          projection +
            `
 where (${match}) or id in (
   select r.card_id from attachment_text t
   join card_attachment_refs r using(hash,format)
   where ${match}
 )
 order by (lower(data->>'name')=$1) desc,(strpos(txt,$1)>0) desc,(${match}) desc,
          (data->>'time')::bigint desc,id limit $2`,
          [term, limit, "%" + term.replace(/[!%_]/g, "!$&") + "%"],
        );
        // Fuzzy matching over long texts is expensive and may bury exact results.
        if (hits.length) return hits;
        return all(
          tx,
          projection +
            ` where $1 <% txt order by word_similarity($1,txt) desc,(data->>'time')::bigint desc,id limit $2`,
          [term, limit],
        );
      }
      if (op === "read") {
        const x = (
          await all(tx, "select data from cards where id=$1", [
            id.parse(arg.id),
          ])
        )[0]?.data;
        if (!x) throw Error("Card not found");
        return { ...x, files: x.files.map((f: { name: string }) => f.name) };
      }
      if (op === "moveCards") {
        const request = z
          .object({
            folder: z.union([id, z.literal("inbox")]),
            cards: z
              .array(z.object({ id, rev: z.number().int().nonnegative() }))
              .min(1),
          })
          .safeParse(arg);
        if (!request.success)
          throw Error("Invalid selection. / Некорректный выбор карточек.");
        const { cards } = request.data;
        const folder = request.data.folder.toLowerCase();
        if (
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
        const changes = entries.flatMap(({ data: previous }) => {
          if (!previous || previous.folder === folder) return [];
          return [
            {
              id: previous.id,
              next: { ...previous, folder, time },
              previous,
              summary: {
                id: previous.id,
                name: previous.name,
                folder,
                author: actor,
                time,
                action: 49,
                batchMove: true,
              },
            },
          ];
        });
        await tx.query(
          `with changes as (
             select * from jsonb_to_recordset($1::jsonb) as x(id uuid, next jsonb, previous jsonb, summary jsonb)
           ), moved as (
             update cards c set data=x.next from changes x where c.id=x.id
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
          "select name,parent from folders where id=$1",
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
        if (op === "updateFolder") {
          const [existing] = await all(
            tx,
            "select name,parent from folders where id=$1",
            [row[0]],
          );
          if (
            !existing ||
            existing.name !== arg.before?.[0] ||
            existing.parent !== (arg.before?.[1] ?? null)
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
        await tx.query(
          op === "updateFolder"
            ? "update folders set name=$2,parent=$3 where id=$1"
            : "insert into folders values ($1,$2,$3)",
          [row[0], row[1], row[2] ?? null],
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
        if (op === "undo") {
          const last = (
            await all(tx, "select * from events where seq=$1", [rev])
          )[0];
          if (
            !last ||
            last.summary.folderEvent ||
            last.summary.batchMove ||
            last.summary.action === 28
          )
            throw Error("Nothing to undo");
          key = last.summary.id;
          next = last.previous;
          action = 28;
        } else if (op === "add" || op === "import") {
          payload =
            op === "import"
              ? z
                  .object({
                    ...fields,
                    files: z.array(attachment).min(1),
                    requestId: id.optional(),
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
    if (["add", "import", "put", "undo"].includes(op)) index.wake();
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
