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
import { Calendar, onDate } from "../calendar/calendar";
import { TodayFocus } from "../cards/today-focus";
import { ListViewsBar } from "./list-views-bar";
import { TableView } from "./table-view";
import { MultiKanbanView } from "./multi-kanban-view";
import { filterAndSortForView } from "./view-utils";

export function ListMultiView({
  folderKey,
  rows,
  allCards,
  lang,
  selectedId,
  selectedDay,
  doneTitle,
  folderOptions,
  dayTarget,
  rightActions,
  onSelect,
  onSelectDay,
  onCommit,
  onNewCard,
  renderList,
}: {
  folderKey: string;
  rows: Card[];
  allCards: Card[];
  lang: Language;
  selectedId: Card["id"] | null;
  selectedDay: string;
  doneTitle: string;
  folderOptions: [string, string][];
  dayTarget?: (dayKey: string) => Record<string, unknown>;
  rightActions?: React.ReactNode;
  onSelect: (id: Card["id"] | null) => void;
  onSelectDay: (day: string) => void;
  onCommit: (next: Card) => void;
  onNewCard?: () => void;
  renderList: (asGrid: boolean, filteredCards: Card[]) => React.ReactNode;
}) {
  const { db, change, save: saveDemo } = useLibrary();
  const ru = lang === "ru";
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

  const allTags = useMemo(
    () =>
      [...new Set(allCards.flatMap((c) => c.tags ?? []))].sort((a, b) =>
        a.localeCompare(b, lang),
      ),
    [allCards, lang],
  );

  const sourceCards = activeView.folderFilter ? allCards : rows;
  const filteredCards = useMemo(
    () => filterAndSortForView(sourceCards, activeView, db.schema, lang),
    [sourceCards, activeView, db.schema, lang],
  );

  const dayCards = useMemo(
    () =>
      activeView.kind === "calendar"
        ? filteredCards.filter((c) => onDate(c, selectedDay))
        : [],
    [activeView.kind, filteredCards, selectedDay],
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

  const showToday =
    activeView.showTodaySummary || activeView.dueFilter === "today";

  return (
    <>
      <ListViewsBar
        views={views}
        activeId={activeView.id}
        schema={db.schema}
        lang={lang}
        folderOptions={folderOptions}
        tags={allTags}
        rightActions={rightActions}
        onSelect={selectView}
        onSaveViews={saveViews}
      />
      {showToday && (
        <TodayFocus
          lang={lang}
          ru={ru}
          onSelect={(id) => onSelect(id)}
          onCommit={onCommit}
        />
      )}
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
      ) : activeView.kind === "calendar" ? (
        <>
          <Calendar
            lang={lang}
            items={filteredCards}
            selected={selectedDay}
            dayTarget={dayTarget}
            select={(d) => {
              onSelectDay(d);
              onSelect(null);
            }}
          />
          {renderList(false, dayCards)}
        </>
      ) : (
        renderList(activeView.kind === "gallery", filteredCards)
      )}
    </>
  );
}
