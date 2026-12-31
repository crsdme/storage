import { msg } from "../../locales";
import {
  ExternalLink,
  FileText,
  FolderOpen,
  Globe,
  Pencil,
  Search,
  Trash2,
} from "lucide-react";
import React, { type DragEvent } from "react";
import type {
  Card,
  Folder as FolderRow,
  Preferences,
  Search as SavedSearch,
  SidebarLink,
  SidebarSectionItem,
} from "../../../../packages/contracts";
import { ListIconGlyph } from "../../components/list-meta-picker";
import type { ListMeta, SmartListMeta } from "../../lib/ui-state";
import type { SidebarMenuState } from "./sidebar-section-item";

export type TopRowDnd = {
  draggable: boolean;
  onDragStart: (e: DragEvent) => void;
  onDragOver: (e: DragEvent) => void;
  onDragLeave: (e: DragEvent) => void;
  onDrop: (e: DragEvent) => void;
  onDragEnd: () => void;
};

export function SidebarTopRow({
  ru,
  item,
  itemKey,
  views,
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
  folderById,
  searchByKey,
  cardById,
  linkById,
  listMeta,
  smartMeta,
  searchLabel,
  dragCls,
  hintCls,
  dataDrop,
  dnd,
  onGo,
  onEditFolder,
  onOpenSearch,
  onOpenCard,
  onOpenLink,
  onEditLink,
  onDeleteLink,
  onOpenViewMenu,
  onEditSeparator,
  onRemoveFromTop,
  onMenu,
}: {
  ru: boolean;
  item: SidebarSectionItem;
  itemKey: string;
  views: readonly string[];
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
  folderById: Map<string, FolderRow>;
  searchByKey: Map<string, SavedSearch>;
  cardById: Map<string, Card>;
  linkById: Map<string, SidebarLink>;
  listMeta: Record<string, ListMeta>;
  smartMeta: Record<string, SmartListMeta>;
  searchLabel: (s: SavedSearch) => string;
  dragCls: string;
  hintCls: string;
  dataDrop?: string;
  dnd: TopRowDnd;
  onGo: (key: string) => void;
  onEditFolder: (key: string) => void;
  onOpenSearch: (s: SavedSearch) => void;
  onOpenCard: (card: Card) => void;
  onOpenLink: (link: SidebarLink) => void;
  onEditLink: (link: SidebarLink) => void;
  onDeleteLink: (id: string) => void;
  onOpenViewMenu: (viewKey: string, e: React.MouseEvent) => void;
  onEditSeparator: (it: SidebarSectionItem) => void;
  onRemoveFromTop: (it: SidebarSectionItem) => void;
  onMenu: (menu: SidebarMenuState | null) => void;
}) {
  const baseCls = [dragCls, hintCls].filter(Boolean).join(" ");

  if (item.kind === "separator") {
    const label = item.label?.trim();
    return (
      <div
        key={itemKey}
        {...dnd}
        className={[
          "flex items-center cursor-grab active:cursor-grabbing select-none rounded-md hover:bg-hover",
          label
            ? "px-2.5 py-1.5 mt-1 mb-0.5 text-[11px] font-medium text-muted tracking-[0.02em]"
            : "px-2 py-1.5 [&>i]:block [&>i]:w-full [&>i]:h-px [&>i]:bg-edge",
          baseCls,
        ]
          .filter(Boolean)
          .join(" ")}
        onContextMenu={(e) => {
          e.preventDefault();
          onMenu({
            title: label || (msg(ru).sidebarSeparator),
            point: { left: e.clientX, top: e.clientY },
            actions: [
              {
                icon: Pencil,
                label: msg(ru).sidebarEditSeparator,
                run: () => {
                  onEditSeparator(item);
                  onMenu(null);
                },
              },
              {
                icon: Trash2,
                danger: true,
                label: msg(ru).sidebarDeleteSeparator,
                run: () => {
                  onRemoveFromTop(item);
                  onMenu(null);
                },
              },
            ],
          });
        }}
      >
        {label ? <span>{label}</span> : <i />}
      </div>
    );
  }

  if (item.kind === "view") {
    const isTrash = item.id === "trash";
    const i = views.indexOf(item.id);
    const Icon = isTrash ? Trash2 : icons[i];
    if (!Icon) return null;
    const label = isTrash ? (msg(ru).trash) : (labels[i] ?? item.id);
    const cls = [view === item.id && !searching ? "active" : "", baseCls]
      .filter(Boolean)
      .join(" ");
    return (
      <button
        key={itemKey}
        data-drop={dataDrop}
        {...dnd}
        disabled={isTrash && (writing || busy)}
        className={cls}
        onClick={() => onGo(item.id)}
        onContextMenu={(e) => onOpenViewMenu(item.id, e)}
      >
        <Icon />
        {label}
        {!isTrash && (
          <small
            className={
              item.id === "activity" && (pendingProposals ?? 0) > 0
                ? "px-1.5 py-px rounded-full bg-accent-soft text-accent font-semibold"
                : item.id === "focus" && focusBadge
                  ? "focusNavBadge tabular-nums text-accent font-semibold"
                  : undefined
            }
          >
            {item.id === "activity" && (pendingProposals ?? 0) > 0
              ? pendingProposals
              : item.id === "focus" && focusBadge
                ? focusBadge
                : (prefs.counts &&
                    !["activity", "calendar", "focus"].includes(item.id) &&
                    items.filter((y) => matches(y, item.id)).length) ||
                  ""}
          </small>
        )}
      </button>
    );
  }

  if (item.kind === "folder") {
    const f = folderById.get(item.id);
    if (!f) return null;
    const meta = listMeta[f[0]];
    return (
      <button
        key={itemKey}
        {...dnd}
        className={[!searching && view === f[0] ? "active" : "", baseCls]
          .filter(Boolean)
          .join(" ")}
        onClick={() => onGo(f[0])}
        onContextMenu={(e) => {
          e.preventDefault();
          onMenu({
            title: f[1],
            point: { left: e.clientX, top: e.clientY },
            actions: [
              {
                icon: Pencil,
                label: msg(ru).editFolder,
                run: () => {
                  onEditFolder(f[0]);
                  onMenu(null);
                },
              },
              {
                icon: Trash2,
                danger: true,
                label: msg(ru).sidebarRemoveFromTop,
                run: () => {
                  onRemoveFromTop(item);
                  onMenu(null);
                },
              },
            ],
          });
        }}
      >
        <ListIconGlyph icon={meta?.icon} color={meta?.color} />
        <span>{f[1]}</span>
        {(taskBadges?.get(f[0]) ?? 0) > 0 && (
          <span className="ml-auto flex-none min-w-[18px] h-[18px] px-[5px] rounded-full bg-accent-soft text-accent text-[11px] font-semibold leading-[18px] text-center">{taskBadges!.get(f[0])}</span>
        )}
      </button>
    );
  }

  if (item.kind === "smart") {
    const s = searchByKey.get(item.id);
    if (!s) return null;
    const meta = smartMeta[item.id] ?? {};
    const label = meta.name || searchLabel(s);
    return (
      <button
        key={itemKey}
        {...dnd}
        className={baseCls}
        onClick={() => onOpenSearch(s)}
        onContextMenu={(e) => {
          e.preventDefault();
          onMenu({
            title: label,
            point: { left: e.clientX, top: e.clientY },
            actions: [
              {
                icon: Trash2,
                danger: true,
                label: msg(ru).sidebarRemoveFromTop,
                run: () => {
                  onRemoveFromTop(item);
                  onMenu(null);
                },
              },
            ],
          });
        }}
      >
        <ListIconGlyph
          icon={meta.icon}
          color={meta.color}
          fallback={Search}
        />
        <span>{label}</span>
      </button>
    );
  }

  if (item.kind === "card") {
    const card = cardById.get(item.id);
    if (!card) return null;
    return (
      <button
        key={itemKey}
        {...dnd}
        className={baseCls}
        title={card.name}
        onClick={() => onOpenCard(card)}
        onContextMenu={(e) => {
          e.preventDefault();
          onMenu({
            title: card.name,
            point: { left: e.clientX, top: e.clientY },
            actions: [
              {
                icon: Trash2,
                danger: true,
                label: msg(ru).sidebarRemoveFromTop,
                run: () => {
                  onRemoveFromTop(item);
                  onMenu(null);
                },
              },
            ],
          });
        }}
      >
        <FileText />
        <span>{card.name}</span>
      </button>
    );
  }

  const link = linkById.get(item.id);
  if (!link) return null;
  return (
    <button
      key={itemKey}
      {...dnd}
      className={["group", baseCls].filter(Boolean).join(" ")}
      title={link.target}
      onClick={() => onOpenLink(link)}
      onContextMenu={(e) => {
        e.preventDefault();
        onMenu({
          title: link.label,
          point: { left: e.clientX, top: e.clientY },
          actions: [
            {
              icon: Pencil,
              label: msg(ru).sidebarEditLink,
              run: () => {
                onEditLink(link);
                onMenu(null);
              },
            },
            {
              icon: Trash2,
              danger: true,
              label: msg(ru).sidebarDeleteLink,
              run: () => {
                onDeleteLink(link.id);
                onMenu(null);
              },
            },
          ],
        });
      }}
    >
      <ListIconGlyph
        icon={link.icon}
        color={link.color}
        fallback={link.kind === "path" ? FolderOpen : Globe}
      />
      <span>{link.label}</span>
      <ExternalLink className="w-[11px] h-[11px] ml-auto text-muted opacity-0 group-hover:opacity-80 shrink-0" />
    </button>
  );
}
