import type { Transaction } from "@electric-sql/pglite";
import type { Card } from "../../packages/contracts";
import { randomUUID } from "node:crypto";
import { z } from "zod";
import { all, folderConflict, id, revision, title } from "./library-schema";
import { snapshot } from "./library-layouts";

export async function runBatchCardOp(
  tx: Transaction,
  op: "moveCards" | "removeCards",
  arg: Record<string, any>,
  actor: string,
  rev: number,
) {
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
    new Set(cards.map((card) => card.id.toLowerCase())).size !== cards.length ||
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

export async function runFolderMutation(
  tx: Transaction,
  op: "deleteFolder" | "folder" | "updateFolder",
  arg: Record<string, any>,
  actor: string,
  time: number,
) {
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
      throw Error("Clear folder notes first. / Сначала очистите заметки папки.");
    await tx.query("delete from folders where id=$1", [key]);
    return {
      id: key,
      name,
      author: actor,
      action: 51,
      time,
      folderEvent: true,
    };
  }

  const row = z.tuple([id, title, id.nullish()]).parse(arg.row);
  const notes = z.string().trim().max(8000).optional().safeParse(arg.notes);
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
      (notes.data !== undefined && (existing.notes ?? "") !== arg.beforeNotes)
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
    [row[0], row[1], row[2] ?? null, notes.data ?? null, arg.favorite ?? null],
  );
  return {
    id: row[0],
    name: row[1],
    author: actor,
    action: op === "folder" ? 50 : 49,
    time,
    folderEvent: true,
  };
}
