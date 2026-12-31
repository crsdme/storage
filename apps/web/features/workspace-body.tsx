import { msg } from "../locales";
import React from "react";
import { Popover, PopoverContent, PopoverTrigger } from "../components/ui";
import { Folder, LayoutGrid, List, Pencil, Pin, Plus, SlidersHorizontal } from "lucide-react";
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
import { SelectionBar, type useCardSelection } from "./cards/card-selection";
import type { Confirmation } from "../components/confirm-dialog";
import type { useLibraryDrag } from "../hooks/library-drag";
import type { PopupState } from "../components/app-popup";
import { CardListView } from "./cards/card-list";
import { ListMultiView } from "./views/list-multi-view";
import { ActivityView } from "./cards/activity-view";
import type { Messages } from "../locales";
import { QuickAddBar } from "./cards/quick-add";

export function WorkspaceBody(props: {
  db: Snapshot;
  lang: Language;
  ru: boolean;
  m: Messages;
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
  filtersActive: boolean;
  onToggleFilters: (open: boolean) => void;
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
  activity: boolean; trash: boolean; focusPage: boolean;
  focusView?: React.ReactNode; trashView?: React.ReactNode;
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
  onCopyIds?: (ids: Card["id"][]) => void;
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
  const { db, lang, ru, m, activity, trash, focusPage, writing, busy, organizing, board, calendar } = props;
  const special = activity || trash || focusPage;
  const multiView = !props.searching && !board && !calendar && !organizing && !props.filesPage && (!!props.current || props.view === "inbox");
  const folderOptions: [string, string][] = [["inbox", msg(ru).inbox], ...db.folders.map(([k]): [string, string] => [k, props.pathLabel(k)])];
  const renderCardList = (asGrid: boolean, listGroups: readonly (readonly [number, Card[]])[], count: number) => (
    <CardListView
      groups={listGroups} rowsCount={count} selectedId={props.selectedId} showGrid={asGrid}
      prefs={props.prefs} lang={lang} ru={ru} m={m} searching={props.searching} current={props.current}
      view={props.view} filter={props.filter} showingDuplicates={props.showingDuplicates}
      duplicates={props.duplicates} hasInbox={!!props.inboxInfo} writing={writing} busy={busy}
      previewToken={props.previewToken} selection={props.selection} drag={props.drag}
      folderName={props.folderName} date={props.date} when={props.when} reminderTime={props.reminderTime}
      at={props.at} onSelect={props.onSelect} onCommit={(c) => void props.onCommit(c)}
      onPop={props.onPop} onImportFiles={props.onImportFiles}
    />
  );
  const [notesOpenView, setNotesOpenView] = React.useState<string | null>(null);
  const folderNotes = !props.searching && !!props.current ? db.folderNotes?.[props.view] : undefined;
  const notesExpanded = notesOpenView === props.view;
  const toolbarActions = (
    <div className="actions">
      {props.searching && !props.invalidRange && (
        <button
          title={props.savedIndex === -1 ? (msg(ru).viewsSaveSearch) : props.unpinLabel}
          onClick={() => props.onSaveQuery(props.savedIndex)}
        >
          <Pin className={props.savedIndex !== -1 ? "blue" : ""} />
        </button>
      )}
      <Popover open={props.filtersOpen && !writing} onOpenChange={props.onToggleFilters}>
        <PopoverTrigger asChild>
          <button type="button" disabled={writing} title={msg(ru).viewsFilters} className={props.filtersActive ? "active" : ""}>
            <SlidersHorizontal className={props.filtersActive ? "blue" : ""} />
          </button>
        </PopoverTrigger>
        <PopoverContent className="z-[70] w-[min(350px,92vw)] py-3 px-3.5 rounded-xl bg-popover border border-edge-strong shadow-[var(--ui-shadow)] outline-none" align="end" sideOffset={6} collisionPadding={12}>
            <SearchFilterPanel
              tags={[...new Set(db.items.flatMap((c) => c.tags ?? []))].sort((a, b) => a.localeCompare(b, lang))}
              lang={lang}
              filter={props.filter}
              onFilterChange={(next) => { props.onFilterChange(next); props.onSelect(null); }}
              filters={props.searchFilters}
              invalidRange={props.invalidRange}
              folders={[["inbox", msg(ru).viewsUnsortedInbox], ...db.folders.map(([k]): [string, string] => [k, props.pathLabel(k)])]}
              authors={[...new Set(db.items.map((c) => c.author))].sort((a, b) => props.author(a).localeCompare(props.author(b), lang)).map((k) => [k, props.author(k)])}
              fileTypes={[...new Set(db.items.flatMap((c) => c.files.map((f) => fileExtension(f.name))))].filter((ext) => ext && ext.length <= 60).sort().map((ext) => [ext, "." + ext])}
              change={(next) => { props.onSearchFiltersChange(next); props.onSelect(null); }}
            />
        </PopoverContent>
      </Popover>
      {!multiView &&
        [List, LayoutGrid].map((Icon, i) => (
          <button
            key={i}
            aria-label={i ? "Grid" : "List"}
            className={props.grid === !!i ? "active" : ""}
            onClick={() => props.onGridChange(!!i)}
          >
            <Icon />
          </button>
        ))}
    </div>
  );

  return (
    <article
      onDragOver={(e) => {
        if (
          (props.inboxInfo || organizing) &&
          !special &&
          !e.dataTransfer.types.includes("application/x-storage-entry") &&
          !e.dataTransfer.types.includes("application/x-storage-view") &&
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
        if (
          e.dataTransfer.types.includes("application/x-storage-entry") ||
          e.dataTransfer.types.includes("application/x-storage-view")
        ) {
          props.setDragging(false);
          return;
        }
        e.preventDefault();
        props.setDragging(false);
        if (!special && e.dataTransfer.files?.length)
          props.onImportFiles(e.dataTransfer.files);
      }}
    >
      {props.dragging && (
        <div className="dropOverlay absolute inset-[15px] pointer-events-none flex flex-col items-center justify-center text-center py-11 px-5 rounded-[14px] border border-dashed border-accent bg-[color-mix(in_srgb,var(--surface)_92%,var(--blue))] z-[3]">
          {organizing ? m.dropUploadFolder : m.dropCreateCard}
        </div>
      )}
      <div className="scroll scroll-pt-16 [scrollbar-gutter:stable]">
        <div className="content has-[.month]:w-[94%] has-[.month]:max-w-[1180px]">
          <div className="heading tracking-tight [&_h1]:[overflow-wrap:anywhere] [&_.primary]:py-[5px] [&_.primary]:px-[11px] [&_.primary]:rounded-[var(--radius)] [&_.primary]:shrink-0">
            <h1>{props.title}</h1>
            {!special && (
              <button className="primary" disabled={writing} onClick={props.onNewCard}>
                <Plus />
                {m.newButton}
              </button>
            )}
          </div>
          {folderNotes && (
            <div className="group/notes flex items-start gap-1.5 mt-1.5 mb-0.5">
              <button type="button" className="listNotesToggle flex-1 min-w-0 min-h-6 py-[3px] px-1.5 -ml-1.5 justify-start text-left text-muted text-[13px] leading-[1.45] rounded-md border-0 hover:bg-hover hover:text-fg" aria-expanded={notesExpanded} onClick={() => setNotesOpenView(notesExpanded ? null : props.view)}>
                <span className={notesExpanded ? "block text-fg-soft whitespace-pre-wrap [overflow-wrap:anywhere]" : "line-clamp-1 whitespace-pre-wrap [overflow-wrap:anywhere]"}>{folderNotes}</span>
              </button>
              <button type="button" className={"flex-none w-6 h-6 min-w-6 min-h-6 p-0 justify-center text-muted transition-opacity duration-140 focus-visible:opacity-100 group-hover/notes:opacity-100 " + (notesExpanded ? "opacity-100" : "opacity-0")} disabled={writing || busy} title={props.folderLabel} onClick={() => props.onEditFolder(props.view)}>
                <Pencil />
              </button>
            </div>
          )}
          {props.filesPage && (
            <div className="fileModes sticky top-0 z-[6] bg-bg flex items-center gap-1.5 flex-wrap pt-2 mt-2.5 mb-2.5 pb-2.5 border-b border-edge [&>button]:gap-1.5 [&>button]:text-[13px] [&_[aria-pressed='true']]:text-fg [&_[aria-pressed='true']]:bg-active [&_.actions]:ml-auto [&_.actions]:flex [&_.actions]:items-center [&_.actions]:gap-[3px] [&_.actions_button]:p-1.5">
              <button disabled={writing || busy} aria-pressed={!organizing} onClick={() => props.onSwitchFiles(null)}>{msg(ru).viewsAllFiles}</button>
              <button disabled={writing || busy} aria-pressed={organizing} onClick={() => props.onSwitchFiles(props.container ?? "")}><Folder />{msg(ru).viewsByFolder}</button>
              {!organizing && toolbarActions}
            </div>
          )}
          {trash ? props.trashView : focusPage ? props.focusView : !activity ? (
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
                  dayTarget={props.drag.dayTarget}
                  select={(d) => {
                    props.onSelectDay(d);
                    props.onSelect(null);
                  }}
                />
              ) : !props.filesPage && !multiView ? (
                <div className="toolbar sticky top-0 z-[6] bg-bg pt-2 mt-4 max-[1120px]:flex-wrap [&>button:not(.active)]:text-muted [&>button[aria-pressed='true']]:text-[#a8c1ff]">
                  {[9, 32, 31, 33].map((n, i) => (
                    <button
                      className={props.filter === n ? "active" : ""}
                      key={n}
                      onClick={() => {
                        props.onFilterChange(n);
                        props.onSelect(null);
                      }}
                    >
                      {[m.all, m.notes, m.tasks, m.files][i]}
                    </button>
                  ))}
                  {toolbarActions}
                </div>
              ) : null}
              {props.selection.enabled && !writing && (
                <SelectionBar
                  lang={lang}
                  count={props.selection.picked.size}
                  busy={busy}
                  copyIds={props.onCopyIds ? () => props.onCopyIds!([...props.selection.picked.keys()]) : undefined}
                  move={() => props.onPop({ kind: "bulkMove" })}
                  remove={props.onAskRemove}
                  clear={props.selection.clear}
                />
              )}
              {multiView ? (
                <ListMultiView
                  folderKey={props.view}
                  rows={props.rows}
                  allCards={db.items}
                  lang={lang}
                  selectedId={props.selectedId}
                  selectedDay={props.selectedDay}
                  doneTitle={m.done}
                  folderOptions={folderOptions}
                  dayTarget={props.drag.dayTarget}
                  rightActions={toolbarActions}
                  onSelect={props.onSelect}
                  onSelectDay={props.onSelectDay}
                  onCommit={(c) => void props.onCommit(c)}
                  onNewCard={props.onNewCard}
                  renderList={(asGrid, filtered) => {
                    const useCustom = filtered.length !== props.rows.length || filtered.some((c, i) => c.id !== props.rows[i]?.id);
                    const g = useCustom ? ([[11, filtered.filter((x) => x.pin)], [filtered.some((x) => x.pin) ? 12 : 59, filtered.filter((x) => !x.pin)]] as const) : props.groups;
                    return renderCardList(asGrid, g, filtered.length);
                  }}
                />
              ) : !board && !organizing ? (
                renderCardList(props.showGrid, props.groups, props.rows.length)
              ) : null}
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
              m={m}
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
      {!special && !calendar && (
        <QuickAddBar
          quick={props.quick}
          busy={busy}
          ru={ru}
          m={m}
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
