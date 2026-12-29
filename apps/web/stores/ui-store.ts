import { create } from "zustand";
import type { Card } from "../../../packages/contracts";
import type { SearchFilters } from "../../../packages/contracts/search";
import type { PopupState } from "../components/app-popup";
import type { SettingsPage } from "../features/settings/settings-panel";

type Updater<T> = T | ((prev: T) => T);
const resolve = <T,>(next: Updater<T>, prev: T): T =>
  typeof next === "function" ? (next as (p: T) => T)(prev) : next;

export type UiStore = {
  selectedId: Card["id"] | null;
  q: string;
  searchFilters: SearchFilters;
  filtersOpen: boolean;
  popup: PopupState;
  modal: string;
  side: boolean;
  quick: string;
  tasksMode: "all" | "unsorted";
  settingsPage: SettingsPage;
  busy: boolean;
  dragging: boolean;
  error: string;

  setSelectedId: (next: Updater<Card["id"] | null>) => void;
  setQ: (next: Updater<string>) => void;
  setSearchFilters: (next: Updater<SearchFilters>) => void;
  setFiltersOpen: (next: Updater<boolean>) => void;
  setPopup: (next: Updater<PopupState>) => void;
  setModal: (next: Updater<string>) => void;
  setSide: (next: Updater<boolean>) => void;
  setQuick: (next: Updater<string>) => void;
  setTasksMode: (next: Updater<"all" | "unsorted">) => void;
  setSettingsPage: (next: Updater<SettingsPage>) => void;
  setBusy: (next: Updater<boolean>) => void;
  setDragging: (next: Updater<boolean>) => void;
  setErrorState: (next: Updater<string>) => void;
  initSelected: (id: Card["id"] | null) => void;
};

export const useUiStore = create<UiStore>((set) => ({
  selectedId: null,
  q: "",
  searchFilters: {},
  filtersOpen: false,
  popup: null,
  modal: "",
  side: typeof innerWidth !== "undefined" ? innerWidth > 960 : true,
  quick: "",
  tasksMode: "all",
  settingsPage: "general",
  busy: false,
  dragging: false,
  error: "",

  setSelectedId: (next) => set((s) => ({ selectedId: resolve(next, s.selectedId) })),
  setQ: (next) => set((s) => ({ q: resolve(next, s.q) })),
  setSearchFilters: (next) =>
    set((s) => ({ searchFilters: resolve(next, s.searchFilters) })),
  setFiltersOpen: (next) =>
    set((s) => ({ filtersOpen: resolve(next, s.filtersOpen) })),
  setPopup: (next) => set((s) => ({ popup: resolve(next, s.popup) })),
  setModal: (next) => set((s) => ({ modal: resolve(next, s.modal) })),
  setSide: (next) => set((s) => ({ side: resolve(next, s.side) })),
  setQuick: (next) => set((s) => ({ quick: resolve(next, s.quick) })),
  setTasksMode: (next) =>
    set((s) => ({ tasksMode: resolve(next, s.tasksMode) })),
  setSettingsPage: (next) =>
    set((s) => ({ settingsPage: resolve(next, s.settingsPage) })),
  setBusy: (next) => set((s) => ({ busy: resolve(next, s.busy) })),
  setDragging: (next) => set((s) => ({ dragging: resolve(next, s.dragging) })),
  setErrorState: (next) => set((s) => ({ error: resolve(next, s.error) })),
  initSelected: (id) => set({ selectedId: id }),
}));
