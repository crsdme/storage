import type { PGlite, Transaction } from "@electric-sql/pglite";
import type { Card } from "../../packages/contracts";
import { z } from "zod";
import { attachment } from "./objects";
import { cardPropsSchema, entityTypeIdSchema } from "./schema";

export const id = z.uuid();
export const idOfEvent = (value: unknown) =>
  z.number().int().positive().parse(value);

// Only the latest deletion of an absent card can be restored.
export const deletedCard = `
  from events e
  where (e.summary->>'action'='51' or e.summary->>'trashed'='true')
    and e.summary->>'folderEvent' is distinct from 'true'
    and jsonb_typeof(e.previous)='object'
    and not exists (select 1 from cards where id=(e.summary->>'id')::uuid)
    and not exists (select 1 from events n where n.summary->>'id'=e.summary->>'id' and n.seq>e.seq)`;

export const title = z.string().trim().min(1).max(512);
export const folderConflict =
  "Folder changed. Refresh the folder list. / Папка изменилась. Обновите список папок.";

export const fields = {
  name: title,
  entityType: entityTypeIdSchema.optional(),
  props: cardPropsSchema.optional(),
  model: z.string().trim().min(1).max(96).optional(),
  body: z.string().max(500000).default(""),
  folder: z.union([id, z.literal("inbox")]).default("inbox"),
  due: z.union([z.iso.date(), z.literal("")]).default(""),
  remind: z
    .union([z.iso.datetime({ offset: true }), z.literal("")])
    .default("")
    .transform((v) => (v ? new Date(v).toISOString() : "")),
};

export const card = z.object({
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
  files: z
    .array(attachment.extend({ container: z.uuid().optional() }))
    .max(100)
    .optional(),
  reason: z.string().trim().min(1).max(500).optional(),
  requestId: id.optional(),
  operationId: id.toLowerCase().optional(),
});

export const searchable = (x: Card) =>
  [
    x.name,
    x.body,
    ...(x.steps ?? []).map((s) => s.name),
    ...x.files.map((f) => f.name),
  ]
    .join(" ")
    .toLowerCase();

export const all = async <T = Record<string, any>>(
  tx: Transaction | PGlite,
  sql: string,
  args: unknown[] = [],
) => (await tx.query<T>(sql, args)).rows;

export const revision = async (tx: Transaction) =>
  (await all(tx, "select coalesce(max(seq),0) as n from events"))[0].n;
