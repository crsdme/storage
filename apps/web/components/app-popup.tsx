import { msg, t } from "../locales";
import React from "react";
import {
  Copy,
  FileDown,
  Folder,
  FolderInput,
  List,
  ListPlus,
  Pencil,
  Pin,
  PinOff,
  Sparkles,
  Star,
  Trash2,
  type LucideIcon,
} from "lucide-react";
import {
  emptySidebarConfig,
  type Card,
  type Search as SavedSearch,
  type Snapshot,
} from "../../../packages/contracts";
import { useLibrary } from "../contexts/library-context";
import { live } from "../lib/api";
import type { Messages } from "../locales";
import type { Shortcuts } from "../../../packages/contracts/shortcuts";
import { Actions, type Action, type Point } from "./commands";
import { buildCommandActions } from "./command-actions";
import { exportMarkdown } from "../lib/markdown-export";

export type FolderTarget = { row: Snapshot["folders"][number]; path: string };

export type PopupState =
  | { kind: "commands" }
  | { kind: "bulkMove"; point?: Point }
  | ({ kind: "folder"; point: Point } & FolderTarget)
  | { kind: "card" | "move"; key: Card["id"]; point?: Point }
  | null;

type Props = {
  popup: NonNullable<PopupState>;
  ru: boolean;
  m: Messages;
  moreLabel: string;
  paletteLabel: string;
  filterLabel: string;
  savedLabel: string;
  moveLabel: string;
  folderLabel: string;
  removeFavorite: string;
  shortcuts: Shortcuts;
  searches: SavedSearch[];
  views: readonly string[];
  icons: readonly LucideIcon[];
  labels: readonly string[];
  folders: Snapshot["folders"];
  folderIndex: Map<string, Snapshot["folders"][number]>;
  favorites: string[];
  items: Card[];
  pickedCards: { card: Card }[];
  side: boolean;
  searchLabel: (search: SavedSearch) => string;
  pathLabel: (key: string) => string;
  reveal: (key?: string) => void;
  go: (key: string) => void;
  edit: (card?: Card) => void;
  folderEditor: (key?: string, parent?: string) => void;
  focusSearch: () => void;
  openFilters: () => void;
  toggleSidebar: () => void;
  openSettings: (page: "general" | "shortcuts") => void;
  openSavedSearch: (search: SavedSearch) => void;
  openTrash: () => void;
  selectCard: (id: Card["id"]) => void;
  moveSelected: (key: string) => Promise<void>;
  askRemove: (card?: Card) => void;
  toggleFavorite: (key: string) => void;
  setFolderDeletion: (target: FolderTarget) => void;
  moveCard: (card: Card, key: string) => void;
  commit: (card: Card) => void;
  pop: (next: PopupState) => void;
  selectedCard?: Card | null;
  onCopyId?: (id: Card["id"]) => void;
  onCopyAiContext?: (card: Card) => void;
  onStartFocus?: (minutes: number) => void;
  onError: (msg: string) => void;
  onQuickSearch: (term: string) => void;
};

export function AppPopup(p: Props) {
  const { popup, ru, m } = p;
  const lib = useLibrary();
  const sidebarCfg = lib.db.sidebarConfig ?? emptySidebarConfig();
  function toggleSidebarPin(cardId: Card["id"]) {
    const id = String(cardId);
    const has = sidebarCfg.pinnedCards.includes(id);
    const next = {
      ...sidebarCfg,
      pinnedCards: has
        ? sidebarCfg.pinnedCards.filter((x) => x !== id)
        : [id, ...sidebarCfg.pinnedCards],
    };
    if (live) void lib.change("saveSidebarConfig", { config: next });
    else lib.save({ ...lib.db, sidebarConfig: next });
  }
  let actions: Action[] = [];
  let title = p.moreLabel;
  let point: Point | undefined;
  const open = (key: string) => {
    p.reveal(key);
    p.go(key);
  };

  if (popup.kind === "commands") {
    title = p.paletteLabel;
    actions = buildCommandActions({ ...p, open });
  } else if (popup.kind === "bulkMove") {
    point = popup.point;
    title = t(ru, "moveSelectedCount", { count: p.pickedCards.length });
    actions = ["inbox", ...p.folders.map(([key]) => key)]
      .filter((key) => p.pickedCards.some(({ card }) => card.folder !== key))
      .map((key) => ({
        icon: Folder,
        label: p.pathLabel(key),
        run: () => void p.moveSelected(key),
      }));
    if (point)
      actions.push({
        icon: Trash2,
        danger: true,
        label: msg(ru).deleteSelected,
        run: () => p.askRemove(),
      });
  } else if (popup.kind === "folder") {
    const [key] = popup.row;
    if (!p.folderIndex.has(key)) return null;
    point = popup.point;
    actions = [
      {
        icon: List,
        label: msg(ru).openList,
        run: () => open(key),
      },
      {
        icon: Star,
        label: p.favorites.includes(key)
          ? p.removeFavorite
          : msg(ru).addToFavorites,
        run: () => p.toggleFavorite(key),
      },
      {
        icon: ListPlus,
        label: m.newSubfolder,
        run: () => p.folderEditor(undefined, key),
      },
      { icon: Pencil, label: p.folderLabel, run: () => p.folderEditor(key) },
      {
        icon: Trash2,
        label: msg(ru).deleteList,
        danger: true,
        run: () => p.setFolderDeletion(popup),
      },
    ];
  } else {
    const card = p.items.find((a) => a.id === popup.key);
    if (card && popup.kind === "move") {
      title = p.moveLabel;
      actions = ["inbox", ...p.folders.map((f) => f[0])]
        .filter((k) => k !== card.folder)
        .map((key) => ({
          icon: Folder,
          label: p.pathLabel(key),
          run: () => p.moveCard(card, key),
        }));
    } else if (card) {
      point = popup.point;
      actions = [
        { icon: Pencil, label: m.edit, run: () => p.edit(card) },
        {
          icon: Pin,
          label: card.pin ? m.unpin : m.pin,
          run: () => p.commit({ ...card, pin: !card.pin }),
        },
        {
          icon: sidebarCfg.pinnedCards.includes(String(card.id)) ? PinOff : Pin,
          label: sidebarCfg.pinnedCards.includes(String(card.id))
            ? msg(ru).unpinFromSidebar
            : msg(ru).pinToSidebar,
          run: () => toggleSidebarPin(card.id),
        },
        {
          icon: Star,
          label: card.star
            ? msg(ru).removeFromImportant
            : msg(ru).markAsImportant,
          run: () => p.commit({ ...card, star: !card.star }),
        },
        {
          icon: FolderInput,
          label: p.moveLabel,
          run: () => p.pop({ kind: "move", key: card.id }),
        },
        ...(p.onCopyId
          ? [
              {
                icon: Copy,
                label: msg(ru).copyId,
                run: () => p.onCopyId!(card.id),
              },
            ]
          : []),
        ...(p.onCopyAiContext
          ? [
              {
                icon: Sparkles,
                label: msg(ru).copyContextForAi,
                run: () => p.onCopyAiContext!(card),
              },
            ]
          : []),
        {
          icon: FileDown,
          label: msg(ru).exportToMarkdown,
          run: () => {
            try {
              exportMarkdown(card, p.pathLabel(card.folder), p.items, ru);
            } catch {
              p.onError(
                msg(ru).couldNotPrepareThe,
              );
            }
          },
        },
        {
          icon: Trash2,
          label: m.delete,
          danger: true,
          run: () => p.askRemove(card),
        },
      ];
      if (!p.folders.length)
        actions = actions.filter((a) => a.icon !== FolderInput);
    }
  }

  return (
    <Actions
      key={popup.kind}
      ru={ru}
      title={title}
      actions={actions}
      point={point}
      close={() => p.pop(null)}
      onSearch={popup.kind === "commands" ? p.onQuickSearch : undefined}
    />
  );
}
