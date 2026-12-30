import { msg } from "../../locales";
import { Popover, PopoverContent, PopoverTrigger } from "../../components/ui";
import { Copy, Pencil, Plus, Settings2, Trash2 } from "lucide-react";
import React, { useState } from "react";
import {
  listViewKinds,
  type Language,
  type LibrarySchema,
  type ListViewDefinition,
  type ListViewKind,
} from "../../../../packages/contracts";
import { Actions, type Point } from "../../components/commands";
import { groupableProperties } from "./view-utils";
import {
  ListViewEditDialog,
  VIEW_KIND_ICONS,
  VIEW_KIND_LABELS,
} from "./list-view-edit-dialog";

export function ListViewsBar({
  views,
  activeId,
  schema,
  lang,
  folderOptions,
  tags,
  rightActions,
  onSelect,
  onSaveViews,
}: {
  views: ListViewDefinition[];
  activeId: string;
  schema?: LibrarySchema;
  lang: Language;
  folderOptions?: [string, string][];
  tags?: string[];
  rightActions?: React.ReactNode;
  onSelect: (id: string) => void;
  onSaveViews: (next: ListViewDefinition[]) => void;
}) {
  const ru = lang === "ru";
  const m = msg(ru);
  const [addOpen, setAddOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [tabMenu, setTabMenu] = useState<{
    view: ListViewDefinition;
    point: Point;
  } | null>(null);
  const [newName, setNewName] = useState("");
  const [newKind, setNewKind] = useState<ListViewKind>("board");

  const active = views.find((v) => v.id === activeId) ?? views[0];
  const editingView = editingId
    ? (views.find((v) => v.id === editingId) ?? null)
    : null;
  const groupProps = groupableProperties(schema, lang, active?.entityTypeId);

  function addView() {
    const id = `view_${Math.random().toString(36).slice(2, 8)}`;
    const defaultLabel = m[VIEW_KIND_LABELS[newKind]];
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

  function updateView(id: string, patch: Partial<ListViewDefinition>) {
    onSaveViews(views.map((v) => (v.id === id ? { ...v, ...patch } : v)));
  }

  function duplicateView(src: ListViewDefinition) {
    const id = `view_${Math.random().toString(36).slice(2, 8)}`;
    const copy: ListViewDefinition = {
      ...src,
      id,
      name: src.name + m.viewsCopySuffix,
      ...(src.visibleProps ? { visibleProps: [...src.visibleProps] } : {}),
    };
    const idx = views.findIndex((v) => v.id === src.id);
    const next = [...views];
    next.splice(idx < 0 ? next.length : idx + 1, 0, copy);
    onSaveViews(next);
    onSelect(id);
  }

  function removeView(id: string) {
    if (views.length <= 1) return;
    const rest = views.filter((v) => v.id !== id);
    onSaveViews(rest);
    if (active?.id === id) onSelect(rest[0].id);
    if (editingId === id) setEditingId(null);
  }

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
            onContextMenu={(e) => {
              e.preventDefault();
              setTabMenu({
                view: v,
                point: { left: e.clientX, top: e.clientY },
              });
            }}
          >
            {React.createElement(VIEW_KIND_ICONS[v.kind])}
            <span>{v.name}</span>
          </button>
        ))}

        <Popover open={addOpen} onOpenChange={setAddOpen}>
          <PopoverTrigger asChild>
            <button
              type="button"
              className="listViewAddBtn"
              title={m.viewsAddView}
            >
              <Plus />
            </button>
          </PopoverTrigger>
          <PopoverContent
            className="folderPickerMenu viewConfigMenu"
            align="start"
            sideOffset={6}
            collisionPadding={12}
          >
            <input
              className="propInput addPropName"
              placeholder={m.viewsViewName}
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
                  {React.createElement(VIEW_KIND_ICONS[k])}
                  <span>{m[VIEW_KIND_LABELS[k]]}</span>
                </button>
              ))}
            </div>
            <button type="button" className="primary addPropSubmit" onClick={addView}>
              {m.viewsCreateView}
            </button>
          </PopoverContent>
        </Popover>
      </div>

      <div className="listViewsRight">
        {active && (
          <button
            type="button"
            className="listViewCfgBtn"
            title={m.viewsViewSettings}
            onClick={() => setEditingId(active.id)}
          >
            <Settings2 />
          </button>
        )}
        {rightActions}
      </div>

      {tabMenu && (
        <Actions
          ru={ru}
          title={tabMenu.view.name}
          point={tabMenu.point}
          close={() => setTabMenu(null)}
          actions={[
            {
              icon: Pencil,
              label: m.viewsEditView,
              run: () => {
                setEditingId(tabMenu.view.id);
                setTabMenu(null);
              },
            },
            {
              icon: Copy,
              label: m.viewsDuplicateView,
              run: () => {
                duplicateView(tabMenu.view);
                setTabMenu(null);
              },
            },
            ...(views.length > 1
              ? [
                  {
                    icon: Trash2,
                    label: m.viewsDeleteView,
                    danger: true,
                    run: () => {
                      removeView(tabMenu.view.id);
                      setTabMenu(null);
                    },
                  },
                ]
              : []),
          ]}
        />
      )}

      <ListViewEditDialog
        view={editingView}
        canDelete={views.length > 1}
        schema={schema}
        lang={lang}
        folderOptions={folderOptions}
        tags={tags}
        onUpdate={(patch) => {
          if (!editingView) return;
          const clean =
            patch.name !== undefined && !patch.name.trim()
              ? { ...patch, name: editingView.name }
              : patch;
          updateView(editingView.id, clean);
        }}
        onDelete={() => editingView && removeView(editingView.id)}
        onClose={() => setEditingId(null)}
      />
    </div>
  );
}
