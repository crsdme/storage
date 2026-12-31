import { msg } from "../locales";
import React, { useMemo, useRef, useState } from "react";
import {
  Bell,
  EyeOff,
  PanelLeft,
  Plus,
  Search,
  Settings,
  SquarePen,
  Star,
  X,
} from "lucide-react";
import {
  emptySidebarConfig,
  type Card,
  type Language,
  type Preferences,
  type Search as SavedSearch,
  type SidebarDefaultBlock,
  type Snapshot,
} from "../../../packages/contracts";
import type { Shortcuts } from "../../../packages/contracts/shortcuts";
import { useLibrary } from "../contexts/library-context";
import { live } from "../lib/api";
import { Actions, type Point } from "./commands";
import { Grip, type useDesktop } from "./desktop";
import { FolderTree } from "./folder-tree";
import { ListIconGlyph } from "./list-meta-picker";
import { CustomSidebar } from "../features/sidebar/custom-sidebar";
import { useListMetaMap } from "../lib/list-appearance";
import type { useLibraryDrag } from "../hooks/library-drag";
import type { Messages } from "../locales";
import { shortcutLabel } from "./shortcuts";

type Props = {
  hidden: boolean;
  desktop: ReturnType<typeof useDesktop>;
  ru: boolean;
  lang: Language;
  m: Messages;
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
  const { ru, m, prefs } = p;
  const lib = useLibrary();
  const sidebarCfg = lib.db.sidebarConfig ?? emptySidebarConfig();
  const hiddenBlocks = sidebarCfg.hiddenBlocks ?? [];
  const [blockMenu, setBlockMenu] = useState<{
    block: SidebarDefaultBlock;
    title: string;
    point: Point;
  } | null>(null);
  const listMeta = useListMetaMap();
  const addTriggerRef = useRef<((e: React.MouseEvent) => void) | null>(null);

  function hideDefaultBlock(block: SidebarDefaultBlock) {
    const next = {
      ...sidebarCfg,
      hiddenBlocks: [...new Set([...hiddenBlocks, block])],
    };
    if (live) void lib.change("saveSidebarConfig", { config: next });
    else lib.save({ ...lib.db, sidebarConfig: next });
  }

  function openBlockMenu(
    block: SidebarDefaultBlock,
    title: string,
    e: React.MouseEvent,
  ) {
    e.preventDefault();
    setBlockMenu({ block, title, point: { left: e.clientX, top: e.clientY } });
  }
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
          label={msg(ru).sidebarSidebarWidth}
        />
      )}
      <header className="brandBar px-4 gap-[9px] h-[54px] [&_b]:m-0 [&_b]:text-[15px] [&_b]:tracking-[-0.04em] [&_b]:text-fg [&_button]:ml-auto">
        <span className="brandMark grid place-items-center w-[26px] h-[26px] bg-black text-white border border-edge-strong rounded-[7px] [&_svg]:w-full [&_svg]:h-full">
          <svg viewBox="0 0 1024 1024" aria-hidden="true">
            <polygon points="512,170 840,362 512,554 184,362" fill="currentColor" />
            <polygon points="184,512 512,704 840,512 747.8,458 512,596 276.2,458" fill="currentColor" />
            <polygon points="184,662 512,854 840,662 747.8,608 512,746 276.2,608" fill="currentColor" />
          </svg>
        </span>
        <b>Storage</b>
        <button title={m.toggleSidebar} onClick={p.onCloseSidebar}>
          <PanelLeft />
        </button>
      </header>
      <div className="searchLine flex items-center gap-0.5 mt-[3px] mx-2.5 mb-[13px] [&_button]:text-muted [&_.search]:bg-transparent [&_.search]:border-transparent [&_.search]:px-2 [&_.search:hover]:bg-subtle [&_.search:focus-within]:bg-hover [&_.search:focus-within]:border-transparent [&_.search_input::placeholder]:text-muted [&>button]:ml-1">
        <label className="search">
          <Search />
          <input
            ref={p.inputRef}
            maxLength={250}
            value={p.q}
            onChange={(e) => p.onSearchChange(e.target.value)}
            placeholder={m.search}
          />
          {p.q ? (
            <button onClick={p.onClearSearch}>
              <X />
            </button>
          ) : (
            <kbd>{shortcutLabel(p.shortcuts.search)}</kbd>
          )}
        </label>
        <button disabled={p.writing} title={m.newItem} onClick={p.onNewCard}>
          <SquarePen />
        </button>
      </div>
      <nav>
        <CustomSidebar
          ru={ru}
          views={p.views}
          viewOrder={p.viewOrder}
          icons={p.icons}
          labels={p.labels}
          prefs={prefs}
          items={p.items}
          folders={p.folders}
          searches={p.searches}
          view={p.view}
          searching={p.searching}
          writing={p.writing}
          busy={p.busy}
          pendingProposals={p.pendingProposals}
          focusBadge={p.focusBadge}
          taskBadges={openTasksByFolder}
          matches={p.matches}
          drag={p.drag}
          searchLabel={p.searchLabel}
          onGo={p.onGo}
          onOpenSearch={p.onOpenSavedSearch}
          addTriggerRef={addTriggerRef}
        />
        {!hiddenBlocks.includes("favorites") && !!p.favorites.length && (
          <>
            <h4
              onContextMenu={(e) =>
                openBlockMenu(
                  "favorites",
                  msg(ru).sidebarFavoriteLists,
                  e,
                )
              }
            >
              {msg(ru).sidebarFavoriteLists}
            </h4>
            {p.favorites.map((key) => {
              const meta = listMeta[key];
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
                  <ListIconGlyph
                    icon={meta?.icon}
                    color={meta?.color}
                    fallback={Star}
                  />
                  <span>{p.pathLabel(key)}</span>
                  {(openTasksByFolder?.get(key) ?? 0) > 0 && (
                    <span className="ml-auto flex-none min-w-[18px] h-[18px] px-[5px] rounded-full bg-accent-soft text-accent text-[11px] font-semibold leading-[18px] text-center">
                      {openTasksByFolder!.get(key)}
                    </span>
                  )}
                </button>
              );
            })}
          </>
        )}
        {!hiddenBlocks.includes("lists") && (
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
            onHeaderContextMenu={(e) => openBlockMenu("lists", m.folders, e)}
          />
        )}
        {blockMenu && (
          <Actions
            ru={ru}
            title={blockMenu.title}
            point={blockMenu.point}
            close={() => setBlockMenu(null)}
            actions={[
              {
                icon: EyeOff,
                label: msg(ru).sidebarHideSection,
                run: () => {
                  hideDefaultBlock(blockMenu.block);
                  setBlockMenu(null);
                },
              },
            ]}
          />
        )}
      </nav>
      <footer className="sidebarFooter">
        <div className="flex items-center gap-1">
          <button
            className="relative w-[30px] h-[30px] p-0 justify-center text-muted rounded-[7px] hover:text-fg hover:bg-hover"
            disabled={p.writing}
            title={
              p.desktop.release?.available
                ? `${m.settings} · ${msg(ru).sidebarUpdateAvailable} ${p.desktop.release.available}`
                : m.settings
            }
            aria-label={m.settings}
            onClick={p.onOpenSettings}
          >
            <Settings />
            {p.desktop.release?.available && (
              <span className="updateDot absolute top-[5px] right-[5px] w-1.5 h-1.5 rounded-full bg-accent" />
            )}
          </button>
          <button
            className="relative w-[30px] h-[30px] p-0 justify-center text-muted rounded-[7px] hover:text-fg hover:bg-hover"
            disabled={p.writing}
            title={p.reminderLabel}
            aria-label={p.reminderLabel}
            onClick={p.onOpenAlarms}
          >
            <Bell className={p.pastCount ? "alarm" : ""} />
            {p.pastCount > 0 && (
              <span className="absolute top-0.5 right-0.5 min-w-3.5 h-3.5 px-[3px] rounded-full bg-[#d9822b] text-white text-[9.5px] font-bold leading-[14px] text-center">
                {p.pastCount}
              </span>
            )}
          </button>
          <button
            className="relative w-[30px] h-[30px] p-0 justify-center text-muted rounded-[7px] hover:text-fg hover:bg-hover"
            disabled={p.writing}
            title={msg(ru).sidebarAddSectionOrLink}
            aria-label={msg(ru).sidebarAddSectionOrLink}
            onClick={(e) => addTriggerRef.current?.(e)}
          >
            <Plus />
          </button>
        </div>
        <small>
          <i />
          {m.local}
        </small>
      </footer>
    </aside>
  );
}
