import type { Transaction } from "@electric-sql/pglite";
import type { Card } from "../../packages/contracts";
import { z } from "zod";
import { findCards } from "./search-cards";
import { buildDigest } from "./digest";
import { readLibrarySchema } from "./schema";
import { readListViews } from "./list-views";
import { all, deletedCard, id, idOfEvent } from "./library-schema";
import {
  assertAgentAccess,
  filterAgentFolders,
  getReadableAgentFolders,
} from "./agent-access";

export async function runQueryOp(
  tx: Transaction,
  op: string,
  arg: Record<string, any>,
  actor = "CLI",
) {
  const isAgent = actor !== "You";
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
  if (op === "folders") {
    const rows = await all<{ id: string; name: string; parent: string | null }>(
      tx,
      "select id,name,parent from folders order by name",
    );
    return isAgent ? filterAgentFolders(tx, rows) : rows;
  }
  if (op === "digest") {
    return buildDigest(tx, arg, isAgent);
  }
  if (op === "schema") {
    const schema = await readLibrarySchema(tx);
    const allViews = await readListViews(tx);
    if (!isAgent) return { schema, listViews: allViews };
    const allowed = new Set(await getReadableAgentFolders(tx));
    const listViews = Object.fromEntries(
      Object.entries(allViews).filter(([folder]) => allowed.has(folder)),
    );
    return { schema, listViews };
  }
  if (op === "search" || op === "searchCards") {
    const allowed =
      isAgent && op === "search" ? await getReadableAgentFolders(tx) : null;
    return findCards(tx, arg, op === "searchCards", allowed);
  }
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
    const allowed = isAgent ? await getReadableAgentFolders(tx) : null;
    if (allowed && (!allowed.length || (folder && !allowed.includes(folder))))
      return [];
    return all(
      tx,
      `select id, left(data->>'name',160) as title, data->>'folder' as folder,
      f->>'name' as name, f->>'hash' as hash, f->'size' as size
      from cards cross join lateral jsonb_array_elements(data->'files') with ordinality as files(f,n)
      where (strpos(lower(f->>'name'),lower($1))>0 or strpos(lower(data->>'name'),lower($1))>0)
      and ($2::text is null or lower(substring(f->>'name' from '[.]([^.]+)$'))=lower($2))
      and ($3::text is null or data->>'folder'=$3)
      and ($6::text is null or f->>'container'=$6)
      and ($7::text[] is null or data->>'folder' = any($7::text[]))
      order by (data->>'time')::bigint desc,id,n limit $4 offset $5`,
      [
        query,
        extension?.replace(/^\./, "") ?? null,
        folder ?? null,
        limit,
        offset,
        container ?? null,
        allowed,
      ],
    );
  }
  if (op === "read" || op === "exportFile") {
    const x = (
      await all(tx, "select data from cards where id=$1", [id.parse(arg.id)])
    )[0]?.data;
    if (!x) throw Error("Card not found. / Карточка не найдена.");
    if (isAgent) await assertAgentAccess(tx, x.folder, "read");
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
