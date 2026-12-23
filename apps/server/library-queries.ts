import type { Transaction } from "@electric-sql/pglite";
import type { Card } from "../../packages/contracts";
import { z } from "zod";
import { findCards } from "./search-cards";
import { all, deletedCard, id, idOfEvent } from "./library-schema";

export async function runQueryOp(
  tx: Transaction,
  op: string,
  arg: Record<string, any>,
) {
  if (op === "trash")
    return all(
      tx,
      `select e.seq,e.summary->>'id' as id,e.previous->>'name' as name,
      e.previous->>'folder' as folder, (e.summary->>'time')::float8 as time,
      jsonb_array_length(e.previous->'files') as attachments
      ${deletedCard} and ($1::int is null or e.seq<$1) order by e.seq desc limit 51`,
      [arg.before == null ? null : idOfEvent(arg.before)],
    );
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
    const { query, extension, folder, container, offset, limit } = z
      .object({
        query: z.string().trim().max(250).default(""),
        extension: z.string().min(1).max(60).optional(),
        folder: z.union([id, z.literal("inbox")]).optional(),
        container: z.uuid().optional(),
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
      and ($6::text is null or f->>'container'=$6)
      order by (data->>'time')::bigint desc,id,n limit $4 offset $5`,
      [
        query,
        extension?.replace(/^\./, "") ?? null,
        folder ?? null,
        limit,
        offset,
        container ?? null,
      ],
    );
  }
  if (op === "read" || op === "exportFile") {
    const x = (
      await all(tx, "select data from cards where id=$1", [id.parse(arg.id)])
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
  return undefined;
}
