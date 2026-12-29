import { Fragment, type MouseEvent, type ReactNode } from "react";
import { ChevronRight, Plus } from "lucide-react";
import type { Folder as FolderRow, Language } from "../../../packages/contracts";
import type { useLibraryDrag } from "../hooks/library-drag";
import { useLibrary } from "../contexts/library-context";
import { sortFoldersByOrder } from "../lib/order";
import { words } from "../lib/data";
import { resolveListIcon, useListMetaMap } from "../lib/list-appearance";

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
}) {
  const { db } = useLibrary();
  const listMeta = useListMetaMap();
  const orderedFolders = sortFoldersByOrder(folders, db.folderOrder);
  const t = words[lang];
  function branch(parent?: string, depth = 0): ReactNode {
    return orderedFolders
      .filter((row) => row[2] === parent)
      .map((row) => {
        const [key, label] = row;
        const meta = listMeta[key];
        const Icon = resolveListIcon(meta?.icon);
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
                <Icon style={meta?.color ? { color: meta.color } : undefined} />
                <span>{label}</span>
                {openTasks > 0 && (
                  <span className="folderBadge" data-testid="folder-task-badge">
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
      <h4 {...drag.target(null)}>
        {t[6]}
        <button disabled={writing} title={t[14]} onClick={create}>
          <Plus />
        </button>
      </h4>
      {branch()}
    </>
  );
}
