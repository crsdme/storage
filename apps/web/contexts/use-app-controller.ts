import type React from "react";
import { useEffect, useLayoutEffect, useRef, useState as use } from "react";
import type { Card, Folder, Language, Preferences, Search as SavedSearch, Snapshot } from "../../../packages/contracts";
import { sidebarViews } from "../../../packages/contracts";
import {
  hasSearchFilters,
  sameSearchFilters,
  type SearchFilters,
} from "../../../packages/contracts/search";
import { defaults as defaultShortcuts } from "../../../packages/contracts/shortcuts";
import { emptyDraft, live } from "../lib/api";
import { day, words } from "../lib/data";
import { getMessages } from "../locales";
import { useLibrarySync } from "../hooks/use-library-sync";
import { useDerivedView } from "../hooks/use-derived-view";
import { useFolderActions } from "../hooks/use-folder-actions";
import { useCardMutations } from "../hooks/use-card-mutations";
import { useBulkActions } from "../hooks/use-bulk-actions";
import { useQuickCapture } from "../hooks/use-quick-capture";
import { useAppShortcuts } from "../hooks/use-app-shortcuts";
import { useLibraryDrag } from "../hooks/library-drag";
import { useOrderActions } from "../hooks/use-order-actions";
import { usePersistedUi } from "../hooks/use-persisted-ui";
import { useFocusTimer } from "../hooks/use-focus-timer";
import { useRecentAndScroll } from "../hooks/use-recent-and-scroll";
import { createCopyActions } from "../lib/clipboard";
import { useDesktop } from "../components/desktop";
import { loadShortcuts } from "../components/shortcuts";
import { useCardSelection } from "../features/cards/card-selection";
import type { FolderTarget, PopupState } from "../components/app-popup";
import { useToast } from "../components/toast";
import type { Confirmation } from "../components/confirm-dialog";
import type { SettingsPage } from "../features/settings/settings-panel";

export function useAppController(initial: Snapshot) {
  const desktop = useDesktop();
  const [prefs, setPrefs] = use<Preferences>(() => ({
    compact: false,
    counts: true,
    folderTaskBadges: true,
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
    ? (sidebarViews.find((key) => !prefs[`hide:${key}`]) ?? "inbox")
    : "studio";
  const [lang, setLang] = use<Language>(
    initial.language || (localStorage.language === "ru" ? "ru" : "en"),
  );
  const [error, setErrorState] = use("");
  const { toast, showToast, dismissToast } = useToast();
  const setError = (msg: string) => {
    setErrorState(msg);
    if (msg) showToast(msg, undefined, undefined, undefined, "error");
  };
  const t = words[lang];
  const m = getMessages(lang);
  const sync = useLibrarySync(initial, lang, m.saveFailed, setError);
  const { db, indexRev, inboxInfo, deliveryError, applyRemote, change, save } =
    sync;

  const [popup, pop] = use<PopupState>(null);
  const [folderDeletion, setFolderDeletion] = use<FolderTarget | null>(null);
  const [reviewSeq, reviewEvent] = use<number | null>(null);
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
  const ui = usePersistedUi(start, live);
  const { view, setView, fileFolder, chooseFileFolder, collapsed, setCollapsed, viewOrder, setViewOrder, grid, setGrid, filter, setFilter } = ui;
  const [selectedId, setSelectedId] = use<Card["id"] | null>(live ? null : 1);
  const [q, setQ] = use("");
  const [searchFilters, setSearchFilters] = use<SearchFilters>({});
  const [filtersOpen, setFiltersOpen] = use(false);
  const [modal, setModal] = use("");
  const [draft, setDraft] = use<Card & { parent?: string }>(emptyDraft());
  const [side, setSide] = use(innerWidth > 960);
  const [nav, setNav] = use({ stack: [ui.initialView], pos: 0 });
  const [quick, setQuick] = use("");
  const [quickId, setQuickId] = use<Card["id"] | null>(null);
  const [tasksMode, setTasksMode] = use<"all" | "unsorted">("all");
  const [busy, setBusy] = use(false);
  const [dragging, setDragging] = use(false);
  const [overrideKind, setOverrideKind] = use<number | null>(null);
  const input = useRef<HTMLInputElement>(null);
  const chooser = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const syncClock = () => {
      if (document.hidden) return;
      refreshDate(day());
      updateNow(Date.now());
    };
    const t1 = setInterval(() => !document.hidden && refreshDate(day()), 30000);
    const t2 = setInterval(() => !document.hidden && updateNow(Date.now()), 15000);
    document.addEventListener("visibilitychange", syncClock);
    return () => {
      clearInterval(t1);
      clearInterval(t2);
      document.removeEventListener("visibilitychange", syncClock);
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
    tasksMode,
    onError: setError,
  });

  const favorites = db.favoriteFolders ?? [];
  const selected = db.items.find((x) => x.id === selectedId);
  const writing = modal === "edit" || modal === "folder";
  const organizing = derived.filesPage && fileFolder !== null;
  const fileLayout = db.fileLayout ?? { version: 0, folders: [] };
  const container =
    organizing && fileLayout.folders.some((f) => f.id === fileFolder)
      ? fileFolder
      : undefined;
  const selection = useCardSelection(
    derived.groups.flatMap(([, cards]) => cards),
    db.rev ?? 0,
    JSON.stringify([view, derived.searchKey, derived.calendar ? selectedDay : null]),
  );
  const previousFolders = useRef(derived.folderIndex);

  const reveal = (key?: string) => {
    const p = derived.pathTo(key);
    setCollapsed((old) => old.filter((k) => !p.includes(k)));
  };
  function go(k: string, pos?: number) {
    selection.clear();
    if (pos == null && k !== view)
      setNav({ stack: [...nav.stack.slice(0, nav.pos + 1), k], pos: nav.pos + 1 });
    else if (pos != null)
      setNav({ stack: nav.stack.map((key, i) => (i === pos ? k : key)), pos });
    setView(k);
    setSelectedId(null);
    setQ("");
    setSearchFilters({});
    setFiltersOpen(false);
    if (innerWidth <= 960) setSide(false);
  }
  useLayoutEffect(() => {
    const prev = previousFolders.current;
    previousFolders.current = derived.folderIndex;
    if (!derived.validView(view)) {
      let parent = prev.get(view)?.[2];
      while (parent && !derived.folderIndex.has(parent))
        parent = prev.get(parent)?.[2];
      reveal(parent);
      go(parent ?? "inbox", nav.pos);
    }
    if (modal === "edit" && !derived.validDestination(draft.folder)) {
      setDraft({ ...draft, folder: "inbox" });
      setMissingDestination(true);
    }
    if (popup?.kind === "folder" && !derived.folderIndex.has(popup.row[0]))
      pop(null);
  });

  const folderActions = useFolderActions({
    db,
    ru: derived.ru,
    t,
    busy,
    writing,
    originalNotes,
    folderDeletion,
    folderIndex: derived.folderIndex,
    favorites,
    pathTo: derived.pathTo,
    pathLabel: derived.pathLabel,
    reveal,
    go,
    applyRemote,
    change,
    save,
    setBusy,
    setError,
    setFolderDeletion,
  });
  const focusRecordRef = useRef<((prev: Card | undefined, next: Card) => void) | undefined>(undefined);
  const mutations = useCardMutations({
    db, lang, ru: derived.ru, t, busy, modal, draft, original, inboxInfo,
    container, quickId, calendar: derived.calendar, organizing,
    searching: derived.searching, view, validDestination: derived.validDestination,
    matches: derived.matches, reveal, go, saveFolder: folderActions.saveFolder,
    applyRemote, change, save, setBusy, setError, setModal, setSelectedId,
    setFilter, setDraft, setQuick, setQuickId,
    onCardCommit: (prev, next) => focusRecordRef.current?.(prev, next),
  });
  const bulk = useBulkActions({
    db,
    ru: derived.ru,
    t,
    busy,
    selection,
    validDestination: derived.validDestination,
    reveal,
    go,
    applyRemote,
    change,
    save,
    setBusy,
    setError,
    setSelectedId,
    ask,
  });

  const { quickKind, edit, folderEditor, expandQuick, addQuick, importFiles } =
    useQuickCapture({
      db, view, folder: derived.folder, container, filter, calendar: derived.calendar,
      board: derived.board, organizing, searching: derived.searching,
      selectedDay, writing, busy, modal, quick, overrideKind, inboxInfo,
      matches: derived.matches, go, commit: mutations.commit,
      attach: mutations.attach, setMissingDestination, setOriginal,
      setOriginalNotes, setDraft, setModal, setQuick, setQuickId, setBusy,
      setError, setFilter, setSelectedId,
    });

  useAppShortcuts({
    blocked: !!(
      popup ||
      folderDeletion ||
      reviewSeq !== null ||
      confirmation
    ),
    modal,
    busy,
    shortcuts,
    selectionEnabled: selection.enabled,
    filtersOpen,
    searching: derived.searching, canUndo: !!db.undo, onUndo: mutations.undo,
    onCloseModal: () => setModal(""),
    onOpenSettings: () => {
      choosePage("general");
      setModal("settings");
    },
    onQuickCapture: (draft) => {
      if (modal === "settings") setModal("");
      if (draft?.text || draft?.files?.length) {
        setDraft({ ...emptyDraft(), name: draft.text || "", type: draft.kind === "task" ? 31 : 32, folder: container || "inbox", files: draft.files || [] });
        setModal("edit");
        return;
      }
      if (derived.activity || derived.trash || derived.calendar) go("inbox");
      setTimeout(() => document.querySelector<HTMLInputElement>(".quick input")?.focus(), 40);
    },
    onOpenCommands: () => pop({ kind: "commands" }),
    onNewCard: () => edit(),
    onFocusSearch: () => {
      setSide(true);
      setTimeout(() => input.current?.focus(), 30);
    },
    onToggleSidebar: () => setSide(!side),
    onClearSelection: selection.clear,
    onCloseFilters: () => setFiltersOpen(false),
    onClearSearch: () => {
      setQ("");
      setSearchFilters({});
    },
    onClearSelected: () => setSelectedId(null),
    onEditSelected: selected ? () => edit(selected) : undefined,
    onMoveSelected: selected ? () => pop({ kind: "move", key: selected.id }) : undefined,
    onToggleDoneSelected: selected?.type === 31 ? () => void mutations.commit({ ...selected, done: !selected.done }) : undefined,
    onToggleStarSelected: selected ? () => void mutations.commit({ ...selected, star: !selected.star }) : undefined,
  });

  const moveFolder = (row: Folder, parent?: string) => folderActions.saveFolder(row, row[1], parent);
  const { reorderFolder, reorderCard } = useOrderActions({ db, change, save, moveFolder });
  const dragCards = (card: Card) => selection.picked.has(card.id) && selection.picked.size > 1 ? [...selection.picked.values()].map((p) => p.card) : [card];
  const drag = useLibraryDrag({
    disabled: !!modal || busy, today, pathTo: derived.pathTo,
    moveCard: (card, key) => selection.picked.has(card.id) && selection.picked.size > 1 ? void bulk.moveSelected(key) : mutations.moveCard(card, key),
    setCardDue: (card, due) => dragCards(card).forEach((c) => void mutations.commit({ ...c, due })),
    markCardStar: (card) => dragCards(card).forEach((c) => !c.star && void mutations.commit({ ...c, star: true })),
    moveFolder, reorderFolder, reorderCard, importFiles: inboxInfo ? importFiles : undefined,
  });

  const savedIndex = searches.findIndex(
    (s) =>
      s.query === derived.query &&
      s.filter === filter &&
      s.grid === grid &&
      sameSearchFilters(s.filters, searchFilters),
  );
  const saveQuery = async (index: number, preset?: SavedSearch) => {
    const entry = preset ?? {
      query: derived.query, filter, grid,
      filters: derived.filtersActive ? searchFilters : undefined,
    };
    const dup = (s: SavedSearch) =>
      s.query === entry.query && s.filter === entry.filter && s.grid === entry.grid && sameSearchFilters(s.filters, entry.filters);
    const next = index === -1 ? (searches.some(dup) ? searches : [...searches, entry]) : searches.filter((_, i) => i !== index);
    if (live && !(await change("searches", { searches: next }))) return;
    if (!live) localStorage.savedSearches = JSON.stringify(next);
    saveSearches(next);
    if (preset) openSavedSearch(preset);
  };
  const openSavedSearch = (search: SavedSearch) => {
    setQ(search.query);
    setFilter(search.filter);
    setGrid(search.grid);
    setSearchFilters(search.filters ?? {});
    setFiltersOpen(hasSearchFilters(search.filters));
    setSelectedId(null);
    if (innerWidth <= 960) setSide(false);
  };
  const togglePref = async (key: keyof Preferences) => {
    const value = !prefs[key];
    if (live && !(await change("preference", { key, value }))) return;
    setPrefs((p) => ({ ...p, [key]: value }));
  };
  const at = (event: React.MouseEvent) => {
    event.preventDefault();
    const box = event.currentTarget.getBoundingClientRect();
    return event.type === "contextmenu" && event.clientX
      ? { left: event.clientX, top: event.clientY }
      : { left: box.left, top: box.bottom + 4 };
  };
  const openRelated = (match: Card) => {
    reveal(match.folder);
    go(match.folder);
    setSelectedId(match.id);
  };

  const focusTimer = useFocusTimer({
    db, ru: derived.ru, notificationsEnabled: prefs.notifications, applyRemote, save,
    onToast: (title, body) => showToast(title, body, () => go("focus"), derived.ru ? "Открыть" : "Open", "timer"),
  });
  useEffect(() => { focusRecordRef.current = focusTimer.recordCardChange; }, [focusTimer.recordCardChange]);

  useRecentAndScroll(view, selectedId);
  const { copyIds, copyAiContext } = createCopyActions({
    ru: derived.ru, pathLabel: derived.pathLabel, items: db.items, showToast, setError,
  });

  return {
    desktop, prefs, lang, setLang, error, setError, t, m, db, inboxInfo, today, focusTimer,
    tasksMode, setTasksMode, toast, dismissToast, copyIds, copyAiContext,
    deliveryError, applyRemote, change, save, popup, pop, folderDeletion,
    setFolderDeletion, reviewSeq, reviewEvent,
    confirmation, ask, missingDestination, setMissingDestination, original,
    settingsPage, choosePage, shortcuts, setShortcuts, searches, savedIndex,
    saveQuery, openSavedSearch, updateNow, selectedDay, selectDay, view,
    selectedId, setSelectedId, selected, q, setQ, searchFilters,
    setSearchFilters, filtersOpen, setFiltersOpen, filter, setFilter, modal,
    setModal, draft, setDraft, collapsed, setCollapsed, viewOrder, setViewOrder, side, setSide, grid,
    setGrid, nav, resetNav: () => setNav({ stack: ["studio"], pos: 0 }),
    quick, setQuick, busy, dragging, setDragging, chooseFileFolder, input,
    chooser, derived, favorites, writing, organizing, fileLayout, container,
    selection, reveal, go, folderActions, mutations, bulk, quickKind,
    setOverrideKind, edit, folderEditor, expandQuick, addQuick, importFiles,
    drag, togglePref, at, openRelated,
  };
}

export type AppController = ReturnType<typeof useAppController>;
