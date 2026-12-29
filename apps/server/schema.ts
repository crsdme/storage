import type { Transaction } from "@electric-sql/pglite";
import { z } from "zod";
import {
  defaultLibrarySchema,
  labelColors,
  propertyTypes,
  type LibrarySchema,
} from "../../packages/contracts";
import { all } from "./library-schema";

export const propertyValueSchema = z.union([
  z.string().max(4000),
  z.number().finite(),
  z.boolean(),
  z.array(z.string().max(120)).max(100),
  z.null(),
]);

export const entityTypeIdSchema = z.string().trim().min(1).max(64);

export const cardPropsSchema = z
  .record(z.string().trim().min(1).max(64), propertyValueSchema)
  .refine((r) => Object.keys(r).length <= 100, {
    message: "Too many properties on a card. / Слишком много свойств у карточки.",
  });

const selectOptionSchema = z.object({
  id: z.string().trim().min(1).max(64),
  label: z.string().trim().min(1).max(80),
  color: z.enum(labelColors).optional(),
});

const propertyDefSchema = z.object({
  id: z.string().trim().min(1).max(64),
  name: z.string().trim().min(1).max(80),
  type: z.enum(propertyTypes),
  options: z.array(selectOptionSchema).max(60).optional(),
  multiple: z.boolean().optional(),
  defaultValue: propertyValueSchema.optional(),
});

const entityTypeDefSchema = z.object({
  id: entityTypeIdSchema,
  name: z.string().trim().min(1).max(80),
  icon: z.string().trim().min(1).max(32).default("list"),
  color: z.string().trim().max(32).optional(),
  showCheckbox: z.boolean().optional(),
  properties: z.array(propertyDefSchema).max(50),
  defaultBody: z.string().max(20000).optional(),
});

const librarySchemaInput = z.object({
  version: z.number().int().min(0).default(0),
  entityTypes: z.array(entityTypeDefSchema).min(1).max(50),
});

export async function readLibrarySchema(
  tx: Transaction,
): Promise<LibrarySchema> {
  const [row] = await all(
    tx,
    "select value from preferences where key='librarySchema'",
  );
  if (row) {
    try {
      return JSON.parse(row.value) as LibrarySchema;
    } catch {
      // fall through to default presets
    }
  }
  const [langRow] = await all(
    tx,
    "select value from preferences where key='language'",
  );
  const lang = langRow?.value === "ru" ? "ru" : "en";
  return defaultLibrarySchema(lang);
}

export async function saveLibrarySchema(
  tx: Transaction,
  raw: unknown,
): Promise<LibrarySchema> {
  const parsed = librarySchemaInput.parse(raw);
  const current = await readLibrarySchema(tx);

  const typeIds = new Set<string>();
  for (const et of parsed.entityTypes) {
    if (typeIds.has(et.id)) {
      throw Error(
        `Duplicate entity type ID: ${et.id}. / Дублирующийся ID типа сущности: ${et.id}.`,
      );
    }
    typeIds.add(et.id);
    const propIds = new Set<string>();
    for (const prop of et.properties) {
      if (propIds.has(prop.id)) {
        throw Error(
          `Duplicate property ID "${prop.id}" in "${et.name}". / Дублирующееся поле «${prop.id}» в «${et.name}».`,
        );
      }
      propIds.add(prop.id);
    }
  }

  const next: LibrarySchema = {
    version: Math.max(current.version, parsed.version) + 1,
    entityTypes: parsed.entityTypes,
  };
  await tx.query(
    "insert into preferences values ('librarySchema',$1) on conflict(key) do update set value=excluded.value",
    [JSON.stringify(next)],
  );
  return next;
}
