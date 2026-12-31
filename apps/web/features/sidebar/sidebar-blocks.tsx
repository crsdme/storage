import { msg } from "../../locales";
import {
  ExternalLink,
  FolderOpen,
  Globe,
  Pencil,
  Pin,
  PinOff,
  Plus,
  Trash2,
} from "lucide-react";
import type { DragEvent } from "react";
import type { Card, SidebarLink } from "../../../../packages/contracts";
import { ListIconGlyph } from "../../components/list-meta-picker";
import type { SidebarMenuState } from "./sidebar-section-item";

export function PinnedCardsBlock({
  ru,
  cards,
  writing,
  isOver,
  onDragOver,
  onDragLeave,
  onDrop,
  onOpenCard,
  onUnpin,
  onMenu,
}: {
  ru: boolean;
  cards: Card[];
  writing: boolean;
  isOver: boolean;
  onDragOver: (e: DragEvent) => void;
  onDragLeave: () => void;
  onDrop: (e: DragEvent) => void;
  onOpenCard: (card: Card) => void;
  onUnpin: (id: string) => void;
  onMenu: (menu: SidebarMenuState | null) => void;
}) {
  if (!cards.length) return null;
  return (
    <div
      className={isOver ? "outline-1 outline-dashed outline-accent outline-offset-2 rounded-lg bg-accent-soft" : undefined}
      onDragOver={onDragOver}
      onDragLeave={onDragLeave}
      onDrop={onDrop}
    >
      <h4>{msg(ru).sidebarPinned}</h4>
      {cards.map((card) => (
        <div
          key={String(card.id)}
          draggable={!writing}
          onDragStart={(e) => {
            e.dataTransfer.effectAllowed = "copyMove";
            e.dataTransfer.setData(
              "application/x-storage-sidebar-item",
              JSON.stringify({ kind: "card", id: String(card.id) }),
            );
          }}
          className="folder"
          onContextMenu={(e) => {
            e.preventDefault();
            onMenu({
              title: card.name,
              point: { left: e.clientX, top: e.clientY },
              actions: [
                {
                  icon: PinOff,
                  danger: true,
                  label: msg(ru).unpin,
                  run: () => {
                    onUnpin(String(card.id));
                    onMenu(null);
                  },
                },
              ],
            });
          }}
        >
          <button title={card.name} onClick={() => onOpenCard(card)}>
            <Pin />
            <span>{card.name}</span>
          </button>
        </div>
      ))}
    </div>
  );
}

export function StandaloneLinksBlock({
  ru,
  links,
  writing,
  onAddLink,
  onOpenLink,
  onEditLink,
  onDeleteLink,
  onMenu,
}: {
  ru: boolean;
  links: SidebarLink[];
  writing: boolean;
  onAddLink: () => void;
  onOpenLink: (link: SidebarLink) => void;
  onEditLink: (link: SidebarLink) => void;
  onDeleteLink: (id: string) => void;
  onMenu: (menu: SidebarMenuState | null) => void;
}) {
  if (!links.length) return null;
  return (
    <>
      <h4>
        {msg(ru).links}
        <button
          type="button"
          disabled={writing}
          title={msg(ru).sidebarAddUrlOrLocal}
          onClick={onAddLink}
        >
          <Plus />
        </button>
      </h4>
      {links.map((link) => (
        <div
          key={link.id}
          draggable={!writing}
          onDragStart={(e) => {
            e.dataTransfer.effectAllowed = "move";
            e.dataTransfer.setData(
              "application/x-storage-sidebar-item",
              JSON.stringify({ kind: "link", id: link.id }),
            );
          }}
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
      ))}
    </>
  );
}
