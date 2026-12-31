import { msg } from "../../locales";
import { ChevronRight, Link2, Pencil, Plus, Trash2 } from "lucide-react";
import React, { type DragEvent } from "react";
import type {
  Card,
  Folder as FolderRow,
  Search as SavedSearch,
  SidebarGroup,
  SidebarLink,
  SidebarSectionItem,
} from "../../../../packages/contracts";
import { ListIconGlyph } from "../../components/list-meta-picker";
import type { ListMeta, SmartListMeta } from "../../lib/ui-state";
import {
  SidebarSectionRow,
  type SidebarMenuState,
} from "./sidebar-section-item";

export function SidebarSectionsBlock({
  ru,
  sections,
  writing,
  view,
  searching,
  views,
  icons,
  labels,
  dropTarget,
  folderById,
  searchByKey,
  cardById,
  linkById,
  listMeta,
  smartMeta,
  searchLabel,
  taskBadges,
  onSetDropTarget,
  onDropIntoSection,
  onEditSection,
  onDeleteSection,
  onToggleCollapse,
  onAddLinkToSection,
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
  sections: SidebarGroup[];
  writing: boolean;
  view: string;
  searching: boolean;
  views: readonly string[];
  icons: readonly React.ComponentType[];
  labels: readonly string[];
  dropTarget: string | null;
  folderById: Map<string, FolderRow>;
  searchByKey: Map<string, SavedSearch>;
  cardById: Map<string, Card>;
  linkById: Map<string, SidebarLink>;
  listMeta: Record<string, ListMeta>;
  smartMeta: Record<string, SmartListMeta>;
  searchLabel: (s: SavedSearch) => string;
  taskBadges?: Map<string, number>;
  onSetDropTarget: (id: string | null) => void;
  onDropIntoSection: (sectionId: string, e: DragEvent) => void;
  onEditSection: (section: SidebarGroup) => void;
  onDeleteSection: (sectionId: string) => void;
  onToggleCollapse: (sectionId: string) => void;
  onAddLinkToSection: (sectionId: string) => void;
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
  if (!sections.length) return null;
  return (
    <>
      {sections.map((section) => (
        <div
          key={section.id}
          className={
            "mt-0.5 mb-1" +
            (dropTarget === section.id
              ? " outline-1 outline-dashed outline-accent outline-offset-2 rounded-lg bg-accent-soft"
              : "")
          }
          onDragOver={(e) => {
            if (
              e.dataTransfer.types.includes(
                "application/x-storage-sidebar-item",
              )
            ) {
              e.preventDefault();
              onSetDropTarget(section.id);
            }
          }}
          onDragLeave={(e) => {
            if (
              !e.currentTarget.contains(e.relatedTarget as Node | null) &&
              dropTarget === section.id
            )
              onSetDropTarget(null);
          }}
          onDrop={(e) => onDropIntoSection(section.id, e)}
        >
          <div
            className="group flex items-center gap-0.5 rounded-[7px] pr-0.5 hover:bg-hover"
            onContextMenu={(e) => {
              e.preventDefault();
              onMenu({
                title: section.name,
                point: { left: e.clientX, top: e.clientY },
                actions: [
                  {
                    icon: Pencil,
                    label: msg(ru).sidebarEditSection,
                    run: () => {
                      onEditSection(section);
                      onMenu(null);
                    },
                  },
                  {
                    icon: Link2,
                    label: msg(ru).sidebarAddLink,
                    run: () => {
                      onAddLinkToSection(section.id);
                      onMenu(null);
                    },
                  },
                  {
                    icon: Trash2,
                    danger: true,
                    label: msg(ru).sidebarDeleteSection,
                    run: () => {
                      onDeleteSection(section.id);
                      onMenu(null);
                    },
                  },
                ],
              });
            }}
          >
            <button
              type="button"
              className="flex-1 min-w-0 flex items-center gap-1.5 h-7 px-1.5 border-0 bg-transparent text-fg text-[12.5px] font-medium cursor-pointer text-left"
              onClick={() => onToggleCollapse(section.id)}
            >
              <ChevronRight
                className={
                  "w-[13px] h-[13px] text-muted transition-transform duration-150 shrink-0" +
                  (!section.collapsed ? " rotate-90" : "")
                }
              />
              <ListIconGlyph icon={section.icon} color={section.color} />
              <span className="truncate">{section.name}</span>
            </button>
            <button
              type="button"
              className="w-[22px] h-[22px] min-w-[22px] min-h-[22px] border-0 rounded-[5px] bg-transparent text-muted inline-flex items-center justify-center cursor-pointer opacity-0 group-hover:opacity-100 hover:bg-active hover:text-fg transition-opacity"
              title={msg(ru).sidebarAddLink}
              onClick={() => onAddLinkToSection(section.id)}
            >
              <Plus className="w-[13px] h-[13px]" />
            </button>
          </div>
          {!section.collapsed && (
            <div className="pl-3">
              {section.items.length ? (
                section.items.map((it) => (
                  <SidebarSectionRow
                    key={`${it.kind}:${it.id}`}
                    ru={ru}
                    sectionId={section.id}
                    item={it}
                    writing={writing}
                    view={view}
                    searching={searching}
                    views={views}
                    icons={icons}
                    labels={labels}
                    folderById={folderById}
                    searchByKey={searchByKey}
                    cardById={cardById}
                    linkById={linkById}
                    listMeta={listMeta}
                    smartMeta={smartMeta}
                    searchLabel={searchLabel}
                    taskBadges={taskBadges}
                    onOpenFolder={onOpenFolder}
                    onEditFolder={onEditFolder}
                    onOpenSearch={onOpenSearch}
                    onOpenCard={onOpenCard}
                    onOpenLink={onOpenLink}
                    onRemoveFromSection={onRemoveFromSection}
                    onHideView={onHideView}
                    onEditLink={onEditLink}
                    onDeleteLink={onDeleteLink}
                    onMenu={onMenu}
                  />
                ))
              ) : (
                <div className="px-2 py-[5px] text-[11px] text-muted opacity-70">
                  {msg(ru).sidebarDragListsOrCards}
                </div>
              )}
            </div>
          )}
        </div>
      ))}
    </>
  );
}
