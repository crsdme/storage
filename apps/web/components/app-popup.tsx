import React from "react";
import {
  Command,
  FileDown,
  Folder,
  FolderInput,
  FolderOpen,
  FolderPlus,
  PanelLeft,
  Pencil,
  Pin,
  Search,
  Settings,
  SlidersHorizontal,
  SquarePen,
  Star,
  Trash2,
  type LucideIcon,
} from "lucide-react";
import type {
  Card,
  Search as SavedSearch,
  Snapshot,
} from "../../../packages/contracts";
import type { Shortcuts } from "../../../packages/contracts/shortcuts";
import { Actions, type Action, type Point } from "./commands";
import { types } from "../features/cards/editor-form";
import { exportMarkdown } from "../lib/markdown-export";
import { shortcutLabel } from "./shortcuts";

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
  t: readonly string[];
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
  onError: (msg: string) => void;
  onQuickSearch: (term: string) => void;
};

export function AppPopup(p: Props) {
  const { popup, ru, t } = p;
  let actions: Action[] = [];
  let title = p.moreLabel;
  let point: Point | undefined;
  const open = (key: string) => {
    p.reveal(key);
    p.go(key);
  };

  if (popup.kind === "commands") {
    title = p.paletteLabel;
    const group = ru ? "Действия" : "Actions";
    actions = [
      {
        icon: SquarePen,
        label: t[35],
        hint: shortcutLabel(p.shortcuts.newCard),
        run: () => p.edit(),
        group,
      },
      { icon: FolderPlus, label: t[14], run: () => p.folderEditor() },
      {
        icon: Search,
        label: t[30],
        hint: shortcutLabel(p.shortcuts.search),
        run: p.focusSearch,
      },
      {
        icon: SlidersHorizontal,
        label: p.filterLabel,
        group,
        run: p.openFilters,
      },
      {
        icon: PanelLeft,
        label: t[61],
        hint: shortcutLabel(p.shortcuts.sidebar),
        run: p.toggleSidebar,
      },
      {
        icon: Settings,
        label: t[7],
        hint: shortcutLabel(p.shortcuts.settings),
        run: () => p.openSettings("general"),
      },
      {
        icon: Command,
        label: ru ? "Сочетания клавиш" : "Keyboard shortcuts",
        run: () => p.openSettings("shortcuts"),
      },
      ...p.searches.map((search) => ({
        icon: Search,
        label: p.searchLabel(search),
        group: p.savedLabel,
        run: () => p.openSavedSearch(search),
      })),
      ...p.views.map((key, i) => ({
        icon: p.icons[i],
        label: p.labels[i],
        run: () => open(key),
        group: ru ? "Разделы" : "Views",
      })),
      {
        icon: Trash2,
        label: ru ? "Корзина" : "Trash",
        run: p.openTrash,
      },
      ...p.folders.map(([key]) => ({
        icon: Folder,
        label: p.pathLabel(key),
        run: () => open(key),
        group: t[6],
      })),
      ...p.items.map((card) => ({
        icon: types[card.type],
        label: card.name,
        hint: p.pathLabel(card.folder),
        group: t[59],
        run: () => {
          open(card.folder);
          p.selectCard(card.id);
        },
      })),
    ];
  } else if (popup.kind === "bulkMove") {
    point = popup.point;
    title = ru
      ? `Переместить выбранное (${p.pickedCards.length})`
      : `Move selected (${p.pickedCards.length})`;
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
        label: ru ? "Удалить выбранное" : "Delete selected",
        run: () => p.askRemove(),
      });
  } else if (popup.kind === "folder") {
    const [key] = popup.row;
    if (!p.folderIndex.has(key)) return null;
    point = popup.point;
    actions = [
      {
        icon: FolderOpen,
        label: ru ? "Открыть" : "Open folder",
        run: () => open(key),
      },
      {
        icon: Star,
        label: p.favorites.includes(key)
          ? p.removeFavorite
          : ru
            ? "Добавить в избранное"
            : "Add to favorites",
        run: () => p.toggleFavorite(key),
      },
      {
        icon: FolderPlus,
        label: t[76],
        run: () => p.folderEditor(undefined, key),
      },
      { icon: Pencil, label: p.folderLabel, run: () => p.folderEditor(key) },
      {
        icon: Trash2,
        label: ru ? "Удалить папку" : "Delete folder",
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
        { icon: Pencil, label: t[62], run: () => p.edit(card) },
        {
          icon: Pin,
          label: t[card.pin ? 46 : 45],
          run: () => p.commit({ ...card, pin: !card.pin }),
        },
        {
          icon: Star,
          label: card.star
            ? ru
              ? "Убрать из важного"
              : "Remove from Important"
            : ru
              ? "Отметить важным"
              : "Mark as important",
          run: () => p.commit({ ...card, star: !card.star }),
        },
        {
          icon: FolderInput,
          label: p.moveLabel,
          run: () => p.pop({ kind: "move", key: card.id }),
        },
        {
          icon: FileDown,
          label: ru ? "Экспорт в Markdown" : "Export to Markdown",
          run: () => {
            try {
              exportMarkdown(card, p.pathLabel(card.folder), p.items, ru);
            } catch {
              p.onError(
                ru
                  ? "Не удалось подготовить файл Markdown."
                  : "Could not prepare the Markdown file.",
              );
            }
          },
        },
        {
          icon: Trash2,
          label: t[27],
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
