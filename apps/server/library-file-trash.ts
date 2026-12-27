import type { Transaction } from "@electric-sql/pglite";
import type { Attachment, Card, FileTrashEntry } from "../../packages/contracts";
import type { objects } from "./objects";
import { randomUUID } from "node:crypto";
import { z } from "zod";
import { all, id, idOfEvent, revision } from "./library-schema";
import { fileLayout, snapshot } from "./library-layouts";
import { attachment } from "./objects";

const invalidSelection =
  "Invalid file selection. / Некорректный выбор вложений.";
const selectionChanged =
  "Selection changed. Refresh and select the files again. / Выбранные вложения изменились. Обновите список и выделите их заново.";
const fileNotInTrash =
  "File is no longer in trash. / Файл уже отсутствует в корзине.";
const cardMissing =
  "Card was deleted. Restore the card first. / Карточка удалена. Сначала восстановите карточку.";

export async function runBatchFileTrash(
  tx: Transaction,
  arg: Record<string, any>,
  actor: string,
  rev: number,
) {
  const request = z
    .object({
      files: z
        .array(
          z.object({
            cardId: id,
            index: z.number().int().nonnegative(),
            rev: z.number().int().nonnegative(),
          }),
        )
        .min(1),
    })
    .safeParse(arg);
  if (!request.success) throw Error(invalidSelection);

  const seenRefs = new Set<string>();
  const byCard = new Map<
    string,
    { id: string; rev: number; indices: Set<number> }
  >();
  for (const item of request.data.files) {
    if (item.rev > rev) throw Error(selectionChanged);
    const cid = item.cardId.toLowerCase();
    const refKey = `${cid}:${item.index}`;
    if (seenRefs.has(refKey)) throw Error(invalidSelection);
    seenRefs.add(refKey);
    const existing = byCard.get(cid);
    if (existing) {
      existing.rev = Math.min(existing.rev, item.rev);
      existing.indices.add(item.index);
    } else {
      byCard.set(cid, {
        id: item.cardId,
        rev: item.rev,
        indices: new Set([item.index]),
      });
    }
  }

  const cardChecks = [...byCard.values()].map(({ id: cardId, rev: cardRev }) => ({
    id: cardId,
    rev: cardRev,
  }));
  const entries = await all<{ data: Card | null; stale: boolean }>(
    tx,
    `select c.data, r.rev > $2 or exists (
        select 1 from events e where e.seq > r.rev
          and e.summary->>'id'=r.id::text
          and e.summary->>'folderEvent' is distinct from 'true'
      ) as stale
      from jsonb_to_recordset($1::jsonb) as r(id uuid, rev bigint)
      left join cards c on c.id=r.id`,
    [JSON.stringify(cardChecks), rev],
  );
  if (
    entries.length !== cardChecks.length ||
    entries.some(({ data, stale }) => !data || stale)
  )
    throw Error(selectionChanged);

  const time = Date.now();
  const operationId = randomUUID();
  const changes: {
    id: Card["id"];
    next: Card;
    previous: Card;
    summary: Record<string, unknown>;
    payload: { trashedFiles: Attachment[] };
  }[] = [];

  for (const { data: previous } of entries) {
    if (!previous) throw Error(selectionChanged);
    const group = byCard.get(String(previous.id).toLowerCase());
    if (!group) throw Error(selectionChanged);
    for (const index of group.indices) {
      if (index >= previous.files.length) throw Error(selectionChanged);
    }
    const trashedFiles: Attachment[] = [];
    const nextFiles: Attachment[] = [];
    previous.files.forEach((file, index) => {
      if (group.indices.has(index)) trashedFiles.push(file);
      else nextFiles.push(file);
    });
    if (!trashedFiles.length) continue;
    changes.push({
      id: previous.id,
      next: { ...previous, files: nextFiles, time },
      previous,
      summary: {
        id: previous.id,
        name: previous.name,
        folder: previous.folder,
        author: actor,
        time,
        action: 49,
        batchFileTrash: true,
        operationId,
      },
      payload: { trashedFiles },
    });
  }

  if (changes.length) {
    await tx.query(
      `with changes as (
         select * from jsonb_to_recordset($1::jsonb)
           as x(id uuid, next jsonb, previous jsonb, summary jsonb, payload jsonb)
       ), changed as (
         update cards c set data=x.next from changes x where c.id=x.id
       )
       insert into events(summary,previous,payload)
       select summary,previous,payload from changes`,
      [JSON.stringify(changes)],
    );
  }

  return snapshot(
    tx,
    await revision(tx),
    arg.delta === true ? arg.rev : undefined,
  );
}

export async function listFileTrash(
  tx: Transaction,
  arg: Record<string, any>,
): Promise<FileTrashEntry[]> {
  const before = arg.before == null ? null : idOfEvent(arg.before);
  return all<FileTrashEntry>(
    tx,
    `select e.seq, (f.pos - 1)::int as "fileIndex",
       e.summary->>'id' as "cardId",
       coalesce(c.data->>'name', e.previous->>'name', e.summary->>'name', '') as "cardName",
       f.file->>'name' as name,
       (f.file->>'size')::double precision as size,
       f.file->>'hash' as hash,
       f.file->>'container' as container,
       (e.summary->>'time')::double precision as time
     from events e
     cross join lateral jsonb_array_elements(e.payload->'trashedFiles') with ordinality as f(file, pos)
     left join cards c on c.id = (e.summary->>'id')::uuid
     where e.summary->>'batchFileTrash' = 'true'
       and jsonb_typeof(e.payload->'trashedFiles') = 'array'
       and ($1::int is null or e.seq < $1)
       and not exists (
         select 1 from events r
         where r.seq > e.seq
           and (
             r.summary->>'restoredFileRef' = e.seq::text || ':' || (f.pos - 1)::text
             or (
               e.summary->>'operationId' is not null
               and r.summary->>'undoneOperationId' = e.summary->>'operationId'
             )
           )
       )
     order by e.seq desc, f.pos asc
     limit 51`,
    [before],
  );
}

export async function runRestoreFile(
  tx: Transaction,
  store: Awaited<ReturnType<typeof objects>>,
  arg: Record<string, any>,
  actor: string,
  _rev: number,
) {
  const seq = idOfEvent(arg.seq);
  const fileIndex = z.number().int().nonnegative().parse(arg.fileIndex);
  const [event] = await all<{
    cardId: string;
    operationId: string | null;
    files: Attachment[] | null;
  }>(
    tx,
    `select summary->>'id' as "cardId",
       summary->>'operationId' as "operationId",
       payload->'trashedFiles' as files
     from events
     where seq=$1 and summary->>'batchFileTrash'='true'`,
    [seq],
  );
  if (!event || !Array.isArray(event.files) || fileIndex >= event.files.length)
    throw Error(fileNotInTrash);

  const ref = `${seq}:${fileIndex}`;
  const alreadyRestored = await all(
    tx,
    `select 1 from events where seq > $1 and summary->>'restoredFileRef' = $2 limit 1`,
    [seq, ref],
  );
  if (alreadyRestored.length) throw Error(fileNotInTrash);

  const [row] = await all<{ data: Card }>(
    tx,
    "select data from cards where id=$1",
    [event.cardId],
  );
  if (!row) throw Error(cardMissing);

  const file = { ...event.files[fileIndex] };
  await store.verify(attachment.parse(file));

  const layout = await fileLayout(tx);
  const validFolders = new Set(layout.folders.map((folder) => folder.id));
  if (file.container && !validFolders.has(file.container))
    delete file.container;

  const previous = row.data;
  const time = Date.now();
  const next: Card = {
    ...previous,
    files: [...previous.files, file],
    time,
  };
  await tx.query("update cards set data=$1 where id=$2", [
    JSON.stringify(next),
    previous.id,
  ]);
  await tx.query("insert into events(summary,previous) values($1,$2)", [
    JSON.stringify({
      id: previous.id,
      name: previous.name,
      folder: previous.folder,
      author: actor,
      time,
      action: 49,
      restoredFile: true,
      restoredFileRef: ref,
    }),
    JSON.stringify(previous),
  ]);

  return snapshot(
    tx,
    await revision(tx),
    arg.delta === true ? arg.rev : undefined,
  );
}
