import type { Transaction } from "@electric-sql/pglite";
import { z } from "zod";
import { labelColors } from "../../packages/contracts";
import {
  modifiedRange,
  type SearchFilters,
} from "../../packages/contracts/search";
export const searchKind = z.literal([9, 31, 32, 33]);
export const searchFilters = z
  .object({
    folder: z.union([z.uuid(), z.literal("inbox")]).optional(),
    from: z.iso.date().optional(),
    to: z.iso.date().optional(),
    fileType: z.string().min(1).max(60).toLowerCase().optional(),
    author: z.string().min(1).max(512).optional(),
    tag: z.string().min(1).max(64).optional(),
    color: z.enum(labelColors).optional(),
    status: z.enum(["open", "done"]).optional(),
  })
  .refine(({ from, to }) => !from || !to || from <= to, {
    message: "Invalid date range. / Некорректный диапазон дат.",
  });

function scopeFor(
  params: unknown[],
  filters?: SearchFilters,
  kind?: number,
  allowedFolders?: string[] | null,
) {
  const bind = (value: unknown) => "$" + params.push(value);
  const conditions: string[] = [];
  if (allowedFolders)
    conditions.push(`data->>'folder' = any(${bind(allowedFolders)}::text[])`);
  if (filters?.folder === "inbox") conditions.push("data->>'folder'='inbox'");
  else if (filters?.folder) {
    conditions.push(`data->>'folder' in (
             with recursive matching_folders as (
               select id from folders where id=${bind(filters.folder)}::uuid
               union select f.id from folders f join matching_folders p on f.parent=p.id
             )
             select id::text from matching_folders
           )`);
  }
  const { from, until } = modifiedRange(filters);
  if (from !== null)
    conditions.push(`(data->>'time')::bigint>=${bind(from)}::bigint`);
  if (until !== null)
    conditions.push(`(data->>'time')::bigint<${bind(until)}::bigint`);
  if (filters?.author)
    conditions.push(`data->>'author'=${bind(filters.author)}`);
  if (filters?.tag) conditions.push(`(data->'tags') ? ${bind(filters.tag)}`);
  if (filters?.color) conditions.push(`data->>'color'=${bind(filters.color)}`);
  if (filters?.status === "done") conditions.push("(data->>'done')::boolean is true");
  if (filters?.status === "open") conditions.push("coalesce((data->>'done')::boolean, false) is false");
  if (filters?.fileType) {
    conditions.push(`exists (
             select 1 from jsonb_array_elements(data->'files') as a(file)
             where lower(substring(file->>'name' from '[.]([^.]+)$'))=${bind(filters.fileType)}
           )`);
  }
  if (kind === 31 || kind === 32)
    conditions.push(`data->>'type'=${bind(String(kind))}`);
  if (kind === 33)
    conditions.push(
      "(data->>'type'='33' or jsonb_array_length(data->'files')>0)",
    );
  return conditions.length ? " and " + conditions.join(" and ") : "";
}

export async function findCards(
  tx: Transaction,
  arg: Record<string, unknown>,
  advanced: boolean,
  allowedFolders?: string[] | null,
) {
  if (allowedFolders && !allowedFolders.length) return [];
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
  const filters = advanced
    ? searchFilters.optional().parse(arg.filters)
    : undefined;
  const kind = advanced ? searchKind.optional().parse(arg.kind) : undefined;

  if (!term) {
    const params = [limit] as unknown[];
    const scope = scopeFor(params, filters, kind, allowedFolders);
    return (
      await tx.query(
        projection +
          ` where true${scope} order by (data->>'time')::bigint desc,id limit $1`,
        params,
      )
    ).rows;
  }
  const match = `txt like $3 escape '!'
    or to_tsvector('russian',txt) @@ plainto_tsquery('russian',$1)
    or to_tsvector('english',txt) @@ plainto_tsquery('english',$1)`;
  const params: unknown[] = [
    term,
    limit,
    "%" + term.replace(/[!%_]/g, "!$&") + "%",
  ];
  const scope = scopeFor(params, filters, kind, allowedFolders);
  const hits = await tx.query(
    projection +
      `
    where ((${match}) or id in (
      select r.card_id from attachment_text t
      join card_attachment_refs r using(hash,format)
      where ${match}
    ))${scope}
    order by (lower(data->>'name')=$1) desc,(strpos(txt,$1)>0) desc,(${match}) desc,
      (data->>'time')::bigint desc,id limit $2`,
    params,
  );
  if (hits.rows.length) return hits.rows;
  // Use fuzzy matching only when there are no literal or full-text hits.
  const fuzzyParams: unknown[] = [term, limit];
  const fuzzyScope = scopeFor(fuzzyParams, filters, kind, allowedFolders);
  return (
    await tx.query(
      projection +
        ` where $1 <% txt${fuzzyScope} order by word_similarity($1,txt) desc,(data->>'time')::bigint desc,id limit $2`,
      fuzzyParams,
    )
  ).rows;
}
