import type { Transaction } from "@electric-sql/pglite";
import type { Card } from "../../packages/contracts";
import { randomUUID } from "node:crypto";
import { z } from "zod";
import { all, id, revision } from "./library-schema";
import { fileLayout, snapshot } from "./library-layouts";

const invalidSelection =
  "Invalid file selection. / Некорректный выбор вложений.";
const layoutChanged =
  "File folders changed. Refresh and try again. / Папки файлов изменились. Обновите список и повторите перенос.";
const folderMissing =
  "File folder no longer exists. / Папка файлов больше не существует.";
const selectionChanged =
  "Selection changed. Refresh and select the files again. / Выбранные вложения изменились. Обновите список и выделите их заново.";

export async function runBatchFileMove(
  tx: Transaction,
  arg: Record<string, any>,
  actor: string,
  rev: number,
) {
  const request = z
    .object({
      container: z.union([z.literal(""), z.uuid()]),
      fileLayoutVersion: z.number().int().nonnegative(),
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

  const { container, fileLayoutVersion, files } = request.data;
  const layout = await fileLayout(tx);
  if (layout.version !== fileLayoutVersion) throw Error(layoutChanged);

  const validFolders = new Set(layout.folders.map((folder) => folder.id));
  if (container && !validFolders.has(container)) throw Error(folderMissing);

  const seenRefs = new Set<string>();
  const byCard = new Map<
    string,
    { id: string; rev: number; indices: Set<number> }
  >();
  for (const item of files) {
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
  const target = container || undefined;
  const changes: {
    id: Card["id"];
    next: Card;
    previous: Card;
    summary: Record<string, unknown>;
  }[] = [];

  for (const { data: previous } of entries) {
    if (!previous) throw Error(selectionChanged);
    const group = byCard.get(String(previous.id).toLowerCase());
    if (!group) throw Error(selectionChanged);
    for (const index of group.indices) {
      if (index >= previous.files.length) throw Error(selectionChanged);
    }

    let modified = false;
    const nextFiles = previous.files.map((file, index) => {
      if (!group.indices.has(index)) return file;
      const effective =
        file.container && validFolders.has(file.container)
          ? file.container
          : undefined;
      if (effective === target && file.container === target) return file;
      modified = true;
      const updated = { ...file };
      if (target) updated.container = target;
      else delete updated.container;
      return updated;
    });

    if (!modified) continue;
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
        batchFileMove: true,
        operationId,
      },
    });
  }

  if (changes.length) {
    await tx.query(
      `with changes as (
         select * from jsonb_to_recordset($1::jsonb) as x(id uuid, next jsonb, previous jsonb, summary jsonb)
       ), changed as (
         update cards c set data=x.next from changes x where c.id=x.id
       )
       insert into events(summary,previous) select summary,previous from changes`,
      [JSON.stringify(changes)],
    );
  }

  return snapshot(
    tx,
    await revision(tx),
    arg.delta === true ? arg.rev : undefined,
  );
}
