import { useEffect } from "react";
import type { Shortcuts } from "../../../packages/contracts/shortcuts";
import { matchesShortcut } from "../components/shortcuts";

export function useAppShortcuts({
  blocked,
  modal,
  busy,
  shortcuts,
  selectionEnabled,
  filtersOpen,
  searching,
  canUndo,
  onUndo,
  onCloseModal,
  onOpenSettings,
  onQuickCapture,
  onOpenCommands,
  onNewCard,
  onFocusSearch,
  onToggleSidebar,
  onClearSelection,
  onCloseFilters,
  onClearSearch,
  onClearSelected,
  onEditSelected,
  onMoveSelected,
  onToggleDoneSelected,
  onToggleStarSelected,
}: {
  blocked: boolean;
  modal: string;
  busy: boolean;
  shortcuts: Shortcuts;
  selectionEnabled: boolean;
  filtersOpen: boolean;
  searching: boolean;
  canUndo?: boolean;
  onUndo?: () => void;
  onCloseModal: () => void;
  onOpenSettings: () => void;
  onQuickCapture: (draft?: {
    text?: string;
    kind?: "note" | "task";
    entityType?: string;
    files?: import("../../../packages/contracts").Attachment[];
  }) => void;
  onOpenCommands: () => void;
  onNewCard: () => void;
  onFocusSearch: () => void;
  onToggleSidebar: () => void;
  onClearSelection: () => void;
  onCloseFilters: () => void;
  onClearSearch: () => void;
  onClearSelected: () => void;
  onEditSelected?: () => void;
  onMoveSelected?: () => void;
  onToggleDoneSelected?: () => void;
  onToggleStarSelected?: () => void;
}) {
  useEffect(() => {
    const fn = (e: KeyboardEvent) => {
      if (e.defaultPrevented || e.isComposing || blocked) return;
      if (modal) {
        if (
          (modal === "edit" || modal === "folder") &&
          matchesShortcut(e, shortcuts.saveEditor) &&
          !busy &&
          !document.querySelector(".choiceMenu,.dateMenu")
        ) {
          e.preventDefault();
          document
            .querySelector<HTMLFormElement>(".surface form")
            ?.requestSubmit();
        }
        if (
          e.key === "Escape" &&
          !busy &&
          !document.querySelector(".choiceMenu,.dateMenu")
        )
          onCloseModal();
        return;
      }
      if (
        canUndo &&
        onUndo &&
        !busy &&
        !e.repeat &&
        e.code === "KeyZ" &&
        (e.ctrlKey || e.metaKey) &&
        !e.shiftKey &&
        !e.altKey &&
        !document.querySelector("dialog[open]")
      ) {
        const target = e.target as HTMLElement | null;
        if (
          !target?.closest(
            'input, textarea, select, [contenteditable="true"]',
          )
        ) {
          e.preventDefault();
          onUndo();
          return;
        }
      }
      if (matchesShortcut(e, shortcuts.settings)) {
        e.preventDefault();
        onOpenSettings();
      }
      if (matchesShortcut(e, shortcuts.commands)) {
        e.preventDefault();
        onOpenCommands();
      }
      if (matchesShortcut(e, shortcuts.newCard)) {
        e.preventDefault();
        onNewCard();
      }
      if (matchesShortcut(e, shortcuts.search)) {
        e.preventDefault();
        onFocusSearch();
      }
      if (matchesShortcut(e, shortcuts.sidebar)) {
        e.preventDefault();
        onToggleSidebar();
      }
      if (
        !busy &&
        !e.repeat &&
        !e.ctrlKey &&
        !e.metaKey &&
        !e.altKey &&
        !e.shiftKey &&
        !document.querySelector("dialog[open], .choiceMenu, .dateMenu") &&
        !(e.target as HTMLElement | null)?.closest(
          'input, textarea, select, [contenteditable="true"]',
        )
      ) {
        if (e.code === "KeyC") {
          e.preventDefault();
          onNewCard();
          return;
        }
        if (e.code === "KeyE" && onEditSelected) {
          e.preventDefault();
          onEditSelected();
          return;
        }
        if (e.code === "KeyM" && onMoveSelected) {
          e.preventDefault();
          onMoveSelected();
          return;
        }
        if (e.code === "KeyX" && onToggleDoneSelected) {
          e.preventDefault();
          onToggleDoneSelected();
          return;
        }
        if (e.code === "KeyS" && onToggleStarSelected) {
          e.preventDefault();
          onToggleStarSelected();
          return;
        }
        if (e.code === "KeyL") {
          const btn = document.querySelector<HTMLButtonElement>(".detail .inlineTagAdd");
          if (btn) {
            e.preventDefault();
            btn.click();
            return;
          }
        }
        if (e.code === "KeyD") {
          const btn = document.querySelector<HTMLButtonElement>(".detail .inlineDueRow .dateTrigger");
          if (btn) {
            e.preventDefault();
            btn.click();
            return;
          }
        }
      }
      if (e.key === "Escape") {
        if (selectionEnabled) {
          if (!busy) onClearSelection();
        } else if (filtersOpen && !document.querySelector(".choiceMenu")) {
          onCloseFilters();
        } else if (searching && !document.querySelector(".choiceMenu")) {
          onClearSearch();
        } else if (!filtersOpen) onClearSelected();
      }
    };
    window.addEventListener("keydown", fn);
    const unsubscribe = window.storageDesktop?.onOpenSettings?.(() => {
      if (!modal && !blocked && !document.querySelector("dialog[open]")) {
        onOpenSettings();
      }
    });
    const unsubscribeCapture = window.storageDesktop?.onQuickCapture?.(
      (draft) => {
        if (!blocked && !document.querySelector("dialog[open]")) {
          onQuickCapture(draft);
        }
      },
    );
    return () => {
      window.removeEventListener("keydown", fn);
      unsubscribe?.();
      unsubscribeCapture?.();
    };
  });
}
