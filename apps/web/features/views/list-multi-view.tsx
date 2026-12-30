import React, { useMemo, useState } from "react";
import {
  defaultListViews,
  type Card,
  type Language,
  type ListViewDefinition,
} from "../../../../packages/contracts";
import { useLibrary } from "../../contexts/library-context";
import { live } from "../../lib/api";
import { getActiveListView, setActiveListView } from "../../lib/ui-state";
import { ListViewsBar } from "./list-views-bar";
import { TableView } from "./table-view";
import { MultiKanbanView } from "./multi-kanban-view";
import { filterAndSortForView } from "./view-utils";

export function ListMultiView({
  folderKey,
  rows,
  lang,
  selectedId,
  doneTitle,
  folderOptions,
  rightActions,
  onSelect,
  onCommit,
  onNewCard,
  renderList,
}: {
  folderKey: string;
  rows: Card[];
  lang: Language;
  selectedId: Card["id"] | null;
  doneTitle: string;
  folderOptions: [string, string][];
  rightActions?: React.ReactNode;
  onSelect: (id: Card["id"] | null) => void;
  onCommit: (next: Card) => void;
  onNewCard?: () => void;
  renderList: (asGrid: boolean, filteredCards: Card[]) => React.ReactNode;
}) {
  const { db, change, save: saveDemo } = useLibrary();
  const views = db.listViews?.[folderKey]?.length
    ? db.listViews[folderKey]
    : defaultListViews(lang);

  const [selectedByFolder, setSelectedByFolder] = useState<Record<string, string>>({});
  const storedId = selectedByFolder[folderKey] ?? getActiveListView(folderKey);
  const activeView = views.find((v) => v.id === storedId) ?? views[0];

  function selectView(id: string) {
    setSelectedByFolder((prev) => ({ ...prev, [folderKey]: id }));
    setActiveListView(folderKey, id);
  }

  function saveViews(next: ListViewDefinition[]) {
    if (live) {
      void change("saveListViews", { folder: folderKey, views: next });
    } else {
      saveDemo({
        ...db,
        listViews: { ...(db.listViews ?? {}), [folderKey]: next },
      });
    }
  }

  const filteredCards = useMemo(
    () => filterAndSortForView(rows, activeView, db.schema, lang),
    [rows, activeView, db.schema, lang],
  );

  function handleSort(propId: string) {
    const nextDir =
      activeView.sortBy === propId && activeView.sortDir !== "desc"
        ? "desc"
        : "asc";
    saveViews(
      views.map((v) =>
        v.id === activeView.id ? { ...v, sortBy: propId, sortDir: nextDir } : v,
      ),
    );
  }

  return (
    <>
      <ListViewsBar
        views={views}
        activeId={activeView.id}
        schema={db.schema}
        lang={lang}
        folderOptions={folderOptions}
        rightActions={rightActions}
        onSelect={selectView}
        onSaveViews={saveViews}
      />
      {activeView.kind === "table" ? (
        <TableView
          cards={filteredCards}
          view={activeView}
          schema={db.schema}
          lang={lang}
          selectedId={selectedId}
          folderOptions={folderOptions}
          doneTitle={doneTitle}
          onSelect={(id) => onSelect(id)}
          onCommit={onCommit}
          onSort={handleSort}
        />
      ) : activeView.kind === "board" ? (
        <MultiKanbanView
          cards={filteredCards}
          view={activeView}
          schema={db.schema}
          lang={lang}
          selectedId={selectedId}
          doneTitle={doneTitle}
          onSelect={(id) => onSelect(id)}
          onCommit={onCommit}
          onNewInColumn={onNewCard ? () => onNewCard() : undefined}
        />
      ) : (
        renderList(activeView.kind === "gallery", filteredCards)
      )}
    </>
  );
}
