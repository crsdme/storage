import React, { useMemo } from "react";
import {
  Layers,
  PanelLeft,
  Search,
  Settings,
  SquarePen,
  Star,
  Trash2,
  X,
} from "lucide-react";
import type {
  Card,
  Language,
  Preferences,
  Search as SavedSearch,
  Snapshot,
} from "../../../packages/contracts";
import type { Shortcuts } from "../../../packages/contracts/shortcuts";
import { Grip, type useDesktop } from "./desktop";
import { FolderTree } from "./folder-tree";
import type { useLibraryDrag } from "../hooks/library-drag";
import { shortcutLabel } from "./shortcuts";

type Props = {
  hidden: boolean;
  desktop: ReturnType<typeof useDesktop>;
  ru: boolean;
  lang: Language;
  t: readonly string[];
  q: string;
  inputRef: React.RefObject<HTMLInputElement | null>;
  shortcuts: Shortcuts;
  writing: boolean;
  busy: boolean;
  views: readonly string[];
  icons: readonly React.ComponentType[];
  labels: readonly string[];
  prefs: Preferences;
  view: string;
  searching: boolean;
  items: Card[];
  pendingProposals?: number;
  matches: (card: Card, view: string) => boolean;
  searches: SavedSearch[];
  savedLabel: string;
  savedIndex: number;
  unpinLabel: string;
  favorites: string[];
  folders: Snapshot["folders"];
  collapsed: string[];
  drag: ReturnType<typeof useLibraryDrag>;
  searchLabel: (search: SavedSearch) => string;
  pathLabel: (key: string) => string;
  onCloseSidebar: () => void;
  onSearchChange: (value: string) => void;
  onClearSearch: () => void;
  onNewCard: () => void;
  onGo: (key: string) => void;
  onOpenSavedSearch: (search: SavedSearch) => void;
  onRemoveSavedSearch: (index: number) => void;
  onOpenFavorite: (key: string) => void;
  onOpenFolderMenu: (key: string, e: React.MouseEvent) => void;
  onCreateFolder: () => void;
  onToggleFolder: (key: string) => void;
  onOpenSettings: () => void;
};

export function SidebarNav(p: Props) {
  const { ru, t, prefs } = p;
  const openTasksByFolder = useMemo(() => {
    if (!prefs.folderTaskBadges) return undefined;
    const map = new Map<string, number>();
    for (const item of p.items) {
      if (item.type === 31 && !item.done)
        map.set(item.folder, (map.get(item.folder) ?? 0) + 1);
    }
    return map;
  }, [p.items, prefs.folderTaskBadges]);
  return (
    <aside hidden={p.hidden}>
      {window.storageDesktop && (
        <Grip
          side="left"
          resize={p.desktop.resize}
          label={ru ? "Ширина меню" : "Sidebar width"}
        />
      )}
      <header className="brandBar">
        <span className="brandMark">
          <Layers />
        </span>
        <b>Storage</b>
        <button title={t[61]} onClick={p.onCloseSidebar}>
          <PanelLeft />
        </button>
      </header>
      <div className="searchLine">
        <label className="search">
          <Search />
          <input
            ref={p.inputRef}
            maxLength={250}
            value={p.q}
            onChange={(e) => p.onSearchChange(e.target.value)}
            placeholder={t[8]}
          />
          {p.q ? (
            <button onClick={p.onClearSearch}>
              <X />
            </button>
          ) : (
            <kbd>{shortcutLabel(p.shortcuts.search)}</kbd>
          )}
        </label>
        <button disabled={p.writing} title={t[35]} onClick={p.onNewCard}>
          <SquarePen />
        </button>
      </div>
      <nav>
        {p.views.map((k, i) => {
          if (prefs[`hide:${k}` as keyof Preferences]) return null;
          const Icon = p.icons[i];
          return (
            <button
              key={k}
              {...(k === "inbox" ? p.drag.target(k) : {})}
              className={p.view === k && !p.searching ? "active" : ""}
              onClick={() => p.onGo(k)}
            >
              <Icon />
              {p.labels[i]}
              <small className={k === "activity" && (p.pendingProposals ?? 0) > 0 ? "proposalBadge" : undefined}>
                {k === "activity" && (p.pendingProposals ?? 0) > 0
                  ? p.pendingProposals
                  : (prefs.counts &&
                      !["activity", "calendar"].includes(k) &&
                      p.items.filter((y) => p.matches(y, k)).length) ||
                    ""}
              </small>
            </button>
          );
        })}
        {!prefs["hide:trash"] && (
          <button
            className={p.view === "trash" && !p.searching ? "active" : ""}
            disabled={p.writing || p.busy}
            onClick={() => p.onGo("trash")}
          >
            <Trash2 />
            {ru ? "Корзина" : "Trash"}
          </button>
        )}
        {p.searches.length > 0 && (
          <>
            <h4>{p.savedLabel}</h4>
            {p.searches.map((s, i) => (
              <div
                className={"folder " + (p.savedIndex === i ? "active" : "")}
                key={i}
              >
                <button
                  title={p.searchLabel(s)}
                  onClick={() => p.onOpenSavedSearch(s)}
                >
                  <Search />
                  <span>{p.searchLabel(s)}</span>
                  {s.filter !== 9 && <small>{t[s.filter]}</small>}
                </button>
                <button
                  title={p.unpinLabel}
                  onClick={() => p.onRemoveSavedSearch(i)}
                >
                  <X />
                </button>
              </div>
            ))}
          </>
        )}
        {!!p.favorites.length && (
          <>
            <h4>{ru ? "Избранные папки" : "Favorite folders"}</h4>
            {p.favorites.map((key) => (
              <button
                key={key}
                className={
                  "favoriteFolder" +
                  (!p.searching && p.view === key ? " active" : "")
                }
                title={p.pathLabel(key)}
                onClick={() => p.onOpenFavorite(key)}
                onContextMenu={(event) =>
                  !p.writing && !p.busy && p.onOpenFolderMenu(key, event)
                }
                {...p.drag.target(key)}
              >
                <Star />
                <span>{p.pathLabel(key)}</span>
                {(openTasksByFolder?.get(key) ?? 0) > 0 && (
                  <span className="folderBadge">
                    {openTasksByFolder!.get(key)}
                  </span>
                )}
              </button>
            ))}
          </>
        )}
        <FolderTree
          folders={p.folders}
          collapsed={p.collapsed}
          view={p.view}
          searching={p.searching}
          writing={p.writing}
          lang={p.lang}
          drag={p.drag}
          taskBadges={openTasksByFolder}
          open={p.onGo}
          menu={p.onOpenFolderMenu}
          create={p.onCreateFolder}
          toggle={p.onToggleFolder}
        />
      </nav>
      <footer>
        <button disabled={p.writing} onClick={p.onOpenSettings}>
          <Settings />
          {t[7]}
          {p.desktop.release?.available && (
            <span className="blue" title={p.desktop.release.available}>
              ↑ {ru ? "Обновить" : "Update"}
            </span>
          )}
        </button>
        <small>
          <i />
          {t[64]}
        </small>
      </footer>
    </aside>
  );
}
