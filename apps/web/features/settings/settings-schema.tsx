import { msg, t, type MessageKey } from "../../locales";
import { Plus, RotateCcw, Trash2 } from "lucide-react";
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
import { ListMetaPicker } from "../../components/list-meta-picker";
import {
  Button,
  Dialog,
  DialogBody,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "../../components/ui";
import { resolveListIcon } from "../../lib/list-appearance";
import {
  SETTING_LABEL_CLS,
  SettingActions,
  SettingCard,
  SettingStack,
} from "./settings-ui";
import { SettingsSchemaPropRow } from "./settings-schema-prop";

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
  const m = msg(ru);
  const { db, change, save: saveDemo } = useLibrary();
  const baseSchema = db.schema ?? defaultLibrarySchema(lang);

  const [draft, setDraft] = useState<LibrarySchema>(baseSchema);
  const [selectedId, setSelectedId] = useState<string>(
    baseSchema.entityTypes[0]?.id ?? "task",
  );
  const [saving, setSaving] = useState(false);
  const [pendingProp, setPendingProp] = useState<PropertyDefinition | null>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [notice, setNotice] = useState<{ text: string; err?: boolean } | null>(null);
  const [newOptionByProp, setNewOptionByProp] = useState<Record<string, string>>({});

  useEffect(() => {
    if (db.schema) setDraft(db.schema);
  }, [db.schema]);

  const dirty = JSON.stringify(draft) !== JSON.stringify(baseSchema);
  const active =
    draft.entityTypes.find((et) => et.id === selectedId) ?? draft.entityTypes[0];

  const typeOptions: [string, string][] = propertyTypes.map((pt) => [
    pt,
    m[TYPE_LABELS[pt]],
  ]);

  function updateActive(patch: Partial<EntityTypeDefinition>) {
    if (!active) return;
    setDraft((prev) => ({
      ...prev,
      entityTypes: prev.entityTypes.map((et) =>
        et.id === active.id ? { ...et, ...patch } : et,
      ),
    }));
  }

  function addEntityType() {
    const id = makeId("type");
    const next: EntityTypeDefinition = {
      id,
      name: m.settingsNewType,
      icon: "sparkles",
      properties: [
        { id: "tags", name: m.cardsTags, type: "multi_select", options: [] },
      ],
    };
    setDraft((prev) => ({ ...prev, entityTypes: [...prev.entityTypes, next] }));
    setSelectedId(id);
  }

  function removeActiveType() {
    if (!active || draft.entityTypes.length <= 1) return;
    const remaining = draft.entityTypes.filter((et) => et.id !== active.id);
    setDraft((prev) => ({ ...prev, entityTypes: remaining }));
    setSelectedId(remaining[0].id);
    setConfirmDelete(false);
  }

  function addProperty() {
    if (!active) return;
    const nextProp: PropertyDefinition = {
      id: makeId("prop"),
      name: m.settingsNewProperty,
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
      setNotice({ text: m.settingsEntitySchemaSaved });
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
    <SettingStack>
      <small>{m.settingsThereAreNoHardcoded}</small>

      <div className="flex flex-wrap gap-1.5">
        {draft.entityTypes.map((et) => {
          const Icon = resolveListIcon(et.icon);
          return (
            <button
              key={et.id}
              type="button"
              className={
                "inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border text-[13px] hover:bg-hover hover:text-fg " +
                (active?.id === et.id
                  ? "bg-active border-edge-strong text-fg"
                  : "bg-subtle border-edge text-fg-soft")
              }
              onClick={() => setSelectedId(et.id)}
            >
              <Icon style={et.color ? { color: et.color } : undefined} />
              <span>{et.name}</span>
            </button>
          );
        })}
        <button
          type="button"
          className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-dashed border-edge bg-subtle text-[13px] text-muted hover:bg-hover hover:text-fg"
          onClick={addEntityType}
        >
          <Plus />
          {m.settingsNewType}
        </button>
      </div>

      {active && (
        <SettingCard className="my-0">
          <div className="flex items-center gap-2">
            <input
              className="flex-1 text-[14px] font-semibold"
              aria-label={m.settingsTypeName}
              value={active.name}
              maxLength={80}
              onChange={(e) => updateActive({ name: e.target.value })}
            />
            {draft.entityTypes.length > 1 && (
              <button
                type="button"
                className="w-[30px] h-[30px] min-w-[30px] min-h-[30px] p-0 justify-center rounded-[7px] text-muted hover:not-disabled:bg-danger-soft hover:not-disabled:text-danger"
                title={m.settingsDeleteType}
                onClick={() => setConfirmDelete(true)}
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
            <span className={SETTING_LABEL_CLS}>{m.settingsShowCheckboxInList}</span>
            <input
              type="checkbox"
              role="switch"
              checked={Boolean(active.showCheckbox)}
              onChange={(e) => updateActive({ showCheckbox: e.target.checked })}
            />
          </label>

          <label className="settingToggle">
            <span className={SETTING_LABEL_CLS}>{m.settingsShowStepsChecklist}</span>
            <input
              type="checkbox"
              role="switch"
              checked={active.showSteps ?? active.id === "task"}
              onChange={(e) => updateActive({ showSteps: e.target.checked })}
            />
          </label>

          <div className="flex items-center justify-between mt-1.5 pt-2.5 border-t border-edge">
            <h4>{m.settingsProperties}</h4>
            <button
              type="button"
              className="gap-[5px] px-2.5 py-[5px] border border-edge rounded-[7px] bg-subtle text-fg text-[12.5px] hover:bg-hover"
              onClick={addProperty}
            >
              <Plus />
              {m.settingsAddProperty}
            </button>
          </div>

          <div className="flex flex-col gap-2">
            {active.properties.map((prop, idx) => (
              <SettingsSchemaPropRow
                key={prop.id}
                prop={prop}
                idx={idx}
                total={active.properties.length}
                ru={ru}
                typeOptions={typeOptions}
                newOption={newOptionByProp[prop.id] ?? ""}
                onNewOptionChange={(val) =>
                  setNewOptionByProp((prev) => ({ ...prev, [prop.id]: val }))
                }
                onUpdate={(patch) => updateProp(prop.id, patch)}
                onMove={(delta) => moveProp(idx, delta)}
                onRemove={() => setPendingProp(prop)}
                onAddOption={() => addOption(prop)}
                onRemoveOption={(optId) => removeOption(prop, optId)}
              />
            ))}
          </div>
        </SettingCard>
      )}

      <SettingActions>
        <button
          type="button"
          className="primary"
          disabled={!dirty || saving || busy}
          onClick={() => void save()}
        >
          {saving ? m.settingsSaving : m.settingsSaveSchema}
        </button>
        <button type="button" disabled={saving || busy} onClick={resetPresets}>
          <RotateCcw />
          {m.settingsResetPresets}
        </button>
        {notice && (
          <small role={notice.err ? "alert" : "status"}>{notice.text}</small>
        )}
      </SettingActions>

      {active && (
        <Dialog open={confirmDelete} onOpenChange={setConfirmDelete}>
          <DialogContent closeLabel={m.close}>
            <DialogHeader><DialogTitle>{t(ru, "settingsDeleteTypeConfirm", { name: active.name })}</DialogTitle></DialogHeader>
            <DialogBody><DialogDescription>{m.settingsDeleteTypeDesc}</DialogDescription></DialogBody>
            <DialogFooter>
              <Button variant="ghost" onClick={() => setConfirmDelete(false)}>{m.cancel}</Button>
              <Button variant="danger" onClick={removeActiveType}>{m.delete}</Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      )}
      {pendingProp && (
        <Dialog open onOpenChange={(open) => !open && setPendingProp(null)}>
          <DialogContent closeLabel={m.close}>
            <DialogHeader><DialogTitle>{m.confirmDeletePropTitle}</DialogTitle></DialogHeader>
            <DialogBody><DialogDescription>{t(ru, "confirmDeletePropBody", { name: pendingProp.name })}</DialogDescription></DialogBody>
            <DialogFooter>
              <Button variant="ghost" onClick={() => setPendingProp(null)}>{m.cancel}</Button>
              <Button variant="danger" onClick={() => { removeProp(pendingProp.id); setPendingProp(null); }}>{m.delete}</Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      )}
    </SettingStack>
  );
}
