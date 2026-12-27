import React from "react";
import { Folder, LayoutGrid, List, Pin, Plus } from "lucide-react";
import type {
  Card,
  FileLayout,
  Language,
  Preferences,
  Snapshot,
} from "../../../packages/contracts";
import {
  fileExtension,
  type SearchFilters,
} from "../../../packages/contracts/search";
import type { Shortcuts } from "../../../packages/contracts/shortcuts";
import { SearchFilterPanel } from "../components/search-filters";
import { FileFolders } from "./files/file-folders";
import { TaskBoard } from "./board/task-board";
import { Calendar } from "./calendar/calendar";
import {
  SelectionBar,
  SelectionButton,
  type useCardSelection,
} from "./cards/card-selection";
import type { Confirmation } from "../components/confirm-dialog";
import type { useLibraryDrag } from "../hooks/library-drag";
import type { PopupState } from "../components/app-popup";
import { CardListView } from "./cards/card-list";
import { ActivityView } from "./cards/activity-view";
import { QuickAddBar } from "./cards/quick-add";

export function WorkspaceBody(props: {
  db: Snapshot;
  lang: Language;
  ru: boolean;
  t: Record<number, string>;
  live: boolean;
  title: string;
  view: string;
  folder: string;
  current: Snapshot["folders"][number] | undefined;
  selectedId: Card["id"] | null;
  filter: number;
  grid: boolean;
  showGrid: boolean;
  prefs: Preferences;
  searching: boolean;
  filtersOpen: boolean;
  searchFilters: SearchFilters;
  invalidRange: boolean;
  savedIndex: number;
  unpinLabel: string;
  folderLabel: string;
  filesPage: boolean;
  organizing: boolean;
  container?: string;
  fileLayout: FileLayout;
  board: boolean;
  calendar: boolean;
  selectedDay: string;
  activity: boolean;
  trash: boolean;
  trashView?: React.ReactNode;
  showingDuplicates: boolean;
  duplicates: Map<Card["id"], string>;
  rows: Card[];
  groups: readonly (readonly [number, Card[]])[];
  folderIndex: Map<string, Snapshot["folders"][number]>;
  inboxInfo: Snapshot["inbox"];
  dragging: boolean;
  writing: boolean;
  busy: boolean;
  quick: string;
  quickKind: number;
  shortcuts: Shortcuts;
  previewToken?: string;
  selection: ReturnType<typeof useCardSelection>;
  drag: ReturnType<typeof useLibraryDrag>;
  author: (a: string) => string;
  folderName: (k?: string) => string;
  pathLabel: (k: string) => string;
  date: (d: string | number) => string;
  when: (x?: number) => string;
  reminderTime: (v: string | number) => string;
  validView: (k: string) => boolean;
  at: (e: React.MouseEvent) => { left: number; top: number };
  setDragging: (v: boolean) => void;
  onImportFiles: (files: FileList | null) => void;
  onNewCard: () => void;
  onSwitchFiles: (key: string | null) => void;
  onSearchFiltersChange: (next: SearchFilters) => void;
  onSelect: (id: Card["id"] | null) => void;
  onAsk: (req: Confirmation) => void;
  onCommit: (card: Card) => Promise<boolean>;
  onConfigureFileLayout: (layout: FileLayout) => Promise<void>;
  onMoveFiles: (entries: { card: Card; index: number }[], container: string) => Promise<boolean>;
  onTrashFiles: (entries: { card: Card; index: number }[]) => Promise<boolean>;
  onConfigureBoardLayout: (layout: NonNullable<Snapshot["boardLayout"]>) => Promise<void>;
  onSelectDay: (day: string) => void;
  onFilterChange: (n: number) => void;
  onSaveQuery: (index: number) => void;
  onGridChange: (grid: boolean) => void;
  onPop: (popup: PopupState) => void;
  onAskRemove: () => void;
  onEditFolder: (key: string) => void;
  onOpenActivityDest: (dest: string, cardId?: Card["id"]) => void;
  onReviewEvent: (seq: number) => void;
  onRecoverCopy: (seq: number) => void;
  onUndo: () => void;
  onQuickChange: (v: string) => void;
  onExpandQuick: () => void;
  onQuickAttachClick: () => void;
  onAddQuick: () => void;
  onToggleQuickKind: () => void;
}) {
  const { db, lang, ru, t, activity, trash, writing, busy, organizing, board, calendar } =
    props;
  const special = activity || trash;

  return (
    <article
      onDragOver={(e) => {
        if (
          (props.inboxInfo || organizing) &&
          !special &&
          e.dataTransfer.types.includes("Files")
        ) {
          e.preventDefault();
          props.setDragging(true);
        }
      }}
      onDragLeave={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget as Node | null))
          props.setDragging(false);
      }}
      onDrop={(e) => {
        e.preventDefault();
        props.setDragging(false);
        if (!special) props.onImportFiles(e.dataTransfer.files);
      }}
    >
      {props.dragging && (
        <div className="dropOverlay">
          {organizing
            ? lang === "en" ? "Drop files to upload to this folder" : "Отпустите файлы, чтобы загрузить в эту папку"
            : lang === "en" ? "Drop files to create a card" : "Отпустите файлы, чтобы создать карточку"}
        </div>
      )}
      <div className="scroll">
        <div className="content">
          <div className="heading tracking-tight">
            <h1>{props.title}</h1>
            {!special && !writing && (
              <button className="primary" onClick={props.onNewCard}>
                <Plus />
                {t[60]}
              </button>
            )}
          </div>
          {props.filesPage && (
            <div className="fileModes">
              <button
                disabled={writing || busy}
                aria-pressed={!organizing}
                onClick={() => props.onSwitchFiles(null)}
              >
                {ru ? "Все файлы" : "All files"}
              </button>
              <button
                disabled={writing || busy}
                aria-pressed={organizing}
                onClick={() => props.onSwitchFiles(props.container ?? "")}
              >
                <Folder />
                {ru ? "По папкам" : "By folder"}
              </button>
            </div>
          )}
          {props.filtersOpen && !writing && (
            <SearchFilterPanel
              tags={[
                ...new Set(db.items.flatMap((card) => card.tags ?? [])),
              ].sort((a, b) => a.localeCompare(b, lang))}
              lang={lang}
              filters={props.searchFilters}
              invalidRange={props.invalidRange}
              folders={[
                ["inbox", t[0]],
                ...db.folders.map(([key]): [string, string] => [
                  key,
                  props.pathLabel(key),
                ]),
              ]}
              authors={[...new Set(db.items.map((card) => card.author))]
                .sort((a, b) =>
                  props.author(a).localeCompare(props.author(b), lang),
                )
                .map((key) => [key, props.author(key)])}
              fileTypes={[
                ...new Set(
                  db.items.flatMap((card) =>
                    card.files.map((file) => fileExtension(file.name)),
                  ),
                ),
              ]
                .filter((ext) => ext && ext.length <= 60)
                .sort()
                .map((ext) => [ext, "." + ext])}
              change={(next) => {
                props.onSearchFiltersChange(next);
                props.onSelect(null);
              }}
            />
          )}
          {trash ? (
            props.trashView
          ) : !activity ? (
            <>
              {organizing ? (
                <FileFolders
                  cards={props.rows}
                  layout={props.fileLayout}
                  current={props.container ?? ""}
                  select={props.onSwitchFiles}
                  ru={ru}
                  token={props.previewToken}
                  disabled={busy || writing}
                  open={props.onSelect}
                  ask={props.onAsk}
                  moveFiles={props.onMoveFiles}
                  trashFiles={props.onTrashFiles}
                  add={props.onImportFiles}
                  configure={props.onConfigureFileLayout}
                />
              ) : board ? (
                <TaskBoard
                  layout={db.boardLayout ?? { version: 0, columns: [] }}
                  configure={props.onConfigureBoardLayout}
                  cards={props.rows}
                  ru={ru}
                  selected={props.selectedId}
                  open={props.onSelect}
                  disabled={writing || busy}
                  save={props.onCommit}
                />
              ) : calendar ? (
                <Calendar
                  lang={lang}
                  items={db.items}
                  selected={props.selectedDay}
                  select={(d) => {
                    props.onSelectDay(d);
                    props.onSelect(null);
                  }}
                />
              ) : (
                <div className="toolbar">
                  {[9, 32, 31, 33].map((n, i) => (
                    <button
                      className={props.filter === n ? "active" : ""}
                      key={n}
                      onClick={() => {
                        props.onFilterChange(n);
                        props.onSelect(null);
                      }}
                    >
                      {t[[9, 10, 3, 4][i]]}
                    </button>
                  ))}
                  <div className="actions">
                    {props.searching && !props.invalidRange && (
                      <button
                        title={
                          props.savedIndex === -1
                            ? ru
                              ? "Сохранить поиск"
                              : "Save search"
                            : props.unpinLabel
                        }
                        onClick={() => props.onSaveQuery(props.savedIndex)}
                      >
                        <Pin
                          className={props.savedIndex !== -1 ? "blue" : ""}
                        />
                      </button>
                    )}
                    {[List, LayoutGrid].map((Icon, i) => (
                      <button
                        key={i}
                        aria-label={i ? "Grid" : "List"}
                        className={props.grid === !!i ? "active" : ""}
                        onClick={() => props.onGridChange(!!i)}
                      >
                        <Icon />
                      </button>
                    ))}
                    <SelectionButton
                      lang={lang}
                      enabled={props.selection.enabled}
                      disabled={writing || busy || !props.rows.length}
                      toggle={() => {
                        if (props.selection.enabled) props.selection.clear();
                        else {
                          props.selection.enable(true);
                          props.onSelect(null);
                        }
                      }}
                    />
                  </div>
                </div>
              )}
              {props.selection.enabled && !writing && (
                <SelectionBar
                  lang={lang}
                  count={props.selection.picked.size}
                  busy={busy}
                  move={() => props.onPop({ kind: "bulkMove" })}
                  remove={props.onAskRemove}
                  clear={props.selection.clear}
                />
              )}
              {!board && !organizing && (
                <CardListView
                  groups={props.groups}
                  rowsCount={props.rows.length}
                  selectedId={props.selectedId}
                  showGrid={props.showGrid}
                  prefs={props.prefs}
                  lang={lang}
                  ru={ru}
                  t={t}
                  searching={props.searching}
                  current={props.current}
                  view={props.view}
                  filter={props.filter}
                  folderNotes={db.folderNotes?.[props.view]}
                  folderLabel={props.folderLabel}
                  showingDuplicates={props.showingDuplicates}
                  duplicates={props.duplicates}
                  hasInbox={!!props.inboxInfo}
                  writing={writing}
                  busy={busy}
                  previewToken={props.previewToken}
                  selection={props.selection}
                  drag={props.drag}
                  folderName={props.folderName}
                  date={props.date}
                  when={props.when}
                  reminderTime={props.reminderTime}
                  at={props.at}
                  onSelect={props.onSelect}
                  onCommit={(c) => void props.onCommit(c)}
                  onPop={props.onPop}
                  onEditFolder={props.onEditFolder}
                  onImportFiles={props.onImportFiles}
                />
              )}
            </>
          ) : (
            <ActivityView
              events={db.events}
              items={db.items}
              folderIndex={props.folderIndex}
              hasUndo={!!db.undo}
              live={props.live}
              lang={lang}
              ru={ru}
              t={t}
              author={props.author}
              when={props.when}
              validView={props.validView}
              onOpenDestination={props.onOpenActivityDest}
              onReviewEvent={props.onReviewEvent}
              onRecoverCopy={props.onRecoverCopy}
              onUndo={props.onUndo}
            />
          )}
        </div>
      </div>
      {!special && !calendar && !writing && (
        <QuickAddBar
          quick={props.quick}
          busy={busy}
          ru={ru}
          t={t}
          shortcuts={props.shortcuts}
          view={props.view}
          board={board}
          quickKind={props.quickKind}
          folderName={props.folderName(props.folder)}
          onQuickChange={props.onQuickChange}
          onExpand={props.onExpandQuick}
          onAttachClick={props.onQuickAttachClick}
          onPasteFiles={props.onImportFiles} onAddQuick={props.onAddQuick}
          onToggleKind={props.onToggleQuickKind}
        />
      )}
    </article>
  );
}
