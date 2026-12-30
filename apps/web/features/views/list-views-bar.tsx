import { msg, t } from "../../locales";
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
import { ConfirmDialog } from "../../components/confirm-dialog";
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
  addOpen: controlledAddOpen,
  onAddOpenChange,
  rightActions,
  onSelect,
  onSaveViews,
}: {
  views: ListViewDefinition[];
  activeId?: string;
  schema?: LibrarySchema;
  lang: Language;
  folderOptions?: [string, string][];
  tags?: string[];
  addOpen?: boolean;
  onAddOpenChange?: (open: boolean) => void;
  rightActions?: React.ReactNode;
  onSelect: (id: string) => void;
  onSaveViews: (next: ListViewDefinition[]) => void;
}) {
  const ru = lang === "ru";
  const m = msg(ru);
  const [internalAddOpen, setInternalAddOpen] = useState(false);
  const addOpen = controlledAddOpen ?? internalAddOpen;
  const setAddOpen = (v: boolean) => {
    setInternalAddOpen(v);
    onAddOpenChange?.(v);
  };
  const [editingId, setEditingId] = useState<string | null>(null);
  const [pendingDelete, setPendingDelete] = useState<ListViewDefinition | null>(null);
  const [draggedId, setDraggedId] = useState<string | null>(null);
  const [dragOverId, setDragOverId] = useState<string | null>(null);
  const [tabMenu, setTabMenu] = useState<{
    view: ListViewDefinition;
    point: Point;
  } | null>(null);
  const [newName, setNewName] = useState("");
  const [newKind, setNewKind] = useState<ListViewKind>("list");

  const active = views.find((v) => v.id === activeId) ?? views[0];
  const editingIndex = editingId ? views.findIndex((v) => v.id === editingId) : -1;
  const editingView = editingIndex >= 0 ? views[editingIndex] : null;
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

  function moveView(id: string, dir: -1 | 1) {
    const idx = views.findIndex((v) => v.id === id);
    const target = idx + dir;
    if (idx < 0 || target < 0 || target >= views.length) return;
    const next = [...views];
    const [moved] = next.splice(idx, 1);
    next.splice(target, 0, moved);
    onSaveViews(next);
  }

  function reorderView(fromId: string, toId: string) {
    if (fromId === toId) return;
    const fromIdx = views.findIndex((v) => v.id === fromId);
    const toIdx = views.findIndex((v) => v.id === toId);
    if (fromIdx < 0 || toIdx < 0) return;
    const next = [...views];
    const [moved] = next.splice(fromIdx, 1);
    next.splice(toIdx, 0, moved);
    onSaveViews(next);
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
    const rest = views.filter((v) => v.id !== id);
    onSaveViews(rest);
    if (active?.id === id && rest[0]) onSelect(rest[0].id);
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
            draggable={views.length > 1}
            aria-selected={v.id === active?.id}
            className={
              "listViewTab" +
              (v.id === active?.id ? " active" : "") +
              (dragOverId === v.id && draggedId !== v.id
                ? " ring-1 ring-[var(--blue)]"
                : "") +
              (draggedId === v.id ? " opacity-50" : "")
            }
            onClick={() => onSelect(v.id)}
            onDragStart={(e) => {
              setDraggedId(v.id);
              e.dataTransfer.effectAllowed = "move";
              e.dataTransfer.setData("application/x-storage-list-view", v.id);
            }}
            onDragOver={(e) => {
              if (!draggedId || draggedId === v.id) return;
              e.preventDefault();
              e.dataTransfer.dropEffect = "move";
              if (dragOverId !== v.id) setDragOverId(v.id);
            }}
            onDragLeave={() => {
              if (dragOverId === v.id) setDragOverId(null);
            }}
            onDrop={(e) => {
              e.preventDefault();
              const from = draggedId || e.dataTransfer.getData("application/x-storage-list-view");
              if (from) reorderView(from, v.id);
              setDraggedId(null);
              setDragOverId(null);
            }}
            onDragEnd={() => {
              setDraggedId(null);
              setDragOverId(null);
            }}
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
            {
              icon: Trash2,
              label: m.viewsDeleteView,
              danger: true,
              run: () => {
                setPendingDelete(tabMenu.view);
                setTabMenu(null);
              },
            },
          ]}
        />
      )}

      <ListViewEditDialog
        view={editingView}
        viewIndex={editingIndex}
        totalViews={views.length}
        canDelete={true}
        schema={schema}
        lang={lang}
        folderOptions={folderOptions}
        tags={tags}
        onMove={(dir) => editingView && moveView(editingView.id, dir)}
        onUpdate={(patch) => {
          if (!editingView) return;
          const clean =
            patch.name !== undefined && !patch.name.trim()
              ? { ...patch, name: editingView.name }
              : patch;
          updateView(editingView.id, clean);
        }}
        onDelete={() => editingView && setPendingDelete(editingView)}
        onClose={() => setEditingId(null)}
      />

      {pendingDelete && (
        <ConfirmDialog
          ru={ru}
          close={() => setPendingDelete(null)}
          request={{
            title: m.confirmDeleteViewTitle,
            message: t(ru, "confirmDeleteViewBody", { name: pendingDelete.name }),
            action: m.viewsDeleteView,
            trash: true,
            accept: () => removeView(pendingDelete.id),
          }}
        />
      )}
    </div>
  );
}
