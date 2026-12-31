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

const propFilterSchema = z
  .object({
    id: z.string().trim().min(1).max(64),
    value: z.union([z.string().max(500), z.number(), z.boolean()]),
  })
  .optional();

function scopeFor(
  params: unknown[],
  filters?: SearchFilters,
  kind?: number,
  allowedFolders?: string[] | null,
  entityType?: string,
  prop?: { id: string; value: string | number | boolean },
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
  if (entityType) {
    const legacy =
      entityType === "task"
        ? "31"
        : entityType === "note"
          ? "32"
          : entityType === "file"
            ? "33"
            : null;
    if (legacy) {
      conditions.push(
        `(data->>'entityType'=${bind(entityType)} or (data->>'entityType' is null and data->>'type'=${bind(legacy)}))`,
      );
    } else {
      conditions.push(`data->>'entityType'=${bind(entityType)}`);
    }
  }
  if (prop) {
    const keyBind = bind(prop.id);
    if (typeof prop.value === "boolean") {
      conditions.push(
        `coalesce((data->'props'->>${keyBind})::boolean, false) is ${prop.value ? "true" : "false"}`,
      );
    } else if (typeof prop.value === "number") {
      conditions.push(`(data->'props'->>${keyBind})::numeric=${bind(prop.value)}`);
    } else {
      const valBind = bind(prop.value);
      conditions.push(
        `(data->'props'->>${keyBind}=${valBind} or (jsonb_typeof(data->'props'->${keyBind})='array' and (data->'props'->${keyBind}) ? ${valBind}))`,
      );
    }
  }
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
  const projection = `select id,data->>'name' as name,data->>'folder' as folder,case when data->>'type'='31' then 'task' when data->>'type'='33' then 'file' else 'note' end as kind,data->>'entityType' as "entityType",data->>'due' as due from cards`;
  const filters = advanced
    ? searchFilters.optional().parse(arg.filters)
    : undefined;
  const kind = advanced ? searchKind.optional().parse(arg.kind) : undefined;
  const entityType = z
    .string()
    .trim()
    .min(1)
    .max(64)
    .optional()
    .parse(arg.entityType);
  const prop = propFilterSchema.parse(arg.prop);

  if (!term) {
    const params = [limit] as unknown[];
    const scope = scopeFor(
      params,
      filters,
      kind,
      allowedFolders,
      entityType,
      prop,
    );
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
  const scope = scopeFor(
    params,
    filters,
    kind,
    allowedFolders,
    entityType,
    prop,
  );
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
  const fuzzyScope = scopeFor(
    fuzzyParams,
    filters,
    kind,
    allowedFolders,
    entityType,
    prop,
  );
  return (
    await tx.query(
      projection +
        ` where $1 <% txt${fuzzyScope} order by word_similarity($1,txt) desc,(data->>'time')::bigint desc,id limit $2`,
      fuzzyParams,
    )
  ).rows;
}
