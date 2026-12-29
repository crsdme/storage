import { useEffect, useState } from "react";
import { loadUiState, saveUiState } from "../lib/ui-state";

export function usePersistedUi(defaultView: string, persist: boolean) {
  const [initial] = useState(() => (persist ? loadUiState() : {}));
  const initialView = initial.view || defaultView;
  const [view, setView] = useState<string>(initialView);
  const [fileFolder, chooseFileFolder] = useState<string | null>(
    initial.fileFolder !== undefined ? initial.fileFolder : null,
  );
  const [collapsed, setCollapsed] = useState<string[]>(
    Array.isArray(initial.collapsed) ? initial.collapsed : [],
  );
  const [viewOrder, setViewOrder] = useState<string[]>(
    Array.isArray(initial.viewOrder) ? initial.viewOrder : [],
  );
  const [gridByView, setGridByView] = useState<Record<string, boolean>>(
    initial.gridByView && typeof initial.gridByView === "object"
      ? initial.gridByView
      : {},
  );
  const [filterByView, setFilterByView] = useState<Record<string, number>>(
    initial.filterByView && typeof initial.filterByView === "object"
      ? initial.filterByView
      : {},
  );

  const grid = gridByView[view] ?? view === "files";
  const filter = filterByView[view] ?? 9;

  const setGrid = (next: boolean | ((prev: boolean) => boolean)) => {
    setGridByView((prev) => {
      const cur = prev[view] ?? view === "files";
      const val = typeof next === "function" ? next(cur) : next;
      return { ...prev, [view]: val };
    });
  };

  const setFilter = (next: number | ((prev: number) => number)) => {
    setFilterByView((prev) => {
      const cur = prev[view] ?? 9;
      const val = typeof next === "function" ? next(cur) : next;
      return { ...prev, [view]: val };
    });
  };

  useEffect(() => {
    if (!persist) return;
    saveUiState({ view, fileFolder, gridByView, filterByView, collapsed, viewOrder });
  }, [persist, view, fileFolder, gridByView, filterByView, collapsed, viewOrder]);

  return {
    initialView,
    view,
    setView,
    fileFolder,
    chooseFileFolder,
    collapsed,
    setCollapsed,
    viewOrder,
    setViewOrder,
    grid,
    setGrid,
    filter,
    setFilter,
  };
}
