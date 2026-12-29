import * as Popover from "@radix-ui/react-popover";
import { Bookmark, Pencil, Plus, Search, Trash2, X } from "lucide-react";
import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import type { Search as SavedSearch } from "../../../packages/contracts";
import {
  getHideSmartLists,
  getSmartListMetaMap,
  setSmartListMeta,
  type SmartListMeta,
} from "../lib/ui-state";
import { Actions, type Point } from "./commands";
import { ListIconGlyph, ListMetaPicker } from "./list-meta-picker";

type Preset = {
  labelRu: string;
  labelEn: string;
  search: SavedSearch;
};

const SMART_PRESETS: Preset[] = [
  {
    labelRu: "Неразобранные (Входящие)",
    labelEn: "Unsorted (Inbox)",
    search: { query: "", filter: 9, grid: false, filters: { folder: "inbox" } },
  },
  {
    labelRu: "Все задачи",
    labelEn: "All tasks",
    search: { query: "", filter: 31, grid: false },
  },
  {
    labelRu: "Все заметки",
    labelEn: "All notes",
    search: { query: "", filter: 32, grid: false },
  },
  {
    labelRu: "С изображениями",
    labelEn: "With images",
    search: { query: "", filter: 9, grid: false, filters: { fileType: "image" } },
  },
  {
    labelRu: "С PDF документами",
    labelEn: "With PDFs",
    search: { query: "", filter: 9, grid: false, filters: { fileType: "pdf" } },
  },
];

function smartKey(s: SavedSearch) {
  return JSON.stringify([s.query, s.filter, s.grid, s.filters ?? null]);
}

export function SmartListsNav({
  ru,
  t,
  searches,
  savedIndex,
  unpinLabel,
  searchLabel,
  onOpen,
  onRemove,
  onAddPreset,
  onHeaderContextMenu,
}: {
  ru: boolean;
  t: readonly string[];
  searches: SavedSearch[];
  savedIndex: number;
  unpinLabel: string;
  searchLabel: (search: SavedSearch) => string;
  onOpen: (search: SavedSearch) => void;
  onRemove: (index: number) => void;
  onAddPreset?: (search: SavedSearch) => void;
  onHeaderContextMenu?: (e: React.MouseEvent) => void;
}) {
  const [open, setOpen] = useState(false);
  const [menu, setMenu] = useState<{
    index: number;
    key: string;
    fallback: string;
    label: string;
    point: Point;
  } | null>(null);
  const [editing, setEditing] = useState<{
    key: string;
    fallback: string;
    name: string;
    icon: string;
    color: string;
  } | null>(null);
  const [closing, setClosing] = useState(false);
  const [hidden, setHidden] = useState(getHideSmartLists);
  const [metaMap, setMetaMap] =
    useState<Record<string, SmartListMeta>>(getSmartListMetaMap);

  useEffect(() => {
    const sync = () => {
      setHidden(getHideSmartLists());
      setMetaMap(getSmartListMetaMap());
    };
    window.addEventListener("storage:list-meta", sync);
    window.addEventListener("storage", sync);
    return () => {
      window.removeEventListener("storage:list-meta", sync);
      window.removeEventListener("storage", sync);
    };
  }, []);

  function closeEditor() {
    if (!editing || closing) return;
    if (document.querySelector("main.motionless")) {
      setEditing(null);
      return;
    }
    setClosing(true);
    window.setTimeout(() => {
      setEditing(null);
      setClosing(false);
    }, 130);
  }

  if (hidden) return null;

  return (
    <>
      <h4 onContextMenu={onHeaderContextMenu}>
        {ru ? "Умные списки" : "Smart lists"}
        {onAddPreset && (
          <Popover.Root open={open} onOpenChange={setOpen}>
            <Popover.Trigger asChild>
              <button
                type="button"
                title={ru ? "Добавить умный список" : "Add smart list"}
              >
                <Plus />
              </button>
            </Popover.Trigger>
            <Popover.Portal>
              <Popover.Content
                className="folderPickerMenu"
                side="right"
                align="start"
                sideOffset={6}
              >
                <div className="folderPickerList">
                  {SMART_PRESETS.map((preset) => (
                    <button
                      key={preset.labelEn}
                      type="button"
                      className="folderPickerItem"
                      onClick={() => {
                        onAddPreset(preset.search);
                        setOpen(false);
                      }}
                    >
                      <Bookmark />
                      <span>{ru ? preset.labelRu : preset.labelEn}</span>
                    </button>
                  ))}
                </div>
              </Popover.Content>
            </Popover.Portal>
          </Popover.Root>
        )}
      </h4>
      {searches.map((s, i) => {
        const key = smartKey(s);
        const meta = metaMap[key] ?? {};
        const fallback = searchLabel(s);
        const label = meta.name || fallback;
        return (
          <div
            key={i}
            draggable
            onDragStart={(e) => {
              e.dataTransfer.effectAllowed = "copyMove";
              e.dataTransfer.setData(
                "application/x-storage-sidebar-item",
                JSON.stringify({ kind: "smart", id: key }),
              );
            }}
            className={"folder " + (savedIndex === i ? "active" : "")}
            onContextMenu={(e) => {
              e.preventDefault();
              setMenu({
                index: i,
                key,
                fallback,
                label,
                point: { left: e.clientX, top: e.clientY },
              });
            }}
          >
            <button title={label} onClick={() => onOpen(s)}>
              <ListIconGlyph
                icon={meta.icon}
                color={meta.color}
                fallback={Search}
              />
              <span>{label}</span>
              {s.filter !== 9 && !meta.name && <small>{t[s.filter]}</small>}
            </button>
          </div>
        );
      })}
      {menu && (
        <Actions
          ru={ru}
          title={menu.label}
          point={menu.point}
          close={() => setMenu(null)}
          actions={[
            {
              icon: Pencil,
              label: ru ? "Редактировать список" : "Edit list",
              run: () => {
                const current = metaMap[menu.key] ?? {};
                setClosing(false);
                setEditing({
                  key: menu.key,
                  fallback: menu.fallback,
                  name: current.name ?? "",
                  icon: current.icon ?? "list",
                  color: current.color ?? "",
                });
                setMenu(null);
              },
            },
            {
              icon: Trash2,
              danger: true,
              label: unpinLabel,
              run: () => {
                onRemove(menu.index);
                setMenu(null);
              },
            },
          ]}
        />
      )}
      {editing &&
        createPortal(
          <div
            className={"folderModalBackdrop" + (closing ? " closing" : "")}
            onClick={(e) => {
              if (e.target === e.currentTarget) closeEditor();
            }}
            onKeyDown={(e) => {
              if (e.key === "Escape") {
                e.preventDefault();
                closeEditor();
              }
            }}
          >
            <div
              className="folderModalDialog"
              role="dialog"
              aria-modal
              aria-label={ru ? "Редактировать умный список" : "Edit smart list"}
            >
              <header>
                <b>{ru ? "Редактировать умный список" : "Edit smart list"}</b>
                <button type="button" onClick={closeEditor}>
                  <X />
                </button>
              </header>
              <form
                className="form"
                onSubmit={(e) => {
                  e.preventDefault();
                  setSmartListMeta(editing.key, {
                    name: editing.name,
                    icon: editing.icon,
                    color: editing.color,
                  });
                  closeEditor();
                }}
              >
                <input
                  className="smartListNameInput"
                  placeholder={editing.fallback}
                  value={editing.name}
                  autoFocus
                  onChange={(e) =>
                    setEditing({ ...editing, name: e.target.value })
                  }
                />
                <ListMetaPicker
                  ru={ru}
                  icon={editing.icon}
                  color={editing.color}
                  onIcon={(icon) => setEditing({ ...editing, icon })}
                  onColor={(color) => setEditing({ ...editing, color })}
                />
                <div className="actions">
                  <button type="button" onClick={closeEditor}>
                    {ru ? "Отмена" : "Cancel"}
                  </button>
                  <button type="submit" className="primary">
                    {ru ? "Сохранить" : "Save"}
                  </button>
                </div>
              </form>
            </div>
          </div>,
          document.body,
        )}
    </>
  );
}
