import { msg, t, type MessageKey } from "../../locales";
import { ArrowDown, ArrowUp, Plus, RotateCcw, Trash2, X } from "lucide-react";
import { useEffect, useState } from "react";
import {
  defaultLibrarySchema,
  propertyTypes,
  type EntityTypeDefinition,
  type Language,
  type LibrarySchema,
  type PropertyDefinition,
  type PropertyType,
} from "../../../../packages/contracts";
import { useLibrary } from "../../contexts/library-context";
import { Choice } from "../../components/inputs";
import { ListMetaPicker } from "../../components/list-meta-picker";
import { resolveListIcon } from "../../lib/list-appearance";

const TYPE_LABELS: Record<PropertyType, MessageKey> = {
  text: "propTypeText",
  number: "propTypeNumber",
  checkbox: "propTypeCheckbox",
  select: "propTypeSelect",
  multi_select: "propTypeMultiSelect",
  date: "propTypeDate",
  url: "propTypeUrl",
  relation: "propTypeRelation",
  list: "propTypeList",
  files: "propTypeFiles",
  color: "propTypeColor",
  reminder: "propTypeReminder",
};

function makeId(prefix: string) {
  return `${prefix}_${Math.random().toString(36).slice(2, 8)}`;
}

export function SettingsSchema({
  lang,
  live,
  busy,
}: {
  lang: Language;
  live: boolean;
  busy: boolean;
}) {
  const ru = lang === "ru";
  const { db, change, save: saveDemo } = useLibrary();
  const baseSchema = db.schema ?? defaultLibrarySchema(lang);

  const [draft, setDraft] = useState<LibrarySchema>(baseSchema);
  const [selectedId, setSelectedId] = useState<string>(
    baseSchema.entityTypes[0]?.id ?? "task",
  );
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState<{ text: string; err?: boolean } | null>(null);
  const [newOptionByProp, setNewOptionByProp] = useState<Record<string, string>>({});

  useEffect(() => {
    if (db.schema) setDraft(db.schema);
  }, [db.schema]);

  const dirty = JSON.stringify(draft) !== JSON.stringify(baseSchema);
  const active =
    draft.entityTypes.find((t) => t.id === selectedId) ?? draft.entityTypes[0];

  const typeOptions: [string, string][] = propertyTypes.map((pt) => [
    pt,
    msg(ru)[TYPE_LABELS[pt]],
  ]);

  function updateActive(patch: Partial<EntityTypeDefinition>) {
    if (!active) return;
    setDraft((prev) => ({
      ...prev,
      entityTypes: prev.entityTypes.map((t) =>
        t.id === active.id ? { ...t, ...patch } : t,
      ),
    }));
  }

  function addEntityType() {
    const id = makeId("type");
    const next: EntityTypeDefinition = {
      id,
      name: msg(ru).settingsNewType,
      icon: "sparkles",
      properties: [
        { id: "tags", name: msg(ru).cardsTags, type: "multi_select", options: [] },
      ],
    };
    setDraft((prev) => ({ ...prev, entityTypes: [...prev.entityTypes, next] }));
    setSelectedId(id);
  }

  function removeActiveType() {
    if (!active || draft.entityTypes.length <= 1) return;
    const remaining = draft.entityTypes.filter((t) => t.id !== active.id);
    setDraft((prev) => ({ ...prev, entityTypes: remaining }));
    setSelectedId(remaining[0].id);
  }

  function addProperty() {
    if (!active) return;
    const nextProp: PropertyDefinition = {
      id: makeId("prop"),
      name: msg(ru).settingsNewProperty,
      type: "text",
    };
    updateActive({ properties: [...active.properties, nextProp] });
  }

  function updateProp(propId: string, patch: Partial<PropertyDefinition>) {
    if (!active) return;
    updateActive({
      properties: active.properties.map((p) => {
        if (p.id !== propId) return p;
        const merged = { ...p, ...patch };
        if (
          patch.type &&
          (patch.type === "select" || patch.type === "multi_select") &&
          !merged.options
        ) {
          merged.options = [];
        }
        return merged;
      }),
    });
  }

  function moveProp(index: number, delta: -1 | 1) {
    if (!active) return;
    const target = index + delta;
    if (target < 0 || target >= active.properties.length) return;
    const copy = [...active.properties];
    const [item] = copy.splice(index, 1);
    copy.splice(target, 0, item);
    updateActive({ properties: copy });
  }

  function removeProp(propId: string) {
    if (!active) return;
    updateActive({
      properties: active.properties.filter((p) => p.id !== propId),
    });
  }

  function addOption(prop: PropertyDefinition) {
    const label = (newOptionByProp[prop.id] ?? "").trim();
    if (!label) return;
    const options = [...(prop.options ?? []), { id: makeId("opt"), label }];
    updateProp(prop.id, { options });
    setNewOptionByProp((prev) => ({ ...prev, [prop.id]: "" }));
  }

  function removeOption(prop: PropertyDefinition, optId: string) {
    updateProp(prop.id, {
      options: (prop.options ?? []).filter((o) => o.id !== optId),
    });
  }

  async function save() {
    if (saving || busy) return;
    setSaving(true);
    setNotice(null);
    try {
      if (live) {
        const ok = await change("saveSchema", { schema: draft });
        if (!ok) return;
      } else {
        const next = { ...draft, version: draft.version + 1 };
        saveDemo({ ...db, schema: next });
        setDraft(next);
      }
      setNotice({ text: msg(ru).settingsEntitySchemaSaved });
    } catch (e) {
      setNotice({
        text: e instanceof Error ? e.message : String(e),
        err: true,
      });
    } finally {
      setSaving(false);
    }
  }

  function resetPresets() {
    const presets = defaultLibrarySchema(lang);
    setDraft({ ...presets, version: draft.version });
    setSelectedId(presets.entityTypes[0].id);
  }

  return (
    <div className="settingStack">
      <small>
        {msg(ru).settingsThereAreNoHardcoded}
      </small>

      <div className="schemaTypeTabs">
        {draft.entityTypes.map((et) => {
          const Icon = resolveListIcon(et.icon);
          return (
            <button
              key={et.id}
              type="button"
              className={"schemaTypeTab" + (active?.id === et.id ? " active" : "")}
              onClick={() => setSelectedId(et.id)}
            >
              <Icon style={et.color ? { color: et.color } : undefined} />
              <span>{et.name}</span>
            </button>
          );
        })}
        <button type="button" className="schemaTypeAdd" onClick={addEntityType}>
          <Plus />
          {msg(ru).settingsNewType}
        </button>
      </div>

      {active && (
        <div className="settingCard schemaEditorCard">
          <div className="schemaTypeHeader">
            <input
              aria-label={msg(ru).settingsTypeName}
              value={active.name}
              maxLength={80}
              onChange={(e) => updateActive({ name: e.target.value })}
            />
            {draft.entityTypes.length > 1 && (
              <button
                type="button"
                className="dangerBtn"
                title={msg(ru).settingsDeleteType}
                onClick={removeActiveType}
              >
                <Trash2 />
              </button>
            )}
          </div>

          <ListMetaPicker
            ru={ru}
            icon={active.icon}
            color={active.color ?? ""}
            onIcon={(icon) => updateActive({ icon })}
            onColor={(color) => updateActive({ color })}
          />

          <label className="settingToggle">
            <span className="settingLabel">
              {msg(ru).settingsShowCheckboxInList}
            </span>
            <input
              type="checkbox"
              role="switch"
              checked={Boolean(active.showCheckbox)}
              onChange={(e) => updateActive({ showCheckbox: e.target.checked })}
            />
          </label>

          <div className="schemaPropsHead">
            <h4>{msg(ru).settingsProperties}</h4>
            <button type="button" onClick={addProperty}>
              <Plus />
              {msg(ru).settingsAddProperty}
            </button>
          </div>

          <div className="schemaPropsList">
            {active.properties.map((prop, idx) => (
              <div className="schemaPropItem" key={prop.id}>
                <div className="schemaPropRow">
                  <input
                    aria-label={msg(ru).settingsPropertyName}
                    value={prop.name}
                    maxLength={80}
                    onChange={(e) => updateProp(prop.id, { name: e.target.value })}
                  />
                  <Choice
                    label={msg(ru).settingsPropertyType}
                    value={prop.type}
                    options={typeOptions}
                    change={(v) => updateProp(prop.id, { type: v as PropertyType })}
                    align="end"
                  />
                  <button
                    type="button"
                    className="schemaIconBtn"
                    disabled={idx === 0}
                    title={msg(ru).viewsMoveUp}
                    onClick={() => moveProp(idx, -1)}
                  >
                    <ArrowUp />
                  </button>
                  <button
                    type="button"
                    className="schemaIconBtn"
                    disabled={idx === active.properties.length - 1}
                    title={msg(ru).viewsMoveDown}
                    onClick={() => moveProp(idx, 1)}
                  >
                    <ArrowDown />
                  </button>
                  <button
                    type="button"
                    className="schemaIconBtn danger"
                    title={msg(ru).settingsDeleteProperty}
                    onClick={() => removeProp(prop.id)}
                  >
                    <Trash2 />
                  </button>
                </div>

                {prop.type === "files" && (
                  <div className="schemaOptionsRow">
                    <Choice
                      label={msg(ru).settingsFileCount}
                      value={prop.multiple === false ? "single" : "multiple"}
                      options={[
                        ["multiple", msg(ru).settingsMultipleFiles],
                        ["single", msg(ru).settingsSingleFile],
                      ]}
                      change={(v) => updateProp(prop.id, { multiple: v === "multiple" })}
                    />
                  </div>
                )}
                {(prop.type === "select" || prop.type === "multi_select") && (
                  <div className="schemaOptionsRow">
                    {(prop.options ?? []).map((opt) => (
                      <span className="schemaOptionChip" key={opt.id}>
                        {opt.label}
                        <button
                          type="button"
                          aria-label={t(ru, "removeOptionLabel", { label: opt.label })}
                          onClick={() => removeOption(prop, opt.id)}
                        >
                          <X />
                        </button>
                      </span>
                    ))}
                    <input
                      className="schemaOptionInput"
                      placeholder={msg(ru).settingsOptionEnter}
                      value={newOptionByProp[prop.id] ?? ""}
                      onChange={(e) =>
                        setNewOptionByProp((prev) => ({
                          ...prev,
                          [prop.id]: e.target.value,
                        }))
                      }
                      onKeyDown={(e) => {
                        if (e.key === "Enter") {
                          e.preventDefault();
                          addOption(prop);
                        }
                      }}
                    />
                  </div>
                )}
              </div>
            ))}
          </div>
        </div>
      )}

      <div className="settingCardActions">
        <button
          type="button"
          className="primary"
          disabled={!dirty || saving || busy}
          onClick={() => void save()}
        >
          {saving
            ? msg(ru).settingsSaving
            : msg(ru).settingsSaveSchema}
        </button>
        <button type="button" disabled={saving || busy} onClick={resetPresets}>
          <RotateCcw />
          {msg(ru).settingsResetPresets}
        </button>
        {notice && (
          <small role={notice.err ? "alert" : "status"}>{notice.text}</small>
        )}
      </div>
    </div>
  );
}
