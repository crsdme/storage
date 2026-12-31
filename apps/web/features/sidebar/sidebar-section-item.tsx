import { msg } from "../../locales";
import {
  ExternalLink,
  EyeOff,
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
  Search as SavedSearch,
  SidebarLink,
  SidebarSectionItem,
} from "../../../../packages/contracts";
import type { Point } from "../../components/commands";
import { ListIconGlyph } from "../../components/list-meta-picker";
import type { ListMeta, SmartListMeta } from "../../lib/ui-state";

export type SidebarMenuState = {
  title: string;
  point: Point;
  actions: {
    icon: typeof Pencil;
    label: string;
    danger?: boolean;
    run: () => void;
  }[];
};

export function SidebarSectionRow({
  ru,
  sectionId,
  item,
  writing,
  view,
  searching,
  views,
  icons,
  labels,
  folderById,
  searchByKey,
  cardById,
  linkById,
  listMeta,
  smartMeta,
  searchLabel,
  taskBadges,
  onOpenFolder,
  onEditFolder,
  onOpenSearch,
  onOpenCard,
  onOpenLink,
  onRemoveFromSection,
  onHideView,
  onEditLink,
  onDeleteLink,
  onMenu,
}: {
  ru: boolean;
  sectionId: string;
  item: SidebarSectionItem;
  writing: boolean;
  view: string;
  searching: boolean;
  views: readonly string[];
  icons: readonly React.ComponentType[];
  labels: readonly string[];
  folderById: Map<string, FolderRow>;
  searchByKey: Map<string, SavedSearch>;
  cardById: Map<string, Card>;
  linkById: Map<string, SidebarLink>;
  listMeta: Record<string, ListMeta>;
  smartMeta: Record<string, SmartListMeta>;
  searchLabel: (s: SavedSearch) => string;
  taskBadges?: Map<string, number>;
  onOpenFolder: (key: string) => void;
  onEditFolder: (key: string) => void;
  onOpenSearch: (s: SavedSearch) => void;
  onOpenCard: (card: Card) => void;
  onOpenLink: (link: SidebarLink) => void;
  onRemoveFromSection: (sectionId: string, item: SidebarSectionItem) => void;
  onHideView: (viewKey: string) => void;
  onEditLink: (link: SidebarLink) => void;
  onDeleteLink: (linkId: string) => void;
  onMenu: (menu: SidebarMenuState | null) => void;
}) {
  const dragProps = {
    draggable: !writing,
    onDragStart: (e: DragEvent) => {
      e.dataTransfer.effectAllowed = "move";
      e.dataTransfer.setData(
        "application/x-storage-sidebar-item",
        JSON.stringify({ ...item, fromSectionId: sectionId }),
      );
    },
  };

  if (item.kind === "view") {
    const isTrash = item.id === "trash";
    const idx = views.indexOf(item.id);
    const Icon = isTrash ? Trash2 : icons[idx];
    if (!Icon) return null;
    const label = isTrash ? (msg(ru).trash) : (labels[idx] ?? item.id);
    return (
      <div
        {...dragProps}
        className={"folder " + (!searching && view === item.id ? "active" : "")}
        onContextMenu={(e) => {
          e.preventDefault();
          onMenu({
            title: label,
            point: { left: e.clientX, top: e.clientY },
            actions: [
              {
                icon: EyeOff,
                label: msg(ru).sidebarHideTab,
                run: () => {
                  onHideView(item.id);
                  onMenu(null);
                },
              },
              {
                icon: Trash2,
                danger: true,
                label: msg(ru).sidebarRemoveFromSection,
                run: () => {
                  onRemoveFromSection(sectionId, item);
                  onMenu(null);
                },
              },
            ],
          });
        }}
      >
        <button onClick={() => onOpenFolder(item.id)}>
          <Icon />
          <span>{label}</span>
        </button>
      </div>
    );
  }

  if (item.kind === "folder") {
    const f = folderById.get(item.id);
    if (!f) return null;
    const meta = listMeta[f[0]];
    return (
      <div
        {...dragProps}
        className={"folder " + (!searching && view === f[0] ? "active" : "")}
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
                label: msg(ru).sidebarRemoveFromSection,
                run: () => {
                  onRemoveFromSection(sectionId, item);
                  onMenu(null);
                },
              },
            ],
          });
        }}
      >
        <button onClick={() => onOpenFolder(f[0])}>
          <ListIconGlyph icon={meta?.icon} color={meta?.color} />
          <span>{f[1]}</span>
          {(taskBadges?.get(f[0]) ?? 0) > 0 && (
            <span className="ml-auto flex-none min-w-[18px] h-[18px] px-[5px] rounded-full bg-accent-soft text-accent text-[11px] font-semibold leading-[18px] text-center">{taskBadges!.get(f[0])}</span>
          )}
        </button>
      </div>
    );
  }

  if (item.kind === "smart") {
    const s = searchByKey.get(item.id);
    if (!s) return null;
    const meta = smartMeta[item.id] ?? {};
    const label = meta.name || searchLabel(s);
    return (
      <div
        {...dragProps}
        className="folder"
        onContextMenu={(e) => {
          e.preventDefault();
          onMenu({
            title: label,
            point: { left: e.clientX, top: e.clientY },
            actions: [
              {
                icon: Trash2,
                danger: true,
                label: msg(ru).sidebarRemoveFromSection,
                run: () => {
                  onRemoveFromSection(sectionId, item);
                  onMenu(null);
                },
              },
            ],
          });
        }}
      >
        <button onClick={() => onOpenSearch(s)}>
          <ListIconGlyph
            icon={meta.icon}
            color={meta.color}
            fallback={Search}
          />
          <span>{label}</span>
        </button>
      </div>
    );
  }

  if (item.kind === "card") {
    const card = cardById.get(item.id);
    if (!card) return null;
    return (
      <div
        {...dragProps}
        className="folder"
        onContextMenu={(e) => {
          e.preventDefault();
          onMenu({
            title: card.name,
            point: { left: e.clientX, top: e.clientY },
            actions: [
              {
                icon: Trash2,
                danger: true,
                label: msg(ru).sidebarRemoveFromSection,
                run: () => {
                  onRemoveFromSection(sectionId, item);
                  onMenu(null);
                },
              },
            ],
          });
        }}
      >
        <button title={card.name} onClick={() => onOpenCard(card)}>
          <FileText />
          <span>{card.name}</span>
        </button>
      </div>
    );
  }

  const link = linkById.get(item.id);
  if (!link) return null;
  return (
    <div
      {...dragProps}
      className="folder group"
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
      <button title={link.target} onClick={() => onOpenLink(link)}>
        <ListIconGlyph
          icon={link.icon}
          color={link.color}
          fallback={link.kind === "path" ? FolderOpen : Globe}
        />
        <span>{link.label}</span>
        <ExternalLink className="w-[11px] h-[11px] ml-auto text-muted opacity-0 group-hover:opacity-80 shrink-0" />
      </button>
    </div>
  );
}
