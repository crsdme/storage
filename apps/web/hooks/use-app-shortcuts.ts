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
}: {
  blocked: boolean;
  modal: string;
  busy: boolean;
  shortcuts: Shortcuts;
  selectionEnabled: boolean;
  filtersOpen: boolean;
  searching: boolean;
  onCloseModal: () => void;
  onOpenSettings: () => void;
  onQuickCapture: () => void;
  onOpenCommands: () => void;
  onNewCard: () => void;
  onFocusSearch: () => void;
  onToggleSidebar: () => void;
  onClearSelection: () => void;
  onCloseFilters: () => void;
  onClearSearch: () => void;
  onClearSelected: () => void;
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
    const unsubscribeCapture = window.storageDesktop?.onQuickCapture?.(() => {
      if (!blocked && !document.querySelector("dialog[open]")) {
        onQuickCapture();
      }
    });
    return () => {
      window.removeEventListener("keydown", fn);
      unsubscribe?.();
      unsubscribeCapture?.();
    };
  });
}
