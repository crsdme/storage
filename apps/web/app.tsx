import React, { useEffect, useLayoutEffect, useRef, useState as use } from "react";
import { createRoot } from "react-dom/client";
import {
  CalendarDays,
  Columns3,
  Copy,
  History,
  Images,
  Inbox,
  SquareCheckBig,
  Star,
  Sun,
} from "lucide-react";
import type {
  Card,
  Language,
  Preferences,
  Search as SavedSearch,
  Snapshot,
} from "../../packages/contracts";
import { sidebarViews } from "../../packages/contracts";
import {
  hasSearchFilters,
  sameSearchFilters,
  type SearchFilters,
} from "../../packages/contracts/search";
import { defaults as defaultShortcuts } from "../../packages/contracts/shortcuts";
import "./style.css";
import "./workspace.css";
import {
  api,
  emptyDraft,
  live,
  openDemoDb,
  previewToken,
  token,
  uid,
} from "./lib/api";
import { useLibrarySync } from "./hooks/use-library-sync";
import { useDerivedView } from "./hooks/use-derived-view";
import { useFolderActions } from "./hooks/use-folder-actions";
import { useCardMutations } from "./hooks/use-card-mutations";
import { useBulkActions } from "./hooks/use-bulk-actions";
import { useAppShortcuts } from "./hooks/use-app-shortcuts";
import { useDesktop } from "./components/desktop";
import { useLibraryDrag } from "./hooks/library-drag";
import { useCardSelection } from "./features/cards/card-selection";
import { loadShortcuts } from "./components/shortcuts";
import { day, seed, words } from "./lib/data";
import { SidebarNav } from "./components/sidebar-nav";
import { WorkspaceHeader } from "./components/workspace-header";
import { WorkspaceBody } from "./features/workspace-body";
import { AppModals } from "./features/app-modals";
import { CardMark, CardStar } from "./features/cards/card-list";
import { CardSteps } from "./components/card-steps";
import { CardDetails } from "./features/cards/card-details";
import { CardAttachments } from "./features/cards/card-attachments";
import { CardLinks } from "./features/cards/card-links";
import { SimilarCards } from "./features/cards/similar-cards";
import { AppPopup, type FolderTarget, type PopupState } from "./components/app-popup";
import type { Confirmation } from "./components/confirm-dialog";
import type { SettingsPage } from "./features/settings/settings-panel";

const icons = [
  Inbox,
  Sun,
  Star,
  SquareCheckBig,
  Columns3,
  CalendarDays,
  Images,
  Copy,
  History,
];
const views = sidebarViews;

if (window.storageDesktop) document.documentElement.classList.add("desktop");
const root = createRoot(document.getElementById("root")!);
if (live) {
  sessionStorage.token = token;
  history.replaceState(null, "", "/");
  api("sync", {})
    .then((data) => root.render(<App initial={data} />))
    .catch(() => root.render("Open Storage again from the Windows shortcut."));
} else {
  openDemoDb(
    (saved) => root.render(<App initial={saved || seed()} />),
    () => root.render("Please allow local browser storage."),
  );
}

function App({ initial }: { initial: Snapshot }) {
  const desktop = useDesktop();
  const [prefs, setPrefs] = use<Preferences>(() => ({
    compact: false,
    counts: true,
    notifications: true,
    privateAlerts: false,
    wide: false,
    graphite: false,
    motionless: false,
    ...(live
      ? initial.preferences
      : JSON.parse(localStorage.storagePrefs || "{}")),
  }));
  const start = live
    ? (views.find((key) => !prefs[`hide:${key}`]) ?? "inbox")
    : "studio";
  const [lang, language] = use<Language>(
    initial.language || (localStorage.language === "ru" ? "ru" : "en"),
  );
  const [error, E] = use("");
  const t = words[lang];
  const { db, indexRev, inboxInfo, deliveryError, applyRemote, change, save } =
    useLibrarySync(initial, lang, t[57], E);

  const [popup, pop] = use<PopupState>(null);
  const [folderDeletion, setFolderDeletion] = use<FolderTarget | null>(null);
  const [reviewSeq, reviewEvent] = use<number | null>(null);
  const [trashOpen, showTrash] = use(false);
  const [confirmation, ask] = use<Confirmation | null>(null);
  const [missingDestination, setMissingDestination] = use(false);
  const [original, setOriginal] = use<Snapshot["folders"][number] | null>(null);
  const [originalNotes, setOriginalNotes] = use("");
  const [settingsPage, choosePage] = use<SettingsPage>("general");
  const [shortcuts, setShortcuts] = use(() =>
    live ? (initial.shortcuts ?? defaultShortcuts) : loadShortcuts(),
  );
  const [searches, saveSearches] = use<SavedSearch[]>(
    () => initial.searches || JSON.parse(localStorage.savedSearches || "[]"),
  );
  const [now, updateNow] = use(Date.now);
  const [selectedDay, selectDay] = use(() => day());
  const [today, refreshDate] = use(() => day());
  const [view, V] = use<string>(start);
  const [id, I] = use<Card["id"] | null>(live ? null : 1);
  const [q, Q] = use("");
  const [searchFilters, setSearchFilters] = use<SearchFilters>({});
  const [filtersOpen, setFiltersOpen] = use(false);
  const [filter, F] = use(9);
  const [modal, M] = use("");
  const [draft, D] = use<Card & { parent?: string }>(emptyDraft());
  const [collapsed, C] = use<string[]>([]);
  const [side, S] = use(innerWidth > 960);
  const [grid, G] = use(false);
  const [nav, N] = use({ stack: [start], pos: 0 });
  const [quick, setQuick] = use("");
  const [quickId, setQuickId] = use<Card["id"] | null>(null);
  const [busy, B] = use(false);
  const [fileFolder, chooseFileFolder] = use<string | null>(null);
  const [dragging, setDragging] = use(false);
  const [overrideKind, setOverrideKind] = use<number | null>(null);
  const input = useRef<HTMLInputElement>(null);
  const chooser = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const t1 = setInterval(() => refreshDate(day()), 30000);
    const t2 = setInterval(() => updateNow(Date.now()), 15000);
    return () => {
      clearInterval(t1);
      clearInterval(t2);
    };
  }, []);
  useEffect(() => {
    window.storageDesktop?.setDirty(
      modal === "edit" || modal === "folder" || !!quick.trim(),
    );
  }, [modal, quick]);
  useEffect(() => {
    if (!live) localStorage.storagePrefs = JSON.stringify(prefs);
  }, [prefs]);
  useEffect(() => {
    document.documentElement.lang = lang;
    window.storageDesktop?.setLocale(lang);
    localStorage.language = lang;
  }, [lang]);
  useEffect(() => setOverrideKind(null), [view, filter]);

  const derived = useDerivedView({
    db,
    indexRev,
    lang,
    t,
    view,
    q,
    searchFilters,
    filter,
    selectedDay,
    today,
    now,
    onError: E,
  });
  const {
    ru,
    folderIndex,
    validView,
    validDestination,
    labels,
    name,
    pathTo,
    pathLabel,
    query,
    filtersActive,
    searching,
    invalidRange,
    searchKey,
    current,
    title,
    folder,
    calendar,
    board,
    filesPage,
    activity,
    matches,
    rows,
    groups,
    alarms,
    past,
    upcoming,
    searchLabel,
  } = derived;

  const { folders, items } = db;
  const favorites = db.favoriteFolders ?? [];
  const selected = items.find((x) => x.id === id);
  const writing = modal === "edit" || modal === "folder";
  const organizing = filesPage && fileFolder !== null;
  const fileLayout = db.fileLayout ?? { version: 0, folders: [] };
  const container =
    organizing && fileLayout.folders.some((f) => f.id === fileFolder)
      ? fileFolder
      : undefined;
  const selection = useCardSelection(
    groups.flatMap(([, cards]) => cards),
    db.rev ?? 0,
    JSON.stringify([view, searchKey, calendar ? selectedDay : null]),
  );
  const previousFolders = useRef(folderIndex);

  const reveal = (key?: string) => {
    const p = pathTo(key);
    C((old) => old.filter((k) => !p.includes(k)));
  };
  function go(k: string, pos?: number) {
    selection.clear();
    if (pos == null && k !== view)
      N({ stack: [...nav.stack.slice(0, nav.pos + 1), k], pos: nav.pos + 1 });
    else if (pos != null)
      N({ stack: nav.stack.map((key, i) => (i === pos ? k : key)), pos });
    V(k);
    I(null);
    Q("");
    setSearchFilters({});
    setFiltersOpen(false);
    F(9);
    G(k === "files");
    if (innerWidth <= 960) S(false);
  }
  useLayoutEffect(() => {
    const previous = previousFolders.current;
    previousFolders.current = folderIndex;
    if (!validView(view)) {
      let parent = previous.get(view)?.[2];
      while (parent && !folderIndex.has(parent))
        parent = previous.get(parent)?.[2];
      reveal(parent);
      go(parent ?? "inbox", nav.pos);
    }
    if (modal === "edit" && !validDestination(draft.folder)) {
      D({ ...draft, folder: "inbox" });
      setMissingDestination(true);
    }
    if (popup?.kind === "folder" && !folderIndex.has(popup.row[0])) pop(null);
  });

  const folderActions = useFolderActions({
    db,
    ru,
    t,
    busy,
    writing,
    originalNotes,
    folderDeletion,
    folderIndex,
    favorites,
    pathTo,
    pathLabel,
    reveal,
    go,
    applyRemote,
    change,
    save,
    setBusy: B,
    setError: E,
    setFolderDeletion,
  });
  const mutations = useCardMutations({
    db,
    lang,
    ru,
    t,
    busy,
    modal,
    draft,
    original,
    inboxInfo,
    container,
    quickId,
    calendar,
    organizing,
    searching,
    view,
    validDestination,
    matches,
    reveal,
    go,
    saveFolder: folderActions.saveFolder,
    applyRemote,
    change,
    save,
    setBusy: B,
    setError: E,
    setModal: M,
    setSelectedId: I,
    setFilter: F,
    setDraft: D,
    setQuick,
    setQuickId,
    showTrash,
  });
  const bulk = useBulkActions({
    db,
    ru,
    t,
    busy,
    selection,
    validDestination,
    reveal,
    go,
    applyRemote,
    change,
    save,
    setBusy: B,
    setError: E,
    setSelectedId: I,
    ask,
  });

  const defaultKind =
    view === "tasks" || view === "today" || calendar || board
      ? 31
      : view === "files"
        ? 33
        : filter === 9
          ? 32
          : filter;
  const quickKind = overrideKind ?? defaultKind;
  function freshCard(): Card {
    const hidden = db.boardLayout?.hidden ?? [];
    const firstCustom = db.boardLayout?.columns[0]?.id;
    return {
      ...(board &&
        hidden.includes("todo") &&
        (!hidden.includes("doing") || firstCustom) && {
          inProgress: true,
          boardColumn: hidden.includes("doing") ? firstCustom : undefined,
        }),
      id: uid(),
      name: "",
      body: "",
      author: "You",
      folder,
      type: defaultKind,
      due: calendar ? selectedDay : view === "today" ? day() : "",
      star: view === "stars",
      files: [],
    };
  }
  function edit(x?: Card) {
    if (writing) return;
    setMissingDestination(false);
    D(x || freshCard());
    M("edit");
  }
  function folderEditor(key?: string, parent?: string) {
    if (writing) return;
    const row = folders.find((f) => f[0] === key);
    setOriginal(row ?? null);
    const notes = row ? (db.folderNotes?.[row[0]] ?? "") : "";
    setOriginalNotes(notes);
    D({
      ...emptyDraft(),
      body: notes,
      name: row?.[1] ?? "",
      parent: row?.[2] ?? parent ?? "",
    });
    M("folder");
  }
  function expandQuick() {
    const card = { ...freshCard(), type: quickKind, name: quick.trim() };
    setQuickId(card.id);
    edit(card);
  }
  async function addQuick() {
    if (busy) return;
    if (!quick.trim() || quickKind === 33) return expandQuick();
    const card = { ...freshCard(), type: quickKind, name: quick.trim() };
    B(true);
    try {
      if (await mutations.commit(card)) {
        setQuick("");
        if (searching || !matches(card, view)) go(card.folder);
        else if (filter !== 9 && filter !== card.type) F(9);
        I(card.id);
      }
    } finally {
      B(false);
    }
  }
  function importFiles(list: FileList | null, target = folder) {
    if ((!inboxInfo && !organizing) || !list?.length) return;
    if (writing) {
      if (modal === "edit") void mutations.attach(list);
      return;
    }
    edit({
      id: uid(),
      name: list[0].name,
      folder: target,
      type: 33,
      author: "You",
      files: [],
      body: "",
      due: "",
    });
    void mutations.attach(list);
  }

  useAppShortcuts({
    blocked: !!(
      popup ||
      folderDeletion ||
      reviewSeq !== null ||
      trashOpen ||
      confirmation
    ),
    modal,
    busy,
    side,
    shortcuts,
    selectionEnabled: selection.enabled,
    filtersOpen,
    searching,
    onCloseModal: () => M(""),
    onOpenSettings: () => {
      choosePage("general");
      M("settings");
    },
    onOpenCommands: () => pop({ kind: "commands" }),
    onNewCard: () => edit(),
    onFocusSearch: () => {
      S(true);
      setTimeout(() => input.current?.focus(), 30);
    },
    onToggleSidebar: () => S(!side),
    onClearSelection: selection.clear,
    onCloseFilters: () => setFiltersOpen(false),
    onClearSearch: () => {
      Q("");
      setSearchFilters({});
    },
    onClearSelected: () => I(null),
  });

  const drag = useLibraryDrag({
    disabled: !!modal || busy,
    pathTo,
    moveCard: mutations.moveCard,
    moveFolder: (row, parent) => folderActions.saveFolder(row, row[1], parent),
    importFiles: inboxInfo ? importFiles : undefined,
  });

  const savedIndex = searches.findIndex(
    (s) =>
      s.query === query &&
      s.filter === filter &&
      s.grid === grid &&
      sameSearchFilters(s.filters, searchFilters),
  );
  async function saveQuery(index: number) {
    const next =
      index === -1
        ? [
            ...searches,
            {
              query,
              filter,
              grid,
              filters: filtersActive ? searchFilters : undefined,
            },
          ]
        : searches.filter((_, i) => i !== index);
    if (live && !(await change("searches", { searches: next }))) return;
    if (!live) localStorage.savedSearches = JSON.stringify(next);
    saveSearches(next);
  }
  function openSavedSearch(search: SavedSearch) {
    Q(search.query);
    F(search.filter);
    G(search.grid);
    setSearchFilters(search.filters ?? {});
    setFiltersOpen(hasSearchFilters(search.filters));
    I(null);
    if (innerWidth <= 960) S(false);
  }
  async function togglePref(key: keyof Preferences) {
    const value = !prefs[key];
    if (live && !(await change("preference", { key, value }))) return;
    setPrefs((p) => ({ ...p, [key]: value }));
  }
  function at(event: React.MouseEvent) {
    event.preventDefault();
    const box = event.currentTarget.getBoundingClientRect();
    return event.type === "contextmenu" && event.clientX
      ? { left: event.clientX, top: event.clientY }
      : { left: box.left, top: box.bottom + 4 };
  }
  const uiLabels = {
    more: ru ? "Другие действия" : "More actions",
    folder: ru ? "Изменить папку" : "Edit folder",
    removeFav: ru ? "Убрать из избранного" : "Remove from favorites",
    palette: ru ? "Команды и переходы" : "Commands and navigation",
    move: ru ? "Переместить в папку" : "Move to folder",
    filter: ru ? "Фильтры поиска" : "Search filters",
    saved: ru ? "Сохранённый поиск" : "Saved searches",
    unpin: ru ? "Убрать поиск" : "Remove saved search",
    reminder: ru ? "Напоминания" : "Reminders",
  };
  const openRelated = (match: Card) => {
    reveal(match.folder);
    go(match.folder);
    I(match.id);
  };

  return (
    <main
      style={
        {
          "--menu-width": desktop.widths.left
            ? desktop.widths.left + "px"
            : undefined,
          "--details-width": desktop.widths.right
            ? desktop.widths.right + "px"
            : undefined,
        } as React.CSSProperties
      }
      className={[
        prefs.compact ? "compact" : "",
        prefs.wide ? "wide" : "",
        prefs.graphite ? "graphite" : "",
        prefs.motionless ? "motionless" : "",
      ].join(" ")}
    >
      <SidebarNav
        hidden={!side || modal === "settings"}
        desktop={desktop}
        ru={ru}
        lang={lang}
        t={t}
        q={q}
        inputRef={input}
        shortcuts={shortcuts}
        writing={writing}
        busy={busy}
        views={views}
        icons={icons}
        labels={labels}
        prefs={prefs}
        view={view}
        searching={searching}
        items={items}
        matches={matches}
        searches={searches}
        savedLabel={uiLabels.saved}
        savedIndex={savedIndex}
        unpinLabel={uiLabels.unpin}
        favorites={favorites}
        folders={folders}
        collapsed={collapsed}
        moreLabel={uiLabels.more}
        drag={drag}
        searchLabel={searchLabel}
        pathLabel={pathLabel}
        onCloseSidebar={() => S(false)}
        onSearchChange={(value) => {
          Q(value);
          I(null);
          F(9);
        }}
        onClearSearch={() => Q("")}
        onNewCard={() => edit()}
        onGo={go}
        onOpenTrash={() => showTrash(true)}
        onOpenSavedSearch={openSavedSearch}
        onRemoveSavedSearch={saveQuery}
        onOpenFavorite={(key) => {
          reveal(key);
          go(key);
        }}
        onOpenFolderMenu={(key, e) =>
          pop({
            kind: "folder",
            row: folderIndex.get(key)!,
            path: pathLabel(key),
            point: at(e),
          })
        }
        onCreateFolder={() => folderEditor()}
        onToggleFolder={(key) =>
          C((old) =>
            old.includes(key)
              ? old.filter((item) => item !== key)
              : [...old, key],
          )
        }
        onOpenSettings={() => {
          choosePage("general");
          M("settings");
        }}
      />
      <div className="workspace" hidden={modal === "settings"}>
        <WorkspaceHeader
          side={side}
          t={t}
          crumb={name(current?.[2]) || "Storage"}
          title={title}
          writing={writing}
          filtersOpen={filtersOpen}
          filtersActive={filtersActive}
          filterLabel={uiLabels.filter}
          paletteLabel={uiLabels.palette}
          reminderLabel={uiLabels.reminder}
          shortcuts={shortcuts}
          pastCount={past.length}
          activity={activity}
          modal={modal}
          hasSelected={!!selected}
          hasRows={!!rows.length}
          nav={nav}
          view={view}
          validView={validView}
          onShowSidebar={() => S(true)}
          onGo={go}
          onToggleFilters={() => setFiltersOpen((o) => !o)}
          onOpenCommands={() => pop({ kind: "commands" })}
          onOpenAlarms={() => {
            updateNow(Date.now());
            M("alarms");
          }}
          onToggleDetails={() => I(selected ? null : rows[0]?.id)}
        />
        <div className="body">
          <WorkspaceBody
            db={db}
            lang={lang}
            ru={ru}
            t={t}
            live={live}
            title={title}
            view={view}
            folder={folder}
            current={current}
            selectedId={id}
            filter={filter}
            grid={grid}
            showGrid={grid && !activity}
            prefs={prefs}
            searching={searching}
            filtersOpen={filtersOpen}
            searchFilters={searchFilters}
            invalidRange={invalidRange}
            savedIndex={savedIndex}
            unpinLabel={uiLabels.unpin}
            folderLabel={uiLabels.folder}
            filesPage={filesPage}
            organizing={organizing}
            container={container}
            fileLayout={fileLayout}
            board={board}
            calendar={calendar}
            selectedDay={selectedDay}
            activity={activity}
            showingDuplicates={derived.showingDuplicates}
            duplicates={derived.duplicates}
            rows={rows}
            groups={groups}
            folderIndex={folderIndex}
            inboxInfo={inboxInfo}
            dragging={dragging}
            writing={writing}
            busy={busy}
            quick={quick}
            quickKind={quickKind}
            shortcuts={shortcuts}
            previewToken={previewToken}
            selection={selection}
            drag={drag}
            author={derived.author}
            folderName={name}
            pathLabel={pathLabel}
            date={derived.date}
            when={derived.when}
            reminderTime={derived.reminderTime}
            validView={validView}
            at={at}
            setDragging={setDragging}
            onImportFiles={(list) => importFiles(list)}
            onNewCard={() => edit()}
            onSwitchFiles={(key) => {
              selection.clear();
              I(null);
              F(9);
              chooseFileFolder(key);
            }}
            onSearchFiltersChange={setSearchFilters}
            onSelect={I}
            onAsk={ask}
            onCommit={mutations.commit}
            onConfigureFileLayout={async (layout) => {
              if (live) applyRemote(await api("fileLayout", layout));
              else if (
                !(await save(
                  {
                    ...db,
                    fileLayout: { ...layout, version: layout.version + 1 },
                  },
                  true,
                ))
              )
                throw Error(t[57]);
            }}
            onConfigureBoardLayout={async (layout) => {
              if (live) applyRemote(await api("boardLayout", layout));
              else if (
                !(await save(
                  {
                    ...db,
                    boardLayout: { ...layout, version: layout.version + 1 },
                  },
                  true,
                ))
              )
                throw Error(t[57]);
            }}
            onSelectDay={selectDay}
            onFilterChange={F}
            onSaveQuery={saveQuery}
            onGridChange={G}
            onPop={pop}
            onAskRemove={() => bulk.askRemove()}
            onEditFolder={(key) => folderEditor(key)}
            onOpenActivityDest={(dest, cardId) => {
              reveal(dest);
              go(dest);
              if (cardId) I(cardId);
            }}
            onReviewEvent={reviewEvent}
            onRecoverCopy={async (seq) => {
              try {
                const old = await api("previous", { seq });
                edit({ ...old, id: uid(), time: undefined, author: "You" });
              } catch (e) {
                E(e.message);
              }
            }}
            onUndo={mutations.undo}
            onQuickChange={setQuick}
            onExpandQuick={expandQuick}
            onQuickAttachClick={() => {
              expandQuick();
              setTimeout(() => chooser.current?.click(), 30);
            }}
            onAddQuick={() => void addQuick()}
            onToggleQuickKind={() => setOverrideKind(quickKind === 31 ? 32 : 31)}
          />
          {selected && !activity && !modal && (
            <CardDetails
              onTag={(tag) =>
                openSavedSearch({
                  query: "",
                  filter: 9,
                  grid: false,
                  filters: { tag },
                })
              }
              card={selected}
              desktop={desktop}
              lang={lang}
              folder={name(selected.folder)}
              modified={derived.when(selected.time)}
              reminderTime={derived.reminderTime}
              mark={
                <CardMark
                  card={selected}
                  doneTitle={t[55]}
                  onToggleDone={() =>
                    void mutations.commit({ ...selected, done: !selected.done })
                  }
                />
              }
              star={
                <CardStar
                  card={selected}
                  starTitle={t[2]}
                  onToggleStar={() =>
                    void mutations.commit({ ...selected, star: !selected.star })
                  }
                />
              }
              steps={
                <CardSteps
                  item={selected}
                  editing={false}
                  ru={ru}
                  removeLabel={t[42]}
                  onUpdate={(steps) =>
                    void mutations.commit({ ...selected, steps })
                  }
                />
              }
              links={
                <CardLinks
                  card={selected}
                  cards={items}
                  ru={ru}
                  pathLabel={pathLabel}
                  open={openRelated}
                />
              }
              similar={
                <SimilarCards
                  card={selected}
                  cards={items}
                  lang={lang}
                  pathLabel={pathLabel}
                  open={openRelated}
                />
              }
              attachments={
                <CardAttachments
                  files={selected.files}
                  lang={lang}
                  token={previewToken}
                  download={mutations.downloadAttachment}
                />
              }
              onPin={() =>
                void mutations.commit({ ...selected, pin: !selected.pin })
              }
              onClose={() => I(null)}
              onEdit={() => edit(selected)}
              moreLabel={uiLabels.more}
              onMore={(e) =>
                pop({ kind: "card", key: selected.id, point: at(e) })
              }
            />
          )}
        </div>
      </div>
      {popup && !writing && (
        <AppPopup
          popup={popup}
          ru={ru}
          t={t}
          moreLabel={uiLabels.more}
          paletteLabel={uiLabels.palette}
          filterLabel={uiLabels.filter}
          savedLabel={uiLabels.saved}
          moveLabel={uiLabels.move}
          folderLabel={uiLabels.folder}
          removeFavorite={uiLabels.removeFav}
          shortcuts={shortcuts}
          searches={searches}
          views={views}
          icons={icons}
          labels={labels}
          folders={folders}
          folderIndex={folderIndex}
          favorites={favorites}
          items={items}
          pickedCards={[...selection.picked.values()]}
          side={side}
          searchLabel={searchLabel}
          pathLabel={pathLabel}
          reveal={reveal}
          go={go}
          edit={edit}
          folderEditor={folderEditor}
          focusSearch={() => {
            S(true);
            setTimeout(() => input.current?.focus(), 30);
          }}
          openFilters={() => setFiltersOpen(true)}
          toggleSidebar={() => S(!side)}
          openSettings={(page) => {
            choosePage(page);
            M("settings");
          }}
          openSavedSearch={openSavedSearch}
          openTrash={() => showTrash(true)}
          selectCard={(cardId) => I(cardId)}
          moveSelected={bulk.moveSelected}
          askRemove={bulk.askRemove}
          toggleFavorite={folderActions.toggleFavorite}
          setFolderDeletion={setFolderDeletion}
          moveCard={mutations.moveCard}
          commit={mutations.commit}
          pop={pop}
          onError={E}
          onQuickSearch={(term) => {
            Q(term);
            F(9);
            I(null);
          }}
        />
      )}
      <AppModals
        db={db}
        lang={lang}
        ru={ru}
        t={t}
        modal={modal}
        busy={busy}
        confirmation={confirmation}
        trashOpen={trashOpen}
        reviewSeq={reviewSeq}
        folderDeletion={folderDeletion}
        folderDeletionIssue={folderActions.folderDeletionIssue}
        settingsPage={settingsPage}
        prefs={prefs}
        desktop={desktop}
        inboxInfo={inboxInfo}
        deliveryError={deliveryError ?? undefined}
        shortcuts={shortcuts}
        labels={labels}
        folderLabel={uiLabels.folder}
        reminderLabel={uiLabels.reminder}
        paletteLabel={uiLabels.palette}
        alarms={alarms}
        past={past}
        upcoming={upcoming}
        draft={draft}
        missingDestination={missingDestination}
        original={original}
        chooser={chooser}
        validDestination={validDestination}
        pathTo={pathTo}
        pathLabel={pathLabel}
        folderName={name}
        reminderTime={derived.reminderTime}
        ask={ask}
        showTrash={showTrash}
        reviewEvent={reviewEvent}
        setFolderDeletion={setFolderDeletion}
        setModal={M}
        setSelectedId={I}
        setShortcuts={setShortcuts}
        setLanguage={language}
        setError={E}
        setDraft={D}
        setMissingDestination={setMissingDestination}
        choosePage={choosePage}
        togglePref={togglePref}
        selectDay={selectDay}
        go={go}
        resetNav={() => N({ stack: ["studio"], pos: 0 })}
        edit={edit}
        applyRemote={applyRemote}
        change={change}
        save={save}
        restoreCard={mutations.restoreCard}
        deleteFolder={folderActions.deleteFolder}
        commit={mutations.commit}
        attach={mutations.attach}
        submit={mutations.submit}
        downloadAttachment={mutations.downloadAttachment}
      />
      {error && (
        <button className="error" onClick={() => E("")}>
          {error}
        </button>
      )}
    </main>
  );
}
