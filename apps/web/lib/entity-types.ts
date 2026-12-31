import {
  defaultLibrarySchema,
  resolveEntityTypeId,
  type Card,
  type EntityTypeDefinition,
  type Language,
  type LibrarySchema,
  type PropertyValue,
} from "../../../packages/contracts";

export function getEntityTypes(
  schema: LibrarySchema | undefined,
  lang: Language,
): EntityTypeDefinition[] {
  return schema?.entityTypes?.length
    ? schema.entityTypes
    : defaultLibrarySchema(lang).entityTypes;
}

export function findEntityType(
  schema: LibrarySchema | undefined,
  card: Pick<Card, "type" | "entityType">,
  lang: Language,
): EntityTypeDefinition | undefined {
  const list = getEntityTypes(schema, lang);
  const id = resolveEntityTypeId(card);
  return list.find((t) => t.id === id) ?? list[0];
}

export function legacyTypeFor(et: EntityTypeDefinition): 31 | 32 | 33 {
  if (et.id === "file") return 33;
  if (
    et.showCheckbox ||
    et.id === "task" ||
    et.properties.some((p) => p.id === "done" && p.type === "checkbox")
  )
    return 31;
  return 32;
}

export function applyEntityTypeDefaults<T extends Card>(
  draft: T,
  et: EntityTypeDefinition,
): T {
  const nextProps: Record<string, PropertyValue> = { ...(draft.props ?? {}) };
  for (const prop of et.properties) {
    if (
      prop.defaultValue !== undefined &&
      prop.id !== "done" &&
      nextProps[prop.id] === undefined
    ) {
      nextProps[prop.id] = prop.defaultValue;
    }
  }
  const nextType = legacyTypeFor(et);
  return {
    ...draft,
    entityType: et.id,
    type: nextType,
    props: Object.keys(nextProps).length ? nextProps : undefined,
    ...(nextType !== 31 ? { due: "", done: false, repeat: null } : {}),
  };
}
