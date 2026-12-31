import { msg, type MessageKey } from "../locales";
import {
  MODAL_BACKDROP_CLS,
  MODAL_DIALOG_CLS,
  PICKER_ITEM_CLS,
  PICKER_LIST_CLS,
  PICKER_MENU_CLS,
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "./ui";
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
import type { Messages } from "../locales";
import { ListIconGlyph, ListMetaPicker } from "./list-meta-picker";

type Preset = {
  labelKey: MessageKey;
  search: SavedSearch;
};

const SMART_PRESETS: Preset[] = [
  {
    labelKey: "smartPresetUnsorted",
    search: { query: "", filter: 9, grid: false, filters: { folder: "inbox" } },
  },
  {
    labelKey: "smartPresetAllTasks",
    search: { query: "", filter: 31, grid: false },
  },
  {
    labelKey: "smartPresetAllNotes",
    search: { query: "", filter: 32, grid: false },
  },
  {
    labelKey: "smartPresetImages",
    search: { query: "", filter: 9, grid: false, filters: { fileType: "image" } },
  },
  {
    labelKey: "smartPresetPdfs",
    search: { query: "", filter: 9, grid: false, filters: { fileType: "pdf" } },
  },
];

function smartKey(s: SavedSearch) {
  return JSON.stringify([s.query, s.filter, s.grid, s.filters ?? null]);
}

export function SmartListsNav({
  ru,
  m,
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
  m: Messages;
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
        {msg(ru).sidebarSmartLists}
        {onAddPreset && (
          <Popover open={open} onOpenChange={setOpen}>
            <PopoverTrigger asChild>
              <button
                type="button"
                title={msg(ru).sidebarAddSmartList}
              >
                <Plus />
              </button>
            </PopoverTrigger>
            <PopoverContent
                className={PICKER_MENU_CLS}
                side="right"
                align="start"
                sideOffset={6}
              >
                <div className={PICKER_LIST_CLS}>
                  {SMART_PRESETS.map((preset) => (
                    <button
                      key={preset.labelKey}
                      type="button"
                      className={PICKER_ITEM_CLS}
                      onClick={() => {
                        onAddPreset(preset.search);
                        setOpen(false);
                      }}
                    >
                      <Bookmark />
                      <span>{m[preset.labelKey]}</span>
                    </button>
                  ))}
                </div>
            </PopoverContent>
          </Popover>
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
              {s.filter !== 9 && !meta.name && (
                <small>
                  {s.filter === 31 ? m.task : s.filter === 32 ? m.note : s.filter === 33 ? m.file : m.all}
                </small>
              )}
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
              label: msg(ru).sidebarEditList,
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
            className={MODAL_BACKDROP_CLS + (closing ? " closing" : "")}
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
              className={MODAL_DIALOG_CLS}
              role="dialog"
              aria-modal
              aria-label={msg(ru).sidebarEditSmartList}
            >
              <header>
                <b>{msg(ru).sidebarEditSmartList}</b>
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
                    {msg(ru).cancel}
                  </button>
                  <button type="submit" className="primary">
                    {msg(ru).save}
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
