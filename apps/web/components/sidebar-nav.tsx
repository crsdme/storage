import React, { useMemo, useState } from "react";
import {
  Bell,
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
import { SmartListsNav } from "./smart-lists-nav";
import { resolveListIcon, useListMetaMap } from "../lib/list-appearance";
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
  viewOrder?: readonly string[];
  onReorderViews?: (order: string[]) => void;
  icons: readonly React.ComponentType[];
  labels: readonly string[];
  prefs: Preferences;
  view: string;
  searching: boolean;
  items: Card[];
  pendingProposals?: number;
  focusBadge?: string | null;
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
  onAddSavedSearch?: (search: SavedSearch) => void;
  onOpenFavorite: (key: string) => void;
  onOpenFolderMenu: (key: string, e: React.MouseEvent) => void;
  onCreateFolder: () => void;
  onToggleFolder: (key: string) => void;
  onOpenSettings: () => void;
  reminderLabel: string;
  pastCount: number;
  onOpenAlarms: () => void;
};

export function SidebarNav(p: Props) {
  const { ru, t, prefs } = p;
  const listMeta = useListMetaMap();
  const [dragView, setDragView] = useState<string | null>(null);
  const [dropHint, setDropHint] = useState<{ key: string; pos: "before" | "after" } | null>(null);
  const orderedKeys = useMemo(() => {
    const valid = new Set(p.views);
    const saved = (p.viewOrder ?? []).filter((k) => valid.has(k));
    const rest = p.views.filter((k) => !saved.includes(k));
    return [...saved, ...rest];
  }, [p.views, p.viewOrder]);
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
        {orderedKeys.map((k) => {
          if (prefs[`hide:${k}` as keyof Preferences]) return null;
          const i = p.views.indexOf(k);
          const Icon = p.icons[i];
          const inboxDrop =
            k === "inbox" || k === "today" || k === "stars"
              ? p.drag.target(k)
              : undefined;
          const cls = [
            p.view === k && !p.searching ? "active" : "",
            dragView === k ? "navDragging" : "",
            dropHint?.key === k
              ? dropHint.pos === "before"
                ? "navDropBefore"
                : "navDropAfter"
              : "",
          ]
            .filter(Boolean)
            .join(" ");
          return (
            <button
              key={k}
              {...inboxDrop}
              draggable={!!p.onReorderViews}
              onDragStart={(e) => {
                if (!p.onReorderViews) return;
                setDragView(k);
                e.dataTransfer.effectAllowed = "move";
                e.dataTransfer.setData("application/x-storage-view", k);
              }}
              onDragOver={(e) => {
                if (dragView) {
                  e.preventDefault();
                  e.dataTransfer.dropEffect = "move";
                  if (dragView !== k) {
                    const rect = e.currentTarget.getBoundingClientRect();
                    const pos = e.clientY < rect.top + rect.height / 2 ? "before" : "after";
                    setDropHint({ key: k, pos });
                  }
                  return;
                }
                inboxDrop?.onDragOver?.(e);
              }}
              onDragLeave={(e) => {
                if (dragView) {
                  if (dropHint?.key === k) setDropHint(null);
                  return;
                }
                inboxDrop?.onDragLeave?.(e);
              }}
              onDrop={(e) => {
                if (dragView && p.onReorderViews) {
                  e.preventDefault();
                  if (dragView !== k) {
                    const next = orderedKeys.filter((x) => x !== dragView);
                    const idx = next.indexOf(k);
                    const insertAt = dropHint?.pos === "after" ? idx + 1 : idx;
                    next.splice(insertAt < 0 ? next.length : insertAt, 0, dragView);
                    p.onReorderViews(next);
                  }
                  setDragView(null);
                  setDropHint(null);
                  return;
                }
                inboxDrop?.onDrop?.(e);
              }}
              onDragEnd={() => {
                setDragView(null);
                setDropHint(null);
              }}
              className={cls}
              onClick={() => p.onGo(k)}
            >
              <Icon />
              {p.labels[i]}
              <small
                className={
                  k === "activity" && (p.pendingProposals ?? 0) > 0
                    ? "proposalBadge"
                    : k === "focus" && p.focusBadge
                      ? "focusNavBadge"
                      : undefined
                }
              >
                {k === "activity" && (p.pendingProposals ?? 0) > 0
                  ? p.pendingProposals
                  : k === "focus" && p.focusBadge
                    ? p.focusBadge
                    : (prefs.counts &&
                        !["activity", "calendar", "focus"].includes(k) &&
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
        <SmartListsNav
          ru={ru}
          t={t}
          searches={p.searches}
          savedIndex={p.savedIndex}
          unpinLabel={p.unpinLabel}
          searchLabel={p.searchLabel}
          onOpen={p.onOpenSavedSearch}
          onRemove={p.onRemoveSavedSearch}
          onAddPreset={p.onAddSavedSearch}
        />
        {!!p.favorites.length && (
          <>
            <h4>{ru ? "Избранные списки" : "Favorite lists"}</h4>
            {p.favorites.map((key) => {
              const meta = listMeta[key];
              const FavIcon = meta?.icon ? resolveListIcon(meta.icon) : Star;
              return (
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
                  <FavIcon
                    style={meta?.color ? { color: meta.color } : undefined}
                  />
                  <span>{p.pathLabel(key)}</span>
                  {(openTasksByFolder?.get(key) ?? 0) > 0 && (
                    <span className="folderBadge">
                      {openTasksByFolder!.get(key)}
                    </span>
                  )}
                </button>
              );
            })}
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
      <footer className="sidebarFooter">
        <div className="sidebarFooterActions">
          <button
            className="footerIconBtn"
            disabled={p.writing}
            title={
              p.desktop.release?.available
                ? `${t[7]} · ${ru ? "Доступно обновление" : "Update available"} ${p.desktop.release.available}`
                : t[7]
            }
            aria-label={t[7]}
            onClick={p.onOpenSettings}
          >
            <Settings />
            {p.desktop.release?.available && <span className="updateDot" />}
          </button>
          <button
            className="footerIconBtn"
            disabled={p.writing}
            title={p.reminderLabel}
            aria-label={p.reminderLabel}
            onClick={p.onOpenAlarms}
          >
            <Bell className={p.pastCount ? "alarm" : ""} />
            {p.pastCount > 0 && <span className="footerBadge">{p.pastCount}</span>}
          </button>
        </div>
        <small>
          <i />
          {t[64]}
        </small>
      </footer>
    </aside>
  );
}
