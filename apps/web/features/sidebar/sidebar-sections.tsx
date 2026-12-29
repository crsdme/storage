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
  onSetDropTarget,
  onDropIntoSection,
  onEditSection,
  onDeleteSection,
  onToggleCollapse,
  onAddLinkToSection,
  onOpenFolder,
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
  onSetDropTarget: (id: string | null) => void;
  onDropIntoSection: (sectionId: string, e: DragEvent) => void;
  onEditSection: (section: SidebarGroup) => void;
  onDeleteSection: (sectionId: string) => void;
  onToggleCollapse: (sectionId: string) => void;
  onAddLinkToSection: (sectionId: string) => void;
  onOpenFolder: (key: string) => void;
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
            "sidebarSectionBlock" + (dropTarget === section.id ? " over" : "")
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
            className="sidebarSectionHeader"
            onContextMenu={(e) => {
              e.preventDefault();
              onMenu({
                title: section.name,
                point: { left: e.clientX, top: e.clientY },
                actions: [
                  {
                    icon: Pencil,
                    label: ru ? "Редактировать секцию" : "Edit section",
                    run: () => {
                      onEditSection(section);
                      onMenu(null);
                    },
                  },
                  {
                    icon: Link2,
                    label: ru ? "Добавить ссылку" : "Add link",
                    run: () => {
                      onAddLinkToSection(section.id);
                      onMenu(null);
                    },
                  },
                  {
                    icon: Trash2,
                    danger: true,
                    label: ru ? "Удалить секцию" : "Delete section",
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
              className="sidebarSectionToggle"
              onClick={() => onToggleCollapse(section.id)}
            >
              <ChevronRight className={!section.collapsed ? "down" : ""} />
              <ListIconGlyph icon={section.icon} color={section.color} />
              <span>{section.name}</span>
            </button>
            <button
              type="button"
              className="sidebarSectionAddLink"
              title={ru ? "Добавить ссылку" : "Add link"}
              onClick={() => onAddLinkToSection(section.id)}
            >
              <Plus />
            </button>
          </div>
          {!section.collapsed && (
            <div className="sidebarSectionItems">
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
                    onOpenFolder={onOpenFolder}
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
                <div className="sidebarSectionEmpty">
                  {ru
                    ? "Перетащите списки или карточки сюда"
                    : "Drag lists or cards here"}
                </div>
              )}
            </div>
          )}
        </div>
      ))}
    </>
  );
}
