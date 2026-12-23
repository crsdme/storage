import { Fragment, type MouseEvent, type ReactNode } from "react";
import { ChevronRight, Ellipsis, Folder, FolderOpen, Plus } from "lucide-react";
import type { Folder as FolderRow, Language } from "../../../packages/contracts";
import type { useLibraryDrag } from "../hooks/library-drag";
import { words } from "../lib/data";

export function FolderTree({
  folders,
  collapsed,
  view,
  searching,
  writing,
  lang,
  moreLabel,
  drag,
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
  moreLabel: string;
  drag: ReturnType<typeof useLibraryDrag>;
  open: (key: string) => void;
  menu: (key: string, event: MouseEvent) => void;
  create: () => void;
  toggle: (key: string) => void;
}) {
  const t = words[lang];
  function branch(parent?: string, depth = 0): ReactNode {
    return folders
      .filter((row) => row[2] === parent)
      .map((row) => {
        const [key, label] = row;
        const hasChildren = folders.some((child) => child[2] === key);
        const expanded = !collapsed.includes(key);
        return (
          <Fragment key={key}>
            <div
              {...drag.source({ kind: "folder", row })}
              {...drag.target(key)}
              className={
                "folder " + (!searching && view === key ? "active" : "")
              }
              onContextMenu={(e) => !writing && menu(key, e)}
              style={{ paddingLeft: Math.min(depth, 5) * 12 }}
            >
              <button onClick={() => open(key)}>
                {view === key ? <FolderOpen /> : <Folder />}
                <span>{label}</span>
              </button>
              <button
                className="more"
                aria-label={moreLabel + " · " + label}
                onClick={(e) => !writing && menu(key, e)}
              >
                <Ellipsis />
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
