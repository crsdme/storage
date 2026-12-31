import { Fragment, type MouseEvent, type ReactNode } from "react";
import { ChevronRight, Plus } from "lucide-react";
import type { Folder as FolderRow, Language } from "../../../packages/contracts";
import type { useLibraryDrag } from "../hooks/library-drag";
import { useLibrary } from "../contexts/library-context";
import { sortFoldersByOrder } from "../lib/order";
import { getMessages } from "../lib/data";
import { useListMetaMap } from "../lib/list-appearance";
import { ListIconGlyph } from "./list-meta-picker";

export function FolderTree({
  folders,
  collapsed,
  view,
  searching,
  writing,
  lang,
  drag,
  taskBadges,
  open,
  menu,
  create,
  toggle,
  onHeaderContextMenu,
}: {
  folders: FolderRow[];
  collapsed: string[];
  view: string;
  searching: boolean;
  writing: boolean;
  lang: Language;
  drag: ReturnType<typeof useLibraryDrag>;
  taskBadges?: Map<string, number>;
  open: (key: string) => void;
  menu: (key: string, event: MouseEvent) => void;
  create: () => void;
  toggle: (key: string) => void;
  onHeaderContextMenu?: (event: MouseEvent) => void;
}) {
  const { db } = useLibrary();
  const listMeta = useListMetaMap();
  const orderedFolders = sortFoldersByOrder(folders, db.folderOrder);
  const m = getMessages(lang);
  function branch(parent?: string, depth = 0): ReactNode {
    return orderedFolders
      .filter((row) => row[2] === parent)
      .map((row) => {
        const [key, label] = row;
        const meta = listMeta[key];
        const hasChildren = orderedFolders.some((child) => child[2] === key);
        const expanded = !collapsed.includes(key);
        const openTasks = taskBadges?.get(key) ?? 0;
        return (
          <Fragment key={key}>
            <div
              {...drag.source({ kind: "folder", row })}
              {...drag.target(key)}
              data-folder-id={key}
              className={
                "folder " + (!searching && view === key ? "active" : "")
              }
              onContextMenu={(e) => !writing && menu(key, e)}
              style={{ paddingLeft: Math.min(depth, 5) * 12 }}
            >
              <button onClick={() => open(key)}>
                <ListIconGlyph icon={meta?.icon} color={meta?.color} />
                <span>{label}</span>
                {openTasks > 0 && (
                  <span className="ml-auto flex-none min-w-[18px] h-[18px] px-[5px] rounded-full bg-accent-soft text-accent text-[11px] font-semibold leading-[18px] text-center" data-testid="folder-task-badge">
                    {openTasks}
                  </span>
                )}
              </button>
              {hasChildren && (
                <button aria-label={label} onClick={() => toggle(key)}>
                  <ChevronRight className={expanded ? "down" : ""} />
                </button>
              )}
            </div>
            {expanded && branch(key, depth + 1)}
          </Fragment>
        );
      });
  }
  return (
    <>
      <h4 {...drag.target(null)} onContextMenu={onHeaderContextMenu}>
        {m.folders}
        <button disabled={writing} title={m.newFolder} onClick={create}>
          <Plus />
        </button>
      </h4>
      {branch()}
    </>
  );
}
