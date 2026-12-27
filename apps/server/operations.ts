import type { Transaction } from "@electric-sql/pglite";
import type {
  Activity,
  Card,
  OperationReview,
  Versions,
} from "../../packages/contracts";
import { randomUUID } from "node:crypto";
import { fileLayout } from "./library-layouts";

const missing = "Event not found. / Событие не найдено.";
const conflict =
  "Operation changed or a card has newer edits. Nothing was undone. / Операция изменилась или есть более свежие правки. Отмена не выполнена.";

// The next event's previous value is the exact result of this event, including deletions.
export async function versions(tx: Transaction, seq: number) {
  const { rows } = await tx.query<Versions>(
    `select e.previous as before, case when n.seq is null then c.data else n.previous end as after
     from events e left join cards c on c.id=(e.summary->>'id')::uuid
     left join lateral (
       select seq,previous from events where seq>e.seq and summary->>'id'=e.summary->>'id'
       and summary->>'folderEvent' is distinct from 'true' order by seq limit 1
     ) n on true where e.seq=$1 and e.summary->>'folderEvent' is distinct from 'true'`,
    [seq],
  );
  if (!rows.length) throw Error(missing);
  return rows[0];
}

export async function reviewOperation(
  tx: Transaction,
  seq: number,
): Promise<OperationReview> {
  const { rows } = await tx.query<{
    seq: number;
    summary: Activity;
    stale: boolean;
  }>(
    `select e.seq,e.summary, exists(
       select 1 from events newer where newer.seq>e.seq and newer.summary->>'id'=e.summary->>'id'
       and newer.summary->>'folderEvent' is distinct from 'true'
     ) as stale
     from events anchor join events e on (e.seq=anchor.seq or (
       e.summary->>'operationId'=anchor.summary->>'operationId'
       and e.summary->>'author'=anchor.summary->>'author'))
     where anchor.seq=$1 and e.summary->>'folderEvent' is distinct from 'true'
     order by e.seq desc`,
    [seq],
  );
  if (!rows.length) throw Error(missing);
  const events = rows.map(({ seq, summary, stale }) => ({
    ...summary,
    seq,
    stale,
  }));
  const canUndo = events.every(
    (e) =>
      !e.stale &&
      ((e.action === 50 && ["CLI", "MCP"].includes(e.author)) ||
        (e.action === 49 &&
          (e.batchMove || e.batchFileMove) &&
          e.operationId) ||
        (e.action === 51 && e.batchRemove && e.operationId)),
  );
  return { events, canUndo };
}

export async function undoOperation(
  tx: Transaction,
  seq: number,
  count: unknown,
  searchable: (card: Card) => string,
) {
  const { events, canUndo } = await reviewOperation(tx, seq);
  if (!canUndo || events.length !== count || events[0].seq !== seq)
    throw Error(conflict);
  const operationId = randomUUID(),
    time = Date.now();
  const ids = events.map((e) => e.seq);
  if (events[0].batchRemove) {
    const { rows } = await tx.query<{ previous: Card }>(
      "select previous from events where seq=any($1::int[])",
      [ids],
    );
    const cards = rows.map(({ previous }) => ({
      id: previous.id,
      data: previous,
      txt: searchable(previous),
    }));
    const restored = await tx.query(
      `with restored as (
         insert into cards(id,data,txt)
         select id,data,txt from jsonb_to_recordset($1::jsonb) as x(id uuid,data jsonb,txt text)
         where data->>'folder'='inbox' or
           exists(select 1 from folders f where f.id::text=x.data->>'folder')
         returning id,data
       )
       insert into events(summary,previous)
       select jsonb_build_object('id',id,'name',data->>'name','author','You','action',50,
         'restored',true,'time',$2::bigint,'operationId',$3::text,'folder',data->>'folder'),null
       from restored returning seq`,
      [JSON.stringify(cards), time, operationId],
    );
    if (restored.rows.length !== events.length) throw Error(conflict);
    return;
  }
  if (events[0].batchFileMove) {
    const { rows: targets } = await tx.query<{
      id: string;
      data: Card;
      previous: Card;
    }>(
      `select c.id, c.data, e.previous
       from events e join cards c on c.id=(e.summary->>'id')::uuid
       where e.seq=any($1::int[])`,
      [ids],
    );
    if (targets.length !== events.length) throw Error(conflict);
    const validFolders = new Set(
      (await fileLayout(tx)).folders.map((folder) => folder.id),
    );
    const changes = targets.map(({ id, data, previous }) => {
      const next: Card = {
        ...previous,
        files: previous.files.map((file) => {
          if (!file.container || validFolders.has(file.container)) return file;
          const cleaned = { ...file };
          delete cleaned.container;
          return cleaned;
        }),
      };
      return { id, next, previous: data };
    });
    const { rows } = await tx.query(
      `with changes as (
         select * from jsonb_to_recordset($1::jsonb) as x(id uuid, next jsonb, previous jsonb)
       ), changed as (
         update cards c set data=x.next from changes x where c.id=x.id returning c.id
       )
       insert into events(summary,previous)
       select jsonb_build_object('id',x.id,'name',x.previous->>'name','author','You','action',28,
         'time',$2::bigint,'operationId',$3::text,'folder',x.next->>'folder'),x.previous
       from changes x join changed using(id) returning seq`,
      [JSON.stringify(changes), time, operationId],
    );
    if (rows.length !== events.length) throw Error(conflict);
    return;
  }
  const moving = events[0].batchMove;
  const { rows } = await tx.query(
    `with targets as (
       select c.id, c.data, e.previous
       from events e join cards c on c.id=(e.summary->>'id')::uuid
       where e.seq=any($1::int[])
       ${moving ? "and (e.previous->>'folder'='inbox' or exists(select 1 from folders f where f.id::text=e.previous->>'folder'))" : ""}
     ), changed as (
       ${
         moving
           ? "update cards c set data=t.previous from targets t where c.id=t.id returning c.id"
           : "delete from cards c using targets t where c.id=t.id returning c.id"
       }
     )
     insert into events(summary,previous)
     select jsonb_build_object('id',t.id,'name',t.data->>'name','author','You','action',28,
       'time',$2::bigint,'operationId',$3::text,'folder',coalesce(t.previous->>'folder',t.data->>'folder')),t.data
     from targets t join changed using(id) returning seq`,
    [ids, time, operationId],
  );
  if (rows.length !== events.length) throw Error(conflict);
}
