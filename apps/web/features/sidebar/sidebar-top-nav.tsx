import { msg } from "../../locales";
import { Eye, EyeOff, Link2, Minus, Plus } from "lucide-react";
import React, { useMemo, useState, type DragEvent } from "react";
import type {
  Card,
  Folder as FolderRow,
  Preferences,
  Search as SavedSearch,
  SidebarConfig,
  SidebarLink,
  SidebarSectionItem,
} from "../../../../packages/contracts";
import type { useLibraryDrag } from "../../hooks/library-drag";
import type { ListMeta, SmartListMeta } from "../../lib/ui-state";
import {
  defaultBlockLabel,
  parseSidebarDrag,
  sidebarItemKey as itemKey,
} from "./sidebar-helpers";
import type { SidebarMenuState } from "./sidebar-section-item";
import { SidebarTopRow } from "./sidebar-top-row";

export function SidebarTopNav({
  ru,
  cfg,
  views,
  viewOrder,
  icons,
  labels,
  prefs,
  view,
  searching,
  writing,
  busy,
  items,
  pendingProposals,
  focusBadge,
  taskBadges,
  matches,
  drag,
  folderById,
  searchByKey,
  cardById,
  linkById,
  listMeta,
  smartMeta,
  searchLabel,
  onGo,
  onEditFolder,
  onOpenSearch,
  onOpenCard,
  onOpenLink,
  onEditLink,
  onDeleteLink,
  onTogglePref,
  onSaveConfig,
  onCreateSection,
  onAddLink,
  onAddSeparator,
  onEditSeparator,
  onMenu,
}: {
  ru: boolean;
  cfg: SidebarConfig;
  views: readonly string[];
  viewOrder?: readonly string[];
  icons: readonly React.ComponentType[];
  labels: readonly string[];
  prefs: Preferences;
  view: string;
  searching: boolean;
  writing: boolean;
  busy: boolean;
  items: Card[];
  pendingProposals?: number;
  focusBadge?: string | null;
  taskBadges?: Map<string, number>;
  matches: (card: Card, view: string) => boolean;
  drag: ReturnType<typeof useLibraryDrag>;
  folderById: Map<string, FolderRow>;
  searchByKey: Map<string, SavedSearch>;
  cardById: Map<string, Card>;
  linkById: Map<string, SidebarLink>;
  listMeta: Record<string, ListMeta>;
  smartMeta: Record<string, SmartListMeta>;
  searchLabel: (s: SavedSearch) => string;
  onGo: (key: string) => void;
  onEditFolder: (key: string) => void;
  onOpenSearch: (s: SavedSearch) => void;
  onOpenCard: (card: Card) => void;
  onOpenLink: (link: SidebarLink) => void;
  onEditLink: (link: SidebarLink) => void;
  onDeleteLink: (id: string) => void;
  onTogglePref: (key: keyof Preferences) => void;
  onSaveConfig: (next: SidebarConfig) => void;
  onCreateSection: () => void;
  onAddLink: () => void;
  onAddSeparator: () => void;
  onEditSeparator: (it: SidebarSectionItem) => void;
  onMenu: (menu: SidebarMenuState | null) => void;
}) {
  const [draggingKey, setDraggingKey] = useState<string | null>(null);
  const [dropHint, setDropHint] = useState<{
    key: string;
    pos: "before" | "after";
  } | null>(null);

  const viewsInSections = useMemo(() => {
    const set = new Set<string>();
    for (const s of cfg.sections) {
      for (const it of s.items) if (it.kind === "view") set.add(it.id);
    }
    return set;
  }, [cfg.sections]);

  const allViewKeys = useMemo(() => {
    const valid = new Set(views);
    const saved = (viewOrder ?? []).filter((k) => valid.has(k));
    const rest = views.filter((k) => !saved.includes(k));
    return [...saved, ...rest, "trash"];
  }, [views, viewOrder]);

  const hiddenViews = useMemo(
    () => allViewKeys.filter((k) => !!prefs[`hide:${k}` as keyof Preferences]),
    [allViewKeys, prefs],
  );

  const effectiveTopItems = useMemo(() => {
    const visibleViews = allViewKeys.filter(
      (k) =>
        !prefs[`hide:${k}` as keyof Preferences] && !viewsInSections.has(k),
    );
    const visibleSet = new Set(visibleViews);
    const base = cfg.topItems ?? [];
    const kept: SidebarSectionItem[] = [];
    const seen = new Set<string>();
    for (const it of base) {
      if (it.kind === "view" && !visibleSet.has(it.id)) continue;
      if (it.kind === "folder" && !folderById.has(it.id)) continue;
      if (it.kind === "smart" && !searchByKey.has(it.id)) continue;
      if (it.kind === "link" && !linkById.has(it.id)) continue;
      if (it.kind === "card" && !cardById.has(it.id)) continue;
      const k = itemKey(it);
      if (seen.has(k)) continue;
      seen.add(k);
      kept.push(it);
    }
    for (const vk of visibleViews) {
      const k = `view:${vk}`;
      if (!seen.has(k)) {
        seen.add(k);
        kept.push({ kind: "view", id: vk });
      }
    }
    return kept;
  }, [
    allViewKeys,
    prefs,
    viewsInSections,
    cfg.topItems,
    folderById,
    searchByKey,
    linkById,
    cardById,
  ]);

  function viewLabel(k: string) {
    if (k === "trash") return msg(ru).trash;
    const i = views.indexOf(k);
    return i >= 0 ? labels[i] : k;
  }

  function handleDrop(targetKey: string, pos: "before" | "after", e: DragEvent) {
    const payload = parseSidebarDrag(e);
    if (!payload) return false;
    e.preventDefault();
    const item: SidebarSectionItem = {
      kind: payload.kind,
      id: payload.id,
      ...(payload.label ? { label: payload.label } : {}),
    };
    const k = itemKey(item);
    const without = effectiveTopItems.filter((x) => itemKey(x) !== k);
    const idx = without.findIndex((x) => itemKey(x) === targetKey);
    const insertAt = idx < 0 ? without.length : pos === "after" ? idx + 1 : idx;
    without.splice(insertAt, 0, item);
    const nextSections = payload.fromSectionId
      ? cfg.sections.map((s) =>
          s.id === payload.fromSectionId
            ? { ...s, items: s.items.filter((x) => itemKey(x) !== k) }
            : s,
        )
      : cfg.sections;
    onSaveConfig({ ...cfg, topItems: without, sections: nextSections });
    setDraggingKey(null);
    setDropHint(null);
    return true;
  }

  function openViewMenu(k: string, e: React.MouseEvent) {
    e.preventDefault();
    const restoreActions = hiddenViews.map((hk) => ({
      icon: Eye,
      label: `${msg(ru).sidebarShow}: ${viewLabel(hk)}`,
      run: () => {
        onTogglePref(`hide:${hk}` as keyof Preferences);
        onMenu(null);
      },
    }));
    const restoreBlocks = (cfg.hiddenBlocks ?? []).map((bk) => ({
      icon: Eye,
      label: `${msg(ru).sidebarShow}: ${defaultBlockLabel(bk, ru)}`,
      run: () => {
        onSaveConfig({
          ...cfg,
          hiddenBlocks: (cfg.hiddenBlocks ?? []).filter((x) => x !== bk),
        });
        onMenu(null);
      },
    }));
    onMenu({
      title: viewLabel(k),
      point: { left: e.clientX, top: e.clientY },
      actions: [
        {
          icon: EyeOff,
          label: msg(ru).sidebarHideTab,
          run: () => {
            onTogglePref(`hide:${k}` as keyof Preferences);
            onMenu(null);
          },
        },
        ...restoreActions,
        ...restoreBlocks,
        {
          icon: Minus,
          label: msg(ru).sidebarAddSeparator,
          run: () => {
            onAddSeparator();
            onMenu(null);
          },
        },
        {
          icon: Plus,
          label: msg(ru).sidebarNewSection,
          run: () => {
            onCreateSection();
            onMenu(null);
          },
        },
        {
          icon: Link2,
          label: msg(ru).sidebarAddLink,
          run: () => {
            onAddLink();
            onMenu(null);
          },
        },
      ],
    });
  }

  return (
    <>
      {effectiveTopItems.map((it) => {
        const k = itemKey(it);
        const hintCls =
          dropHint?.key === k
            ? dropHint.pos === "before"
              ? "shadow-[inset_0_2px_0_var(--blue)]"
              : "shadow-[inset_0_-2px_0_var(--blue)]"
            : "";
        const dragCls = draggingKey === k ? "opacity-45" : "";
        const isCardDropTarget =
          it.kind === "view" &&
          (it.id === "inbox" || it.id === "today" || it.id === "stars");
        const inboxDrop = isCardDropTarget ? drag.target(it.id) : undefined;
        return (
          <SidebarTopRow
            key={k}
            ru={ru}
            item={it}
            itemKey={k}
            views={views}
            icons={icons}
            labels={labels}
            prefs={prefs}
            view={view}
            searching={searching}
            writing={writing}
            busy={busy}
            items={items}
            pendingProposals={pendingProposals}
            focusBadge={focusBadge}
            taskBadges={taskBadges}
            matches={matches}
            folderById={folderById}
            searchByKey={searchByKey}
            cardById={cardById}
            linkById={linkById}
            listMeta={listMeta}
            smartMeta={smartMeta}
            searchLabel={searchLabel}
            dragCls={dragCls}
            hintCls={hintCls}
            dataDrop={inboxDrop?.["data-drop"]}
            dnd={{
              draggable: !writing,
              onDragStart: (e) => {
                setDraggingKey(k);
                e.dataTransfer.effectAllowed = "move";
                e.dataTransfer.setData(
                  "application/x-storage-sidebar-item",
                  JSON.stringify(it),
                );
              },
              onDragOver: (e) => {
                const isCardDrag = e.dataTransfer.types.includes(
                  "application/x-storage-entry",
                );
                const isSidebarDrag = e.dataTransfer.types.includes(
                  "application/x-storage-sidebar-item",
                );
                if (isCardDropTarget && isCardDrag && !draggingKey) {
                  inboxDrop?.onDragOver?.(e);
                  return;
                }
                if (isSidebarDrag) {
                  e.preventDefault();
                  e.dataTransfer.dropEffect = "move";
                  if (draggingKey !== k) {
                    const rect = e.currentTarget.getBoundingClientRect();
                    const pos =
                      e.clientY < rect.top + rect.height / 2
                        ? "before"
                        : "after";
                    setDropHint({ key: k, pos });
                  }
                  return;
                }
                inboxDrop?.onDragOver?.(e);
              },
              onDragLeave: (e) => {
                if (dropHint?.key === k) setDropHint(null);
                inboxDrop?.onDragLeave?.(e);
              },
              onDrop: (e) => {
                const isCardDrag = e.dataTransfer.types.includes(
                  "application/x-storage-entry",
                );
                if (isCardDropTarget && isCardDrag && !draggingKey) {
                  setDropHint(null);
                  inboxDrop?.onDrop?.(e);
                  return;
                }
                const pos = dropHint?.key === k ? dropHint.pos : "after";
                if (handleDrop(k, pos, e)) return;
                inboxDrop?.onDrop?.(e);
              },
              onDragEnd: () => {
                setDraggingKey(null);
                setDropHint(null);
              },
            }}
            onGo={onGo}
            onEditFolder={onEditFolder}
            onOpenSearch={onOpenSearch}
            onOpenCard={onOpenCard}
            onOpenLink={onOpenLink}
            onEditLink={onEditLink}
            onDeleteLink={onDeleteLink}
            onOpenViewMenu={openViewMenu}
            onEditSeparator={onEditSeparator}
            onRemoveFromTop={(rem) =>
              onSaveConfig({
                ...cfg,
                topItems: effectiveTopItems.filter(
                  (x) => itemKey(x) !== itemKey(rem),
                ),
              })
            }
            onMenu={onMenu}
          />
        );
      })}
    </>
  );
}
