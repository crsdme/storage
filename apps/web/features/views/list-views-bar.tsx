import * as Popover from "@radix-ui/react-popover";
import {
  Columns3,
  LayoutGrid,
  List,
  Plus,
  Settings2,
  Table2,
  Trash2,
  type LucideIcon,
} from "lucide-react";
import React, { useState } from "react";
import {
  listViewKinds,
  type Language,
  type LibrarySchema,
  type ListViewDefinition,
  type ListViewKind,
} from "../../../../packages/contracts";
import { Choice } from "../../components/inputs";
import { getEntityTypes } from "../../lib/entity-types";
import { allSchemaProperties, groupableProperties } from "./view-utils";

const KIND_ICONS: Record<ListViewKind, LucideIcon> = {
  list: List,
  table: Table2,
  board: Columns3,
  gallery: LayoutGrid,
};

const KIND_LABELS: Record<ListViewKind, [string, string]> = {
  list: ["List", "Список"],
  table: ["Table", "Таблица"],
  board: ["Kanban", "Канбан"],
  gallery: ["Gallery", "Галерея"],
};

export function ListViewsBar({
  views,
  activeId,
  schema,
  lang,
  rightActions,
  onSelect,
  onSaveViews,
}: {
  views: ListViewDefinition[];
  activeId: string;
  schema?: LibrarySchema;
  lang: Language;
  rightActions?: React.ReactNode;
  onSelect: (id: string) => void;
  onSaveViews: (next: ListViewDefinition[]) => void;
}) {
  const ru = lang === "ru";
  const [addOpen, setAddOpen] = useState(false);
  const [cfgOpen, setCfgOpen] = useState(false);
  const [newName, setNewName] = useState("");
  const [newKind, setNewKind] = useState<ListViewKind>("board");

  const active = views.find((v) => v.id === activeId) ?? views[0];
  const entityTypes = getEntityTypes(schema, lang);
  const allProps = allSchemaProperties(schema, lang, active?.entityTypeId);
  const groupProps = groupableProperties(schema, lang, active?.entityTypeId);

  function addView() {
    const id = `view_${Math.random().toString(36).slice(2, 8)}`;
    const defaultLabel = ru ? KIND_LABELS[newKind][1] : KIND_LABELS[newKind][0];
    const next: ListViewDefinition = {
      id,
      name: newName.trim() || defaultLabel,
      kind: newKind,
      ...(newKind === "board" && groupProps[0] ? { groupBy: groupProps[0].id } : {}),
    };
    onSaveViews([...views, next]);
    onSelect(id);
    setNewName("");
    setAddOpen(false);
  }

  function updateActive(patch: Partial<ListViewDefinition>) {
    if (!active) return;
    onSaveViews(views.map((v) => (v.id === active.id ? { ...v, ...patch } : v)));
  }

  function removeActive() {
    if (!active || views.length <= 1) return;
    const rest = views.filter((v) => v.id !== active.id);
    onSaveViews(rest);
    onSelect(rest[0].id);
    setCfgOpen(false);
  }

  function toggleColumn(propId: string) {
    if (!active) return;
    const current =
      active.visibleProps ??
      allProps.filter((p) => p.type !== "files").slice(0, 5).map((p) => p.id);
    const next = current.includes(propId)
      ? current.filter((x) => x !== propId)
      : [...current, propId];
    updateActive({ visibleProps: next });
  }

  const visibleCols =
    active?.visibleProps ??
    allProps.filter((p) => p.type !== "files").slice(0, 5).map((p) => p.id);

  return (
    <div className="listViewsBar stickyBar">
      <div className="listViewTabs" role="tablist">
        {views.map((v) => (
          <button
            key={v.id}
            type="button"
            role="tab"
            aria-selected={v.id === active?.id}
            className={"listViewTab" + (v.id === active?.id ? " active" : "")}
            onClick={() => onSelect(v.id)}
          >
            {React.createElement(KIND_ICONS[v.kind])}
            <span>{v.name}</span>
          </button>
        ))}

        <Popover.Root open={addOpen} onOpenChange={setAddOpen}>
          <Popover.Trigger asChild>
            <button
              type="button"
              className="listViewAddBtn"
              title={ru ? "Добавить вид" : "Add view"}
            >
              <Plus />
            </button>
          </Popover.Trigger>
          <Popover.Portal>
            <Popover.Content className="folderPickerMenu viewConfigMenu" align="start" sideOffset={6} collisionPadding={12}>
              <input
                className="propInput addPropName"
                placeholder={ru ? "Название вида…" : "View name…"}
                value={newName}
                autoFocus
                onChange={(e) => setNewName(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter") {
                    e.preventDefault();
                    addView();
                  }
                }}
              />
              <div className="viewKindGrid">
                {listViewKinds.map((k) => (
                  <button
                    key={k}
                    type="button"
                    className={"viewKindBtn" + (newKind === k ? " active" : "")}
                    onClick={() => setNewKind(k)}
                  >
                    {React.createElement(KIND_ICONS[k])}
                    <span>{ru ? KIND_LABELS[k][1] : KIND_LABELS[k][0]}</span>
                  </button>
                ))}
              </div>
              <button type="button" className="primary addPropSubmit" onClick={addView}>
                {ru ? "Создать вид" : "Create view"}
              </button>
            </Popover.Content>
          </Popover.Portal>
        </Popover.Root>
      </div>

      <div className="listViewsRight">
        {active && (
          <Popover.Root open={cfgOpen} onOpenChange={setCfgOpen}>
            <Popover.Trigger asChild>
              <button
                type="button"
                className="listViewCfgBtn"
                title={ru ? "Настройки вида" : "View settings"}
              >
                <Settings2 />
              </button>
            </Popover.Trigger>
            <Popover.Portal>
              <Popover.Content className="folderPickerMenu viewConfigMenu" align="end" sideOffset={6} collisionPadding={12}>
                <label className="viewCfgField">
                  <span>{ru ? "Название" : "Name"}</span>
                  <input
                    className="propInput addPropName"
                    value={active.name}
                    onChange={(e) => updateActive({ name: e.target.value || active.name })}
                  />
                </label>

                <div className="viewCfgField">
                  <span>{ru ? "Тип сущности" : "Entity type"}</span>
                  <Choice
                    label={ru ? "Тип сущности" : "Entity type"}
                    value={active.entityTypeId ?? ""}
                    options={[
                      ["", ru ? "Все типы" : "All types"],
                      ...entityTypes.map((et): [string, string] => [et.id, et.name]),
                    ]}
                    change={(v) => updateActive({ entityTypeId: v || undefined })}
                    align="end"
                  />
                </div>

                {active.kind === "board" && groupProps.length > 0 && (
                  <div className="viewCfgField">
                    <span>{ru ? "Группировка" : "Group by"}</span>
                    <Choice
                      label={ru ? "Группировка" : "Group by"}
                      value={active.groupBy ?? groupProps[0].id}
                      options={groupProps.map((p): [string, string] => [p.id, p.name])}
                      change={(v) => updateActive({ groupBy: v })}
                      align="end"
                    />
                  </div>
                )}

                <div className="viewCfgField">
                  <span>{ru ? "Сортировка" : "Sort by"}</span>
                  <Choice
                    label={ru ? "Сортировка" : "Sort by"}
                    value={active.sortBy ?? ""}
                    options={[
                      ["", ru ? "По умолчанию" : "Default"],
                      ["title", ru ? "Название" : "Title"],
                      ["updated", ru ? "Изменено" : "Updated"],
                      ...allProps.map((p): [string, string] => [p.id, p.name]),
                    ]}
                    change={(v) => updateActive({ sortBy: v || undefined })}
                    align="end"
                  />
                </div>

                {active.kind === "table" && allProps.length > 0 && (
                  <div className="viewCfgCols">
                    <span>{ru ? "Колонки" : "Columns"}</span>
                    <div className="viewCfgColsList">
                      {allProps.map((p) => (
                        <label key={p.id} className="viewColCheck">
                          <input
                            type="checkbox"
                            className="taskCheck"
                            checked={visibleCols.includes(p.id)}
                            onChange={() => toggleColumn(p.id)}
                          />
                          <span>{p.name}</span>
                        </label>
                      ))}
                    </div>
                  </div>
                )}

                {views.length > 1 && (
                  <button type="button" className="viewDeleteBtn" onClick={removeActive}>
                    <Trash2 />
                    {ru ? "Удалить вид" : "Delete view"}
                  </button>
                )}
              </Popover.Content>
            </Popover.Portal>
          </Popover.Root>
        )}
        {rightActions}
      </div>
    </div>
  );
}
