import {
  Calendar,
  Clock,
  Command,
  Copy,
  Folder,
  FolderInput,
  ListPlus,
  PanelLeft,
  Pencil,
  Pin,
  Search,
  Settings,
  SlidersHorizontal,
  Sparkles,
  SquarePen,
  Timer,
  Trash2,
  type LucideIcon,
} from "lucide-react";
import type {
  Card,
  Search as SavedSearch,
  Snapshot,
} from "../../../packages/contracts";
import type { Shortcuts } from "../../../packages/contracts/shortcuts";
import type { Action } from "./commands";
import type { PopupState } from "./app-popup";
import { types } from "../features/cards/editor-form";
import { shortcutLabel } from "./shortcuts";
import { getRecentCardIds } from "../lib/ui-state";

function isoDayOffset(days: number) {
  const d = new Date();
  d.setDate(d.getDate() + days);
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

export type CommandPaletteInput = {
  ru: boolean;
  t: readonly string[];
  filterLabel: string;
  savedLabel: string;
  moveLabel: string;
  shortcuts: Shortcuts;
  searches: SavedSearch[];
  views: readonly string[];
  icons: readonly LucideIcon[];
  labels: readonly string[];
  folders: Snapshot["folders"];
  items: Card[];
  selectedCard?: Card | null;
  searchLabel: (search: SavedSearch) => string;
  pathLabel: (key: string) => string;
  open: (key: string) => void;
  edit: (card?: Card) => void;
  folderEditor: (key?: string, parent?: string) => void;
  focusSearch: () => void;
  openFilters: () => void;
  toggleSidebar: () => void;
  openSettings: (page: "general" | "shortcuts") => void;
  openSavedSearch: (search: SavedSearch) => void;
  openTrash: () => void;
  selectCard: (id: Card["id"]) => void;
  commit: (card: Card) => void;
  pop: (next: PopupState) => void;
  onCopyId?: (id: Card["id"]) => void;
  onCopyAiContext?: (card: Card) => void;
  onStartFocus?: (minutes: number) => void;
};

export function buildCommandActions(p: CommandPaletteInput): Action[] {
  const { ru, t, selectedCard } = p;
  const actions: Action[] = [];

  if (selectedCard) {
    const cardGroup = ru
      ? `Текущая карточка · ${selectedCard.name.slice(0, 28)}`
      : `Current card · ${selectedCard.name.slice(0, 28)}`;
    actions.push({
      icon: Pencil,
      label: t[62],
      group: cardGroup,
      run: () => p.edit(selectedCard),
    });
    if (p.folders.length) {
      actions.push({
        icon: FolderInput,
        label: p.moveLabel,
        group: cardGroup,
        run: () => p.pop({ kind: "move", key: selectedCard.id }),
      });
    }
    if (selectedCard.type === 31) {
      actions.push(
        {
          icon: Calendar,
          label: ru ? "Срок: сегодня" : "Due date: Today",
          group: cardGroup,
          run: () => p.commit({ ...selectedCard, due: isoDayOffset(0) }),
        },
        {
          icon: Calendar,
          label: ru ? "Срок: завтра" : "Due date: Tomorrow",
          group: cardGroup,
          run: () => p.commit({ ...selectedCard, due: isoDayOffset(1) }),
        },
      );
    }
    actions.push({
      icon: Pin,
      label: t[selectedCard.pin ? 46 : 45],
      group: cardGroup,
      run: () => p.commit({ ...selectedCard, pin: !selectedCard.pin }),
    });
    if (p.onCopyId) {
      actions.push({
        icon: Copy,
        label: ru ? "Копировать ID" : "Copy ID",
        group: cardGroup,
        run: () => p.onCopyId!(selectedCard.id),
      });
    }
    if (p.onCopyAiContext) {
      actions.push({
        icon: Sparkles,
        label: ru ? "Копировать контекст для AI" : "Copy context for AI",
        group: cardGroup,
        run: () => p.onCopyAiContext!(selectedCard),
      });
    }
  }

  const group = ru ? "Действия" : "Actions";
  actions.push(
    {
      icon: SquarePen,
      label: t[35],
      hint: shortcutLabel(p.shortcuts.newCard),
      run: () => p.edit(),
      group,
    },
    { icon: ListPlus, label: t[14], run: () => p.folderEditor(), group },
    ...(p.onStartFocus
      ? [15, 25, 30, 45, 60, 90].map((mins) => ({
          icon: Timer,
          label: ru
            ? `Запустить фокус (${mins} мин)`
            : `Start Focus (${mins}m)`,
          group,
          run: () => p.onStartFocus!(mins),
        }))
      : []),
    {
      icon: Search,
      label: t[30],
      hint: shortcutLabel(p.shortcuts.search),
      run: p.focusSearch,
      group,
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
      group,
    },
    {
      icon: Settings,
      label: t[7],
      hint: shortcutLabel(p.shortcuts.settings),
      run: () => p.openSettings("general"),
      group,
    },
    {
      icon: Command,
      label: ru ? "Сочетания клавиш" : "Keyboard shortcuts",
      run: () => p.openSettings("shortcuts"),
      group,
    },
  );

  const byId = new Map(p.items.map((c) => [String(c.id), c]));
  const recentCards = getRecentCardIds()
    .map((id) => byId.get(id))
    .filter((c): c is Card => Boolean(c))
    .slice(0, 10);
  const recentGroup = ru ? "Недавние" : "Recent";
  for (const card of recentCards) {
    actions.push({
      icon: Clock,
      label: card.name,
      hint: p.pathLabel(card.folder),
      group: recentGroup,
      run: () => {
        p.open(card.folder);
        p.selectCard(card.id);
      },
    });
  }

  for (const search of p.searches) {
    actions.push({
      icon: Search,
      label: p.searchLabel(search),
      group: p.savedLabel,
      run: () => p.openSavedSearch(search),
    });
  }

  const viewsGroup = ru ? "Разделы" : "Views";
  p.views.forEach((key, i) => {
    actions.push({
      icon: p.icons[i],
      label: p.labels[i],
      run: () => p.open(key),
      group: viewsGroup,
    });
  });
  actions.push({
    icon: Trash2,
    label: ru ? "Корзина" : "Trash",
    run: p.openTrash,
    group: viewsGroup,
  });

  for (const [key] of p.folders) {
    actions.push({
      icon: Folder,
      label: p.pathLabel(key),
      run: () => p.open(key),
      group: t[6],
    });
  }

  for (const card of p.items) {
    actions.push({
      icon: types[card.type],
      label: card.name,
      hint: p.pathLabel(card.folder),
      group: t[59],
      run: () => {
        p.open(card.folder);
        p.selectCard(card.id);
      },
    });
  }

  return actions;
}
