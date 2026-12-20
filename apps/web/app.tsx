import {
  fileExtension,
  hasSearchFilters,
  modifiedRange,
  sameSearchFilters,
  type SearchFilters,
} from "../../packages/contracts/search";
import { SearchFilterPanel, searchFilterMatch } from "./search-filters";
import {
  normalizeTags,
  tagError,
  validTags,
} from "../../packages/contracts/tags";
import { defaults as defaultShortcuts } from "../../packages/contracts/shortcuts";
import { useLibraryDrag } from "./library-drag";
import { EditorForm, types } from "./editor-form";
import { FolderDelete } from "./folder-delete";
import { FolderTree } from "./folder-tree";
import { CardDetails } from "./card-details";
import { AttachmentImage, canPreview } from "./attachment-gallery";
import { CardAttachments } from "./card-attachments";
import {
  SelectionBar,
  SelectionButton,
  useCardSelection,
} from "./card-selection";
import { SettingsPanel, type SettingsPage } from "./settings-panel";
import {
  loadShortcuts,
  matchesShortcut,
  saveShortcuts,
  shortcutLabel,
} from "./shortcuts";
import { Bot } from "lucide-react";
import { Actions, type Action, type Point } from "./commands";
import { FolderInput, FolderPlus, Command } from "lucide-react";
import { Grip, useDesktop } from "./desktop";
import "./style.css";
import "./workspace.css";
import type {
  Snapshot,
  TrashEntry,
  Preferences,
  TaskField,
  Language,
  Card,
  Attachment,
  Search as SavedSearch,
  Step,
} from "../../packages/contracts";
import React, { useState as use, useEffect, useRef } from "react";
import { createRoot } from "react-dom/client";
import {
  Copy,
  Layers,
  ArrowLeft,
  ArrowRight,
  SquarePen,
  ArrowLeftRight,
  Expand,
  PanelLeft,
  PanelRight,
  Search,
  SlidersHorizontal,
  Inbox,
  Sun,
  Star,
  SquareCheckBig,
  Images,
  History,
  Plus,
  Folder,
  FolderOpen,
  Settings,
  X,
  Pin,
  Paperclip,
  CalendarDays,
  Columns3,
  FileDown,
  Trash2,
  Undo2,
  ArrowUp,
  CheckCircle2,
  LayoutGrid,
  List,
  Pencil,
} from "lucide-react";
import { duplicateAttachments } from "./duplicates";
import { exportMarkdown } from "./markdown-export";
import { SimilarCards } from "./similar-cards";
import { CardLinks, LinkEditor } from "./card-links";
import { activityRows, OperationDialog } from "./operation-dialog";
import { seed, words, day } from "./data";
import { Bell } from "lucide-react";
import { Calendar, localTime, onDate } from "./calendar";
import { TaskBoard } from "./task-board";
import { FileFolders } from "./file-folders";
import { TrashDialog } from "./trash-dialog";
import { ConfirmDialog, type Confirmation } from "./confirm-dialog";
import { scheduleTask } from "../../packages/contracts/repeat";
import { ColorDot, colorName } from "./color-label";
import { sidebarViews } from "../../packages/contracts";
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
  ],
  views = sidebarViews;
const emptyDraft = () => ({
  id: crypto.randomUUID(),
  name: "",
  type: 32,
  body: "",
  author: "You",
  folder: "inbox",
  files: [],
  due: "",
  parent: "",
});
type FolderTarget = { row: Snapshot["folders"][number]; path: string };
const uid = () => crypto.randomUUID();
if (window.storageDesktop) document.documentElement.classList.add("desktop");
const root = createRoot(document.getElementById("root")!);
const live = location.protocol === "http:";
let request: IDBOpenDBRequest;
const token = window.storageDesktop
  ? "desktop"
  : location.hash.slice(1) || sessionStorage.token || "";
const previewToken = live ? token : undefined;
async function api(op: string, arg: unknown = {}) {
  const res = await fetch("/api", {
    method: "POST",
    headers: { Authorization: "Bearer " + token },
    body: JSON.stringify({ op, arg }),
  });
  if (!res.ok) throw Error(await res.text());
  return res.json();
}
if (live) {
  sessionStorage.token = token;
  history.replaceState(null, "", "/");
  api("sync", {})
    .then((data) => root.render(<App initial={data} />))
    .catch(() => root.render("Open Storage again from the Windows shortcut."));
} else {
  request = indexedDB.open("storage-demo-v1", 1);
  request.onupgradeneeded = () => request.result.createObjectStore("demo");
  request.onerror = () => root.render("Please allow local browser storage.");
  request.onsuccess = () => {
    const r = request.result
      .transaction("demo")
      .objectStore("demo")
      .get("data");
    r.onsuccess = () => root.render(<App initial={r.result || seed()} />);
  };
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
  const [deliveryError, deliveryStatus] = use(initial.notificationError);
  const [popup, pop] = use<
    | { kind: "commands" }
    | { kind: "bulkMove"; point?: Point }
    | ({ kind: "folder"; point: Point } & FolderTarget)
    | { kind: "card" | "move"; key: Card["id"]; point?: Point }
    | null
  >(null);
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
  useEffect(() => {
    const timer = setInterval(() => refreshDate(day()), 30000);
    return () => clearInterval(timer);
  }, []);
  const [db, set] = use(initial),
    [lang, language] = use<Language>(
      initial.language || (localStorage.language === "ru" ? "ru" : "en"),
    ),
    [view, V] = use<string>(start),
    [id, I] = use<Card["id"] | null>(live ? null : 1),
    [q, Q] = use(""),
    [searchFilters, setSearchFilters] = use<SearchFilters>({}),
    [filtersOpen, setFiltersOpen] = use(false),
    [filter, F] = use(9),
    [modal, M] = use(""),
    [draft, D] = use<Card & { parent?: string }>(emptyDraft()),
    [collapsed, C] = use<string[]>([]),
    [side, S] = use(innerWidth > 960),
    [grid, G] = use(false),
    [nav, N] = use({ stack: [start], pos: 0 }),
    [error, E] = use(""),
    [quick, setQuick] = use(""),
    [quickId, setQuickId] = use<Card["id"] | null>(null),
    [busy, B] = use(false);
  const input = useRef<HTMLInputElement>(null),
    chooser = useRef<HTMLInputElement>(null);
  useEffect(() => {
    window.storageDesktop?.setDirty(
      modal === "edit" || modal === "folder" || !!quick.trim(),
    );
  }, [modal, quick]);
  const t = words[lang],
    { folders, items, events } = db;
  const author = (a: string) => (a === "You" ? t[34] : a);
  const folderIndex = React.useMemo(
    () => new Map(folders.map((f) => [f[0], f])),
    [folders],
  );
  const previousFolders = useRef(folderIndex);
  const favorites = db.favoriteFolders ?? [];
  const validView = (key: string) =>
    views.some((view) => view === key) || folderIndex.has(key);
  const validDestination = (key: string) =>
    key === "inbox" || folderIndex.has(key);
  const labels = [
    t[0],
    t[1],
    t[2],
    t[3],
    lang === "ru" ? "Доска" : "Board",
    t[82],
    t[4],
    lang === "ru" ? "Дубликаты" : "Duplicates",
    t[5],
  ];
  const name = (k = "") =>
    folderIndex.get(k)?.[1] || labels[views.findIndex((view) => view === k)];
  const date = (d: string | number) =>
    new Date(d).toLocaleDateString(lang, { day: "numeric", month: "short" });
  const when = (x = 0) =>
    new Date(x).toDateString() === new Date().toDateString()
      ? new Date(x).toLocaleTimeString(lang, {
          hour: "2-digit",
          minute: "2-digit",
          hour12: false,
        })
      : date(x);
  const query = q.trim();
  const filtersActive = hasSearchFilters(searchFilters);
  const searching = !!query || filtersActive;
  const invalidRange =
    !!searchFilters.from &&
    !!searchFilters.to &&
    searchFilters.from > searchFilters.to;
  const searchKey = JSON.stringify([query, filter, searchFilters]);
  const selected = items.find((x) => x.id === id),
    current = folders.find((f) => f[0] === view),
    title = searching ? t[63] : name(view);
  const folder = current ? view : "inbox";
  const calendar = !searching && view === "calendar";
  const board = !searching && view === "board";
  const [fileFolder, chooseFileFolder] = use<string | null>(null);
  const filesPage = !searching && view === "files";
  const organizing = filesPage && fileFolder !== null;
  const fileLayout = db.fileLayout ?? { version: 0, folders: [] };
  const container =
    organizing && fileLayout.folders.some((f) => f.id === fileFolder)
      ? fileFolder
      : undefined;
  function switchFiles(key: string | null) {
    selection.clear();
    I(null);
    F(9);
    chooseFileFolder(key);
  }
  const reminderTime = (value: string | number) =>
    new Date(value).toLocaleString(lang, {
      year:
        new Date(value).getFullYear() !== new Date().getFullYear()
          ? "numeric"
          : undefined,
      day: "numeric",
      month: "short",
      hour: "2-digit",
      minute: "2-digit",
      hour12: false,
    });
  const duplicates = React.useMemo(() => duplicateAttachments(items), [items]);
  const showingDuplicates = !searching && view === "duplicates";
  const matches = (x: Card, v: string) =>
    ({
      today:
        !x.done &&
        ((x.due && x.due <= today) ||
          localTime(x.remind).slice(0, 10) === today),
      calendar: onDate(x, selectedDay),
      duplicates: duplicates.has(x.id),
      stars: x.star,
      tasks: x.type === 31,
      board: x.type === 31,
      files: x.files.length > 0,
    })[v] ?? x.folder === v;
  const [suggestions, setSuggestions] = use<{
    key: string;
    rev?: number;
    ranks: Map<Card["id"], number>;
  } | null>(null);
  const [indexRev, setIndexRev] = use(initial.indexRev ?? 0);
  useEffect(() => {
    if (!live || !query || invalidRange) return;
    let active = true;
    const timer = setTimeout(async () => {
      try {
        const found = await api("searchCards", {
          query,
          filters: searchFilters,
          kind: filter,
          limit: 50,
        });
        if (active)
          setSuggestions({
            key: searchKey,
            rev: db.rev,
            ranks: new Map(
              found.map((x: Pick<Card, "id">, i: number) => [x.id, i]),
            ),
          });
      } catch (e) {
        if (active) E(e.message);
      }
    }, 180);
    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [searchKey, db.rev, indexRev]);
  const ranks =
    suggestions?.key === searchKey && suggestions.rev === db.rev
      ? suggestions.ranks
      : null;
  const range = modifiedRange(searchFilters);
  const withinFolder = (key: string) =>
    pathTo(key).includes(searchFilters.folder ?? "");
  const results = items.filter((x) => {
    if (!searching) return matches(x, view);
    if (
      invalidRange ||
      !searchFilterMatch(x, searchFilters, range, withinFolder)
    )
      return false;
    return (
      !query ||
      ranks?.has(x.id) ||
      [
        x.name,
        x.body,
        name(x.folder),
        ...(x.tags ?? []),
        ...(x.steps || []).map((step) => step.name),
        ...x.files.map((file) => file.name),
      ]
        .join(" ")
        .normalize("NFC")
        .toLowerCase()
        .includes(query.normalize("NFC").toLowerCase())
    );
  });
  const rows = results
    .filter(
      (x) =>
        filter === 9 || x.type === filter || (filter === 33 && x.files.length),
    )
    .sort(
      (a, b) =>
        (ranks?.get(a.id) ?? 999) - (ranks?.get(b.id) ?? 999) ||
        Number(!!b.pin) - Number(!!a.pin) ||
        Number(!!a.done) - Number(!!b.done) ||
        (b.time ?? 0) - (a.time ?? 0),
    );
  const isToday = view === "today" && !searching;
  const overdue = (x: Card) => x.due && x.due < today;
  const groups = isToday
    ? ([
        [56, rows.filter(overdue)],
        [1, rows.filter((x) => !overdue(x))],
      ] as const)
    : ([
        [11, rows.filter((x) => x.pin)],
        [rows.some((x) => x.pin) ? 12 : 59, rows.filter((x) => !x.pin)],
      ] as const);
  const selection = useCardSelection(
    groups.flatMap(([, cards]) => cards),
    db.rev ?? 0,
    JSON.stringify([view, searchKey, calendar ? selectedDay : null]),
  );
  const activity = !searching && view === "activity";
  const alarms = items
    .filter((x): x is Card & { remind: string } => !!x.remind && !x.done)
    .sort((a, b) => Date.parse(a.remind) - Date.parse(b.remind));
  const past = alarms.filter((x) => Date.parse(x.remind) <= now);
  const upcoming = alarms.slice(past.length);
  const ru = lang === "ru";
  const savedIndex = searches.findIndex(
    (s) =>
      s.query === query &&
      s.filter === filter &&
      s.grid === grid &&
      sameSearchFilters(s.filters, searchFilters),
  );
  const unpinLabel = ru ? "Убрать поиск" : "Remove saved search";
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
        : searches.filter((s, i) => i !== index);
    if (live && !(await change("searches", { searches: next }))) return;
    if (!live) localStorage.savedSearches = JSON.stringify(next);
    saveSearches(next);
  }
  const reminderLabel = ru ? "Напоминания" : "Reminders";
  async function toggle(key: keyof Preferences) {
    const value = !prefs[key];
    if (live && !(await change("preference", { key, value }))) return;
    setPrefs((p) => ({ ...p, [key]: value }));
  }
  useEffect(() => {
    if (!live) localStorage.storagePrefs = JSON.stringify(prefs);
  }, [prefs]);
  useEffect(() => {
    const timer = setInterval(() => updateNow(Date.now()), 15000);
    return () => clearInterval(timer);
  }, []);
  const showGrid = grid && !activity;
  const [inboxInfo, setInboxInfo] = use(initial.inbox);
  const [dragging, setDragging] = use(false);
  function importFiles(list: FileList | null, target = folder) {
    if ((!inboxInfo && !organizing) || !list?.length) return;
    if (writing) {
      if (modal === "edit") void attach(list);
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
    attach(list);
  }
  const applyRemote = (
    data: Snapshot & { changedIds?: string[]; base?: number },
  ) => {
    if (data.indexRev !== undefined)
      setIndexRev((current) => Math.max(current, data.indexRev ?? 0));
    if ("notificationError" in data) deliveryStatus(data.notificationError);
    if (data.inbox) setInboxInfo(data.inbox);
    set((prev) => {
      if ((data.fileLayout?.version ?? 0) > (prev.fileLayout?.version ?? 0))
        prev = { ...prev, fileLayout: data.fileLayout };
      if ((data.boardLayout?.version ?? 0) > (prev.boardLayout?.version ?? 0))
        prev = { ...prev, boardLayout: data.boardLayout };
      if (!data.items || (data.rev ?? 0) <= (prev.rev ?? 0)) return prev;
      if ((data.fileLayout?.version ?? 0) < (prev.fileLayout?.version ?? 0))
        data = { ...data, fileLayout: prev.fileLayout };
      if ((data.boardLayout?.version ?? 0) < (prev.boardLayout?.version ?? 0))
        data = { ...data, boardLayout: prev.boardLayout };
      if (!data.changedIds) return data;
      if (data.base === undefined || data.base > (prev.rev ?? 0)) return prev;
      const replaced = new Set<Card["id"]>(data.changedIds);
      return {
        ...data,
        items: [
          ...data.items,
          ...prev.items.filter((item) => !replaced.has(item.id)),
        ],
      };
    });
  };
  useEffect(() => {
    if (!live) return;
    let pending = false;
    const refresh = async () => {
      if (pending) return;
      pending = true;
      try {
        applyRemote(
          await api("sync", {
            rev: db.rev,
            boardVersion: db.boardLayout?.version,
            fileVersion: db.fileLayout?.version,
            delta: true,
          }),
        );
      } catch {
        E(
          lang === "en"
            ? "Disconnected. Reopen Storage."
            : "Нет связи. Откройте Storage заново.",
        );
      } finally {
        pending = false;
      }
    };
    const timer = setInterval(refresh, 1500);
    window.addEventListener("focus", refresh);
    return () => {
      clearInterval(timer);
      window.removeEventListener("focus", refresh);
    };
  }, [db.rev, db.boardLayout?.version, db.fileLayout?.version, lang]);
  async function change(op: string, arg: object = {}) {
    try {
      const next = await api(op, { ...arg, rev: db.rev, delta: true });
      applyRemote(next);
      return true;
    } catch (e) {
      E(e.message);
      return false;
    }
  }
  useEffect(() => {
    document.documentElement.lang = lang;
    window.storageDesktop?.setLocale(lang);
    localStorage.language = lang;
  }, [lang]);

  useEffect(() => {
    const fn = (e: KeyboardEvent) => {
      if (
        e.defaultPrevented ||
        e.isComposing ||
        popup ||
        folderDeletion ||
        reviewSeq !== null ||
        trashOpen ||
        confirmation
      )
        return;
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
          M("");
        return;
      }
      if (matchesShortcut(e, shortcuts.settings)) {
        e.preventDefault();
        choosePage("general");
        M("settings");
      }
      if (matchesShortcut(e, shortcuts.commands)) {
        e.preventDefault();
        pop({ kind: "commands" });
      }
      if (matchesShortcut(e, shortcuts.newCard)) {
        e.preventDefault();
        edit();
      }
      if (matchesShortcut(e, shortcuts.search)) {
        e.preventDefault();
        S(true);
        setTimeout(() => input.current?.focus(), 30);
      }
      if (matchesShortcut(e, shortcuts.sidebar)) {
        e.preventDefault();
        S(!side);
      }
      if (e.key === "Escape") {
        if (selection.enabled) {
          if (!busy) selection.clear();
        } else if (filtersOpen && !document.querySelector(".choiceMenu")) {
          setFiltersOpen(false);
        } else if (searching && !document.querySelector(".choiceMenu")) {
          Q("");
          setSearchFilters({});
        } else if (!filtersOpen) I(null);
      }
    };
    window.addEventListener("keydown", fn);
    const unsubscribe = window.storageDesktop?.onOpenSettings?.(() => {
      if (
        !modal &&
        !popup &&
        !folderDeletion &&
        !document.querySelector("dialog[open]")
      ) {
        choosePage("general");
        M("settings");
      }
    });
    return () => {
      window.removeEventListener("keydown", fn);
      unsubscribe?.();
    };
  });
  function save(next: Snapshot, waitForCommit = false) {
    const tx = request.result.transaction("demo", "readwrite");
    tx.objectStore("demo").put(next, "data");
    if (!waitForCommit) set(next);
    return new Promise<boolean>((resolve) => {
      tx.oncomplete = () => {
        if (waitForCommit) set(next);
        resolve(true);
      };
      tx.onabort = () => {
        E(t[57]);
        resolve(false);
      };
    });
  }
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
  React.useLayoutEffect(() => {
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
  async function commit(x: Card) {
    if (live) return change("put", { item: x });
    const old = items.find((y) => y.id === x.id),
      stamp = Date.now(),
      next = { ...x, time: stamp };
    try {
      scheduleTask(next, old, new Date(stamp));
    } catch (error) {
      E(error.message);
      return false;
    }
    if (next.done || next.type !== 31) delete next.inProgress;
    if (!next.inProgress) delete next.boardColumn;
    const event = {
      ...next,
      author: "You",
      files: undefined,
      action: old ? 49 : 50,
    };
    save({
      ...db,
      items: [next, ...items.filter((y) => y.id !== x.id)],
      events: [event, ...events],
      undo: { id: x.id, old },
    });
    return true;
  }
  async function restoreCard(entry: TrashEntry) {
    const folder = validDestination(entry.folder) ? entry.folder : "inbox";
    if (live) {
      applyRemote(
        await api("restoreCard", { seq: entry.seq, rev: db.rev, delta: true }),
      );
    } else {
      const old = db.trash?.find((row) => row.card.id === entry.id)?.card;
      if (!old || items.some((item) => item.id === entry.id))
        throw Error(
          ru ? "Карточки больше нет в корзине" : "Card no longer in trash",
        );
      if (
        !(await save(
          {
            ...db,
            items: [{ ...old, folder }, ...items],
            trash: db.trash?.filter((row) => row.card.id !== entry.id),
            events: [
              {
                id: old.id,
                name: old.name,
                folder,
                time: Date.now(),
                author: "You",
                action: 50,
                restored: true,
              },
              ...events,
            ],
            undo: { id: entry.id, restored: true },
          },
          true,
        ))
      )
        throw Error(t[57]);
    }
    showTrash(false);
    reveal(folder);
    go(folder);
    I(entry.id);
  }
  function undo() {
    if (live) {
      change("undo").then((ok) => {
        if (ok) I(null);
      });
      return;
    }
    const { old, id, restored } = db.undo!;
    const card = items.find((item) => item.id === id);
    save({
      ...db,
      trash:
        restored && card
          ? [{ card, time: Date.now() }, ...(db.trash ?? [])]
          : db.trash?.filter((row) => row.card.id !== id),
      items: [...(old ? [old] : []), ...items.filter((x) => x.id !== id)],
      events: [{ ...events[0], action: 28, time: Date.now() }, ...events],
      undo: null,
    });
    I(null);
  }
  const defaultKind =
    view === "tasks" || view === "today" || calendar || board
      ? 31
      : view === "files"
        ? 33
        : filter === 9
          ? 32
          : filter;
  const [overrideKind, setOverrideKind] = use<number | null>(null);
  useEffect(() => setOverrideKind(null), [view, filter]);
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
      if (await commit(card)) {
        setQuick("");
        if (searching || !matches(card, view)) go(card.folder);
        else if (filter !== 9 && filter !== card.type) F(9);
        I(card.id);
      }
    } finally {
      B(false);
    }
  }
  async function attach(list: FileList | null) {
    if (!list) return;
    const files = Array.from(list);
    if (live && inboxInfo) {
      D((d) => ({
        ...d,
        files: [
          ...d.files,
          ...files.map((local) => ({
            container,
            name: local.name,
            size: local.size,
            local,
          })),
        ],
        name: d.name || files[0]?.name || "",
      }));
      return;
    }
    if (files.some((f) => (f.size ?? 0) > 5242880)) return E(t[66]);
    B(true);
    try {
      const added = await Promise.all(
        files.map(
          (f) =>
            new Promise<Attachment>((ok, no) => {
              let r = new FileReader();
              r.onerror = no;
              r.onload = () =>
                ok({ name: f.name, url: String(r.result), container });
              r.readAsDataURL(f);
            }),
        ),
      );
      D((d) => ({
        ...d,
        files: [...d.files, ...added],
        name: d.name || added[0]?.name || "",
      }));
    } catch {
      E(t[57]);
    } finally {
      B(false);
    }
  }
  function toggleFavorite(key: string) {
    const row = folderIndex.get(key);
    if (!row || writing || busy) return;
    const favorite = !favorites.includes(key);
    if (live) {
      void change("updateFolder", {
        row: [key, row[1], row[2] ?? null],
        before: row.slice(1),
        favorite,
      });
    } else {
      void save(
        {
          ...db,
          favoriteFolders: favorite
            ? [...favorites, key]
            : favorites.filter((id) => id !== key),
        },
        true,
      );
    }
  }
  async function saveFolder(
    previous: Snapshot["folders"][number] | null,
    title: string,
    parent?: string,
    notes?: string,
  ) {
    if (previous && pathTo(parent).includes(previous[0])) return false;
    if (
      folders.some(
        (f) =>
          f[1].toLowerCase() === title.toLowerCase() &&
          (f[2] || "") === (parent || "") &&
          f[0] !== previous?.[0],
      )
    )
      return E(t[79]);
    const k = previous?.[0] ?? uid();
    if (live) {
      if (
        !(await change(previous ? "updateFolder" : "folder", {
          before: previous?.slice(1),
          beforeNotes: notes === undefined ? undefined : originalNotes,
          notes,
          row: [k, title, parent || null],
        }))
      )
        return;
    } else
      save({
        ...db,
        folderNotes:
          notes === undefined
            ? db.folderNotes
            : { ...db.folderNotes, [k]: notes },
        folders: [
          ...folders.filter((f) => f[0] !== k),
          [k, title, parent || undefined],
        ],
      });
    reveal(parent);
    go(k);
    return true;
  }
  const deletedFolder = folderDeletion?.row[0];
  const folderDeletionIssue = !folderDeletion
    ? ""
    : pathLabel(folderDeletion.row[0]) !== folderDeletion.path ||
        folderIndex.get(folderDeletion.row[0])?.[2] !== folderDeletion.row[2]
      ? ru
        ? "Папка изменилась. Обновите список папок."
        : "Folder changed. Refresh the folder list."
      : folders.some((f) => f[2] === deletedFolder) ||
          items.some((item) => item.folder.toLowerCase() === deletedFolder)
        ? ru
          ? "Сначала переместите карточки и подпапки."
          : "Move cards and subfolders first."
        : db.folderNotes?.[folderDeletion.row[0]]
          ? ru
            ? "Сначала очистите заметки папки."
            : "Clear folder notes first."
          : "";
  async function deleteFolder() {
    if (!folderDeletion || folderDeletionIssue || busy) return;
    const [key, name, parent] = folderDeletion.row;
    B(true);
    try {
      if (live) {
        if (
          !(await change("deleteFolder", { row: [key, name, parent ?? null] }))
        ) {
          try {
            applyRemote(await api("sync", { rev: db.rev, delta: true }));
          } catch {
            // Keep the operation error. Periodic sync will retry.
          }
        }
      } else {
        save({
          ...db,
          folders: folders.filter((f) => f[0] !== key),
          favoriteFolders: favorites.filter((id) => id !== key),
          events: [
            {
              id: key,
              name,
              author: "You",
              time: Date.now(),
              action: 51,
              folderEvent: true,
            },
            ...events,
          ],
          undo: null,
        });
      }
    } finally {
      B(false);
      setFolderDeletion(null);
    }
  }
  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!draft.name.trim() || busy) return;
    if (modal === "folder") {
      if (
        !(await saveFolder(
          original,
          draft.name.trim(),
          draft.parent,
          draft.body.trim(),
        ))
      )
        return;
    } else {
      const x = {
        ...draft,
        tags: normalizeTags(draft.tags ?? []),
        name: draft.name.trim(),
        steps: (draft.steps || [])
          .filter((s) => s.name.trim())
          .map((s) => ({ ...s, name: s.name.trim() })),
      };
      if (!validTags(x.tags)) return E(tagError[lang]);
      if (live && items.find((y) => y.id === x.id)?.time !== x.time) {
        E(
          lang === "en"
            ? "Card changed. Copy your draft and reopen it."
            : "Карточка изменилась. Скопируйте черновик и откройте её заново.",
        );
        return;
      }
      B(true);
      try {
        const uploaded = [];
        for (const f of x.files) {
          if (!f.local) {
            uploaded.push(f);
            continue;
          }
          const response = await fetch("/objects", {
            method: "PUT",
            headers: { Authorization: "Bearer " + token },
            body: f.local,
          });
          if (!response.ok) throw Error(await response.text());
          uploaded.push({
            name: f.name,
            container: f.container,
            ...(await response.json()),
          });
        }
        x.files = uploaded;
        if (!(await commit(x))) return;
        if (quickId === x.id) {
          setQuick("");
          setQuickId(null);
        }
      } catch (e) {
        E(e.message);
        return;
      } finally {
        B(false);
      }
      if (
        (!items.some((y) => y.id === x.id) && !calendar && !organizing) ||
        !matches(x, view) ||
        searching
      )
        go(x.folder);
      F(9);
      I(x.id);
    }
    M("");
  }
  async function moveCard(card: Card, key: string) {
    if (card.folder !== key && (await commit({ ...card, folder: key }))) {
      reveal(key);
      go(key);
      I(card.id);
    }
  }
  function askRemove(single?: Card) {
    const picked = single
      ? [{ card: single, rev: db.rev ?? 0 }]
      : [...selection.picked.values()];
    if (!picked.length || busy) return;
    const count = picked.length;
    const title =
      count === 1
        ? ru
          ? `Удалить «${picked[0].card.name}»?`
          : `Delete “${picked[0].card.name}”?`
        : ru
          ? `Удалить выбранные карточки (${count})?`
          : `Delete selected cards (${count})?`;
    ask({
      title,
      trash: true,
      message: ru
        ? "Карточки и вложения можно восстановить из корзины."
        : "You can restore cards and attachments from Trash.",
      action: ru ? "В корзину" : "Move to Trash",
      accept: async () => {
        if (live) {
          const cards = picked.map(({ card, rev }) => ({ id: card.id, rev }));
          applyRemote(
            await api(
              count === 1 ? "remove" : "removeCards",
              count === 1
                ? { item: { id: cards[0].id }, rev: cards[0].rev, delta: true }
                : { cards, rev: db.rev, delta: true },
            ),
          );
        } else {
          if (picked.some(({ card }) => !items.includes(card)))
            throw Error(
              ru
                ? "Карточки изменились. Выделите их заново."
                : "Cards changed. Select them again.",
            );
          const ids = new Set(picked.map(({ card }) => card.id));
          const time = Date.now();
          const ok = await save(
            {
              ...db,
              items: items.filter((card) => !ids.has(card.id)),
              trash: [
                ...picked.map(({ card }) => ({ card, time })),
                ...(db.trash ?? []),
              ],
              events: [
                ...picked.map(({ card }) => ({
                  id: card.id,
                  name: card.name,
                  folder: card.folder,
                  author: "You",
                  time,
                  action: 51,
                })),
                ...events,
              ],
              undo:
                count === 1
                  ? { id: picked[0].card.id, old: picked[0].card }
                  : null,
            },
            true,
          );
          if (!ok) throw Error(t[57]);
        }
        selection.clear();
        I(null);
      },
    });
  }
  async function moveSelected(key: string) {
    if (busy || !selection.picked.size) return;
    const picked = [...selection.picked.values()];
    B(true);
    try {
      if (live) {
        if (
          !(await change("moveCards", {
            folder: key,
            cards: picked.map(({ card, rev }) => ({ id: card.id, rev })),
          }))
        )
          return;
      } else {
        if (
          !validDestination(key) ||
          picked.some(({ card }) => !items.includes(card))
        ) {
          E(
            ru
              ? "Выбранные карточки или папка изменились. Выделите карточки заново."
              : "The selected cards or folder changed. Select the cards again.",
          );
          return;
        }
        const time = Date.now();
        const changed = new Set(
          picked
            .filter(({ card }) => card.folder !== key)
            .map(({ card }) => card.id),
        );
        const saved = await save(
          {
            ...db,
            items: items.map((item) =>
              changed.has(item.id) ? { ...item, folder: key, time } : item,
            ),
            events: [
              ...picked
                .filter(({ card }) => changed.has(card.id))
                .map(({ card }) => ({
                  id: card.id,
                  name: card.name,
                  author: "You",
                  time,
                  folder: key,
                  action: 49,
                  batchMove: true,
                })),
              ...events,
            ],
            undo: null,
          },
          true,
        );
        if (!saved) return;
      }
      E("");
      reveal(key);
      go(key);
    } finally {
      B(false);
    }
  }
  const drag = useLibraryDrag({
    disabled: !!modal || busy,
    pathTo,
    moveCard,
    moveFolder: (row, parent) => saveFolder(row, row[1], parent),
    importFiles: inboxInfo ? importFiles : undefined,
  });
  function thumb(file?: Attachment) {
    return file && canPreview(file, previewToken) ? (
      <AttachmentImage
        key={file.hash || file.name}
        file={file}
        token={previewToken}
      />
    ) : null;
  }
  function mark(x: Card) {
    const Icon = x.done ? CheckCircle2 : types[x.type];
    return x.type === 31 ? (
      <button title={t[55]} onClick={() => commit({ ...x, done: !x.done })}>
        <Icon className={x.done ? "blue" : ""} />
      </button>
    ) : (
      <Icon className={"type" + x.type} />
    );
  }
  function star(x: Card) {
    return (
      <button title={t[2]} onClick={() => commit({ ...x, star: !x.star })}>
        <Star className={x.star ? "gold" : ""} />
      </button>
    );
  }
  function steps(item: Card, editing: boolean) {
    const list = item.steps || [];
    if (!editing && !list.length) return null;
    const update = (steps: Step[]) =>
      editing ? D({ ...item, steps }) : commit({ ...item, steps });
    const changeStep = (i: number, patch: Partial<Step>) =>
      update(list.map((s, n) => (n === i ? { ...s, ...patch } : s)));
    const add = () => update([...list, { name: "", done: false }]);
    return (
      <div className="steps">
        <h4>
          {ru ? "Шаги" : "Steps"}{" "}
          <small>
            {list.filter((s) => s.done).length}/{list.length}
          </small>
        </h4>
        {list.map((step, i) => (
          <div key={i}>
            <input
              aria-label={step.name || String(i + 1)}
              type="checkbox"
              checked={step.done}
              onChange={(e) => changeStep(i, { done: e.target.checked })}
            />
            {editing ? (
              <>
                <input
                  type="text"
                  autoFocus={!step.name}
                  maxLength={512}
                  value={step.name}
                  placeholder={ru ? "Шаг" : "Step"}
                  onChange={(e) => changeStep(i, { name: e.target.value })}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") {
                      e.preventDefault();
                      if (
                        i === list.length - 1 &&
                        step.name.trim() &&
                        list.length < 100
                      )
                        add();
                    }
                  }}
                />
                <button
                  type="button"
                  title={t[42]}
                  onClick={() => update(list.filter((s, n) => n !== i))}
                >
                  <X />
                </button>
              </>
            ) : (
              <span>{step.name}</span>
            )}
          </div>
        ))}
        {editing && list.length < 100 && (
          <button type="button" onClick={add}>
            <Plus />
            {ru ? "Добавить шаг" : "Add step"}
          </button>
        )}
      </div>
    );
  }
  function visibleField(card: Card, field: TaskField) {
    return card.type !== 31 || showGrid || !prefs[`hideTask:${field}`];
  }
  function rowInfo(x: Card) {
    const fields: React.ReactNode[] = [];
    if (visibleField(x, "folder"))
      fields.push(searching || !current ? name(x.folder) : t[x.type]);
    if (visibleField(x, "author") && x.author !== "You")
      fields.push(
        <>
          <Bot />
          {x.model || x.author}
        </>,
      );
    if (visibleField(x, "progress") && x.steps?.length)
      fields.push(
        <>
          <SquareCheckBig />
          {x.steps.filter((s) => s.done).length}/{x.steps.length}
        </>,
      );
    if (visibleField(x, "attachments") && x.files.length)
      fields.push(
        <>
          <Paperclip />
          {x.files.length}
        </>,
      );
    if (visibleField(x, "due") && x.due)
      fields.push(
        <>
          <CalendarDays />
          {x.due === day() ? t[1] : date(x.due + "T12:00")}
        </>,
      );
    if (visibleField(x, "reminder") && x.remind && !x.done)
      fields.push(
        <>
          <Bell className="alarm" />
          {reminderTime(x.remind)}
        </>,
      );
    return fields.length ? (
      <small>
        {fields.map((field, i) => (
          <React.Fragment key={i}>
            {i > 0 && " · "}
            {field}
          </React.Fragment>
        ))}
      </small>
    ) : null;
  }
  function group(label: number, arr: Card[]) {
    return (
      arr.length > 0 && (
        <section>
          <h4>
            {label === 11 && <Pin />}
            {t[label]} <small>{arr.length}</small>
          </h4>
          <div className={showGrid ? "grid" : ""}>
            {arr.map((x) => (
              <div
                key={x.id}
                {...(!selection.picked.has(x.id) &&
                  drag.source({ kind: "card", card: x }))}
                onContextMenu={(e) =>
                  !writing &&
                  !busy &&
                  pop(
                    selection.picked.has(x.id)
                      ? { kind: "bulkMove", point: at(e) }
                      : { kind: "card", key: x.id, point: at(e) },
                  )
                }
                className={
                  "row " +
                  (x.id === id ? "active " : "") +
                  (selection.picked.has(x.id) ? "selected " : "") +
                  (x.done ? "done" : "")
                }
              >
                {mark(x)}
                <button
                  className="entry"
                  aria-pressed={
                    selection.enabled ? selection.picked.has(x.id) : undefined
                  }
                  onClick={(event) => {
                    if (busy) return;
                    if (
                      !writing &&
                      selection.select(
                        x,
                        event.ctrlKey || event.metaKey,
                        event.shiftKey,
                        id,
                      )
                    )
                      I(null);
                    else I(x.id);
                  }}
                >
                  {visibleField(x, "thumbnail") && thumb(x.files[0])}
                  <div>
                    <strong>
                      <ColorDot color={x.color} ru={ru} />
                      {x.name}
                    </strong>
                    {showingDuplicates ? (
                      <span className="blurb" title={duplicates.get(x.id)}>
                        {duplicates.get(x.id)}
                      </span>
                    ) : (
                      x.body &&
                      visibleField(x, "description") &&
                      !showGrid &&
                      !prefs.compact && (
                        <span className="blurb">{x.body.slice(0, 150)}</span>
                      )
                    )}
                    {rowInfo(x)}
                  </div>
                </button>
                {visibleField(x, "modified") && <small>{when(x.time)}</small>}
                {star(x)}
              </div>
            ))}
          </div>
        </section>
      )
    );
  }
  async function downloadAttachment(file: Attachment) {
    try {
      const { url } = await api("download", file);
      const link = document.createElement("a");
      link.href = url;
      link.download = file.name;
      link.click();
    } catch (e) {
      E(e.message);
    }
  }

  function pathTo(key?: string) {
    const path: string[] = [];
    while (key && !path.includes(key)) {
      path.unshift(key);
      key = folderIndex.get(key)?.[2];
    }
    return path;
  }
  function pathLabel(key: string) {
    return pathTo(key)
      .map((k) => name(k))
      .join(" / ");
  }
  function reveal(key?: string) {
    const path = pathTo(key);
    C((old) => old.filter((k) => !path.includes(k)));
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
  function at(event: React.MouseEvent) {
    event.preventDefault();
    const box = event.currentTarget.getBoundingClientRect();
    return event.type === "contextmenu" && event.clientX
      ? { left: event.clientX, top: event.clientY }
      : { left: box.left, top: box.bottom + 4 };
  }
  const moreLabel = ru ? "Другие действия" : "More actions";
  function openFolderMenu(key: string, e: React.MouseEvent) {
    pop({
      kind: "folder",
      row: folderIndex.get(key)!,
      path: pathLabel(key),
      point: at(e),
    });
  }
  const folderLabel = ru ? "Изменить папку" : "Edit folder";
  const removeFavorite = ru ? "Убрать из избранного" : "Remove from favorites";
  const paletteLabel = ru ? "Команды и переходы" : "Commands and navigation";
  const moveLabel = ru ? "Переместить в папку" : "Move to folder";
  const filterLabel = ru ? "Фильтры поиска" : "Search filters";
  const savedLabel = ru ? "Сохранённый поиск" : "Saved searches";
  function searchLabel(search: SavedSearch) {
    const {
      folder,
      from,
      to,
      fileType,
      author: creator,
    } = search.filters ?? {};
    return [
      search.query,
      folder &&
        (validDestination(folder)
          ? pathLabel(folder)
          : ru
            ? "Удалённая папка"
            : "Deleted folder"),
      (from || to) && [from || "…", to || "…"].join(" – "),
      fileType && "." + fileType,
      creator && author(creator),
      search.filters?.tag && "#" + search.filters.tag,
      search.filters?.color && colorName(search.filters.color, ru),
    ]
      .filter(Boolean)
      .join(" · ");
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
  function renderPopup() {
    if (!popup) return null;
    let actions: Action[] = [];
    let title = moreLabel;
    let point: Point | undefined;
    const open = (key: string) => {
      reveal(key);
      go(key);
    };
    if (popup.kind === "commands") {
      title = paletteLabel;
      const group = ru ? "Действия" : "Actions";
      actions = [
        {
          icon: SquarePen,
          label: t[35],
          hint: shortcutLabel(shortcuts.newCard),
          run: () => edit(),
          group,
        },
        { icon: FolderPlus, label: t[14], run: () => folderEditor() },
        {
          icon: Search,
          label: t[30],
          hint: shortcutLabel(shortcuts.search),
          run: () => {
            S(true);
            setTimeout(() => input.current?.focus(), 30);
          },
        },
        {
          icon: SlidersHorizontal,
          label: filterLabel,
          group,
          run: () => setFiltersOpen(true),
        },
        {
          icon: PanelLeft,
          label: t[61],
          hint: shortcutLabel(shortcuts.sidebar),
          run: () => S(!side),
        },
        {
          icon: Settings,
          label: t[7],
          hint: shortcutLabel(shortcuts.settings),
          run: () => {
            choosePage("general");
            M("settings");
          },
        },
        {
          icon: Command,
          label: ru ? "Сочетания клавиш" : "Keyboard shortcuts",
          run: () => {
            choosePage("shortcuts");
            M("settings");
          },
        },
        ...searches.map((search) => ({
          icon: Search,
          label: searchLabel(search),
          group: savedLabel,
          run: () => openSavedSearch(search),
        })),
        ...views.map((key, i) => ({
          icon: icons[i],
          label: labels[i],
          run: () => open(key),
          group: ru ? "Разделы" : "Views",
        })),
        {
          icon: Trash2,
          label: ru ? "Корзина" : "Trash",
          run: () => showTrash(true),
        },
        ...folders.map(([key]) => ({
          icon: Folder,
          label: pathLabel(key),
          run: () => open(key),
          group: t[6],
        })),
        ...items.map((card) => ({
          icon: types[card.type],
          label: card.name,
          hint: pathLabel(card.folder),
          group: t[59],
          run: () => {
            open(card.folder);
            I(card.id);
          },
        })),
      ];
    } else if (popup.kind === "bulkMove") {
      const picked = [...selection.picked.values()];
      point = popup.point;
      title = ru
        ? `Переместить выбранное (${picked.length})`
        : `Move selected (${picked.length})`;
      actions = ["inbox", ...folders.map(([key]) => key)]
        .filter((key) => picked.some(({ card }) => card.folder !== key))
        .map((key) => ({
          icon: Folder,
          label: pathLabel(key),
          run: () => void moveSelected(key),
        }));
      if (point)
        actions.push({
          icon: Trash2,
          danger: true,
          label: ru ? "Удалить выбранное" : "Delete selected",
          run: () => askRemove(),
        });
    } else if (popup.kind === "folder") {
      const [key] = popup.row;
      if (!folderIndex.has(key)) return null;
      point = popup.point;
      actions = [
        {
          icon: FolderOpen,
          label: ru ? "Открыть" : "Open folder",
          run: () => open(key),
        },
        {
          icon: Star,
          label: favorites.includes(key)
            ? removeFavorite
            : ru
              ? "Добавить в избранное"
              : "Add to favorites",
          run: () => toggleFavorite(key),
        },
        {
          icon: FolderPlus,
          label: t[76],
          run: () => folderEditor(undefined, key),
        },
        { icon: Pencil, label: folderLabel, run: () => folderEditor(key) },
        {
          icon: Trash2,
          label: ru ? "Удалить папку" : "Delete folder",
          danger: true,
          run: () => setFolderDeletion(popup),
        },
      ];
    } else {
      const card = items.find((a) => a.id === popup.key);
      if (card && popup.kind === "move") {
        title = moveLabel;
        actions = ["inbox", ...folders.map((f) => f[0])]
          .filter((k) => k !== card.folder)
          .map((key) => ({
            icon: Folder,
            label: pathLabel(key),
            run: () => moveCard(card, key),
          }));
      } else if (card) {
        point = popup.point;
        actions = [
          { icon: Pencil, label: t[62], run: () => edit(card) },
          {
            icon: Pin,
            label: t[card.pin ? 46 : 45],
            run: () => commit({ ...card, pin: !card.pin }),
          },
          {
            icon: Star,
            label: card.star
              ? ru
                ? "Убрать из важного"
                : "Remove from Important"
              : ru
                ? "Отметить важным"
                : "Mark as important",
            run: () => commit({ ...card, star: !card.star }),
          },
          {
            icon: FolderInput,
            label: moveLabel,
            run: () => pop({ kind: "move", key: card.id }),
          },
          {
            icon: FileDown,
            label: ru ? "Экспорт в Markdown" : "Export to Markdown",
            run: () => {
              try {
                exportMarkdown(card, pathLabel(card.folder), items, ru);
              } catch {
                E(
                  ru
                    ? "Не удалось подготовить файл Markdown."
                    : "Could not prepare the Markdown file.",
                );
              }
            },
          },
          {
            icon: Trash2,
            label: t[27],
            danger: true,
            run: () => askRemove(card),
          },
        ];
        if (!folders.length)
          actions = actions.filter((a) => a.icon !== FolderInput);
      }
    }
    return (
      <Actions
        key={popup.kind}
        ru={ru}
        title={title}
        actions={actions}
        point={point}
        close={() => pop(null)}
        onSearch={
          popup.kind === "commands"
            ? (term) => {
                Q(term);
                F(9);
                I(null);
              }
            : undefined
        }
      />
    );
  }
  const historyButtons = [ArrowLeft, ArrowRight].map((Icon, i) => {
    const direction = i ? 1 : -1;
    let p = nav.pos + direction;
    while (nav.stack[p] && (!validView(nav.stack[p]) || nav.stack[p] === view))
      p += direction;
    return (
      <button
        key={i}
        title={t[72 + i]}
        disabled={!nav.stack[p]}
        onClick={() => go(nav.stack[p], p)}
      >
        <Icon />
      </button>
    );
  });
  function openRelated(match: Card) {
    reveal(match.folder);
    go(match.folder);
    I(match.id);
  }
  const x = selected;
  const writing = modal === "edit" || modal === "folder";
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
      <aside hidden={!side || modal === "settings"}>
        {window.storageDesktop && (
          <Grip
            side="left"
            resize={desktop.resize}
            label={ru ? "Ширина меню" : "Sidebar width"}
          />
        )}
        <header className="brandBar">
          <span className="brandMark">
            <Layers />
          </span>
          <b>Storage</b>
          <button title={t[61]} onClick={() => S(false)}>
            <PanelLeft />
          </button>
        </header>
        <div className="searchLine">
          <label className="search">
            <Search />
            <input
              ref={input}
              maxLength={250}
              value={q}
              onChange={(e) => {
                Q(e.target.value);
                I(null);
                F(9);
              }}
              placeholder={t[8]}
            />
            {q ? (
              <button onClick={() => Q("")}>
                <X />
              </button>
            ) : (
              <kbd>{shortcutLabel(shortcuts.search)}</kbd>
            )}
          </label>
          <button disabled={writing} title={t[35]} onClick={() => edit()}>
            <SquarePen />
          </button>
        </div>
        <nav>
          {views.map((k, i) => {
            if (prefs[`hide:${k}`]) return null;
            const Icon = icons[i];
            return (
              <button
                key={k}
                {...(k === "inbox" ? drag.target(k) : {})}
                className={view === k && !searching ? "active" : ""}
                onClick={() => go(k)}
              >
                <Icon />
                {labels[i]}
                <small>
                  {(prefs.counts &&
                    !["activity", "calendar"].includes(k) &&
                    items.filter((y) => matches(y, k)).length) ||
                    ""}
                </small>
              </button>
            );
          })}
          {!prefs["hide:trash"] && (
            <button disabled={writing || busy} onClick={() => showTrash(true)}>
              <Trash2 />
              {ru ? "Корзина" : "Trash"}
            </button>
          )}
          {searches.length > 0 && (
            <>
              <h4>{savedLabel}</h4>
              {searches.map((s, i) => (
                <div
                  className={"folder " + (savedIndex === i ? "active" : "")}
                  key={i}
                >
                  <button
                    title={searchLabel(s)}
                    onClick={() => openSavedSearch(s)}
                  >
                    <Search />
                    <span>{searchLabel(s)}</span>
                    {s.filter !== 9 && <small>{t[s.filter]}</small>}
                  </button>
                  <button title={unpinLabel} onClick={() => saveQuery(i)}>
                    <X />
                  </button>
                </div>
              ))}
            </>
          )}
          {!!favorites.length && (
            <>
              <h4>{ru ? "Избранные папки" : "Favorite folders"}</h4>
              {favorites.map((key) => (
                <button
                  key={key}
                  className={
                    "favoriteFolder" +
                    (!searching && view === key ? " active" : "")
                  }
                  title={pathLabel(key)}
                  onClick={() => {
                    reveal(key);
                    go(key);
                  }}
                  onContextMenu={(event) =>
                    !writing && !busy && openFolderMenu(key, event)
                  }
                  {...drag.target(key)}
                >
                  <Star />
                  <span>{pathLabel(key)}</span>
                </button>
              ))}
            </>
          )}
          <FolderTree
            folders={folders}
            collapsed={collapsed}
            view={view}
            searching={searching}
            writing={writing}
            lang={lang}
            moreLabel={moreLabel}
            drag={drag}
            open={go}
            menu={openFolderMenu}
            create={() => folderEditor()}
            toggle={(key) =>
              C((old) =>
                old.includes(key)
                  ? old.filter((item) => item !== key)
                  : [...old, key],
              )
            }
          />
        </nav>
        <footer>
          <button
            disabled={writing}
            onClick={() => {
              choosePage("general");
              M("settings");
            }}
          >
            <Settings />
            {t[7]}
            {desktop.release?.available && (
              <span className="blue" title={desktop.release.available}>
                ↑ {ru ? "Обновить" : "Update"}
              </span>
            )}
          </button>
          <small>
            <i />
            {t[64]}
          </small>
        </footer>
      </aside>
      <div className="workspace" hidden={modal === "settings"}>
        <header>
          {!side && (
            <button title={t[61]} onClick={() => S(true)}>
              <PanelLeft />
            </button>
          )}
          {historyButtons}
          <span className="crumb">{name(current?.[2]) || "Storage"}</span>
          <span className="slash">/</span>
          <b>{title}</b>
          <div className="actions">
            <button
              disabled={writing}
              title={filterLabel}
              aria-expanded={filtersOpen}
              aria-controls="search-filters"
              onClick={() => setFiltersOpen((open) => !open)}
            >
              <SlidersHorizontal className={filtersActive ? "blue" : ""} />
            </button>
            <button
              disabled={writing}
              className="commandLink"
              title={
                paletteLabel + " (" + shortcutLabel(shortcuts.commands) + ")"
              }
              onClick={() => pop({ kind: "commands" })}
            >
              <Command />
              <kbd>{shortcutLabel(shortcuts.commands)}</kbd>
            </button>
            <button
              disabled={writing}
              title={reminderLabel}
              aria-label={reminderLabel}
              onClick={() => {
                updateNow(Date.now());
                M("alarms");
              }}
            >
              <Bell className={past.length ? "alarm" : ""} />
              {past.length || null}
            </button>
            {!activity && !modal && (
              <button
                disabled={!x && !rows.length}
                title={t[74]}
                onClick={() => I(x ? null : rows[0]?.id)}
              >
                <PanelRight className={x ? "blue" : ""} />
              </button>
            )}
          </div>
        </header>
        <div className="body">
          <article
            onDragOver={(e) => {
              if (
                (inboxInfo || organizing) &&
                !activity &&
                e.dataTransfer.types.includes("Files")
              ) {
                e.preventDefault();
                setDragging(true);
              }
            }}
            onDragLeave={(e) => {
              if (!e.currentTarget.contains(e.relatedTarget as Node | null))
                setDragging(false);
            }}
            onDrop={(e) => {
              e.preventDefault();
              setDragging(false);
              if (!activity) importFiles(e.dataTransfer.files);
            }}
          >
            {dragging && (
              <div className="dropOverlay">
                {lang === "en"
                  ? "Drop files to create a card"
                  : "Отпустите файлы, чтобы создать карточку"}
              </div>
            )}
            <div className="scroll">
              <div className="content">
                <div className="heading tracking-tight">
                  <h1>{title}</h1>
                  {!activity && !writing && (
                    <button className="primary" onClick={() => edit()}>
                      <Plus />
                      {t[60]}
                    </button>
                  )}
                </div>
                {filesPage && (
                  <div className="fileModes">
                    <button
                      disabled={writing || busy}
                      aria-pressed={!organizing}
                      onClick={() => switchFiles(null)}
                    >
                      {ru ? "Все файлы" : "All files"}
                    </button>
                    <button
                      disabled={writing || busy}
                      aria-pressed={organizing}
                      onClick={() => switchFiles(container ?? "")}
                    >
                      <Folder />
                      {ru ? "По папкам" : "By folder"}
                    </button>
                  </div>
                )}
                {filtersOpen && !writing && (
                  <SearchFilterPanel
                    tags={[
                      ...new Set(items.flatMap((card) => card.tags ?? [])),
                    ].sort((a, b) => a.localeCompare(b, lang))}
                    lang={lang}
                    filters={searchFilters}
                    invalidRange={invalidRange}
                    folders={[
                      ["inbox", t[0]],
                      ...folders.map(([key]): [string, string] => [
                        key,
                        pathLabel(key),
                      ]),
                    ]}
                    authors={[...new Set(items.map((card) => card.author))]
                      .sort((a, b) => author(a).localeCompare(author(b), lang))
                      .map((key) => [key, author(key)])}
                    fileTypes={[
                      ...new Set(
                        items.flatMap((card) =>
                          card.files.map((file) => fileExtension(file.name)),
                        ),
                      ),
                    ]
                      .filter(
                        (extension) => extension && extension.length <= 60,
                      )
                      .sort()
                      .map((extension) => [extension, "." + extension])}
                    change={(next) => {
                      setSearchFilters(next);
                      I(null);
                    }}
                  />
                )}
                {!activity ? (
                  <>
                    {organizing ? (
                      <FileFolders
                        cards={rows}
                        layout={fileLayout}
                        current={container ?? ""}
                        select={switchFiles}
                        ru={ru}
                        token={previewToken}
                        disabled={busy || writing}
                        open={I}
                        ask={ask}
                        save={commit}
                        add={(list) => importFiles(list)}
                        configure={async (layout) => {
                          if (live)
                            applyRemote(await api("fileLayout", layout));
                          else if (
                            !(await save(
                              {
                                ...db,
                                fileLayout: {
                                  ...layout,
                                  version: layout.version + 1,
                                },
                              },
                              true,
                            ))
                          )
                            throw Error(t[57]);
                        }}
                      />
                    ) : board ? (
                      <TaskBoard
                        layout={db.boardLayout ?? { version: 0, columns: [] }}
                        configure={async (layout) => {
                          if (live)
                            applyRemote(await api("boardLayout", layout));
                          else if (
                            !(await save(
                              {
                                ...db,
                                boardLayout: {
                                  ...layout,
                                  version: layout.version + 1,
                                },
                              },
                              true,
                            ))
                          )
                            throw Error(t[57]);
                        }}
                        cards={rows}
                        ru={ru}
                        selected={id}
                        open={I}
                        disabled={writing || busy}
                        save={commit}
                      />
                    ) : calendar ? (
                      <Calendar
                        lang={lang}
                        items={items}
                        selected={selectedDay}
                        select={(date) => {
                          selectDay(date);
                          I(null);
                        }}
                      />
                    ) : (
                      <div className="toolbar">
                        {[9, 32, 31, 33].map((n, i) => (
                          <button
                            className={filter === n ? "active" : ""}
                            key={n}
                            onClick={() => {
                              F(n);
                              I(null);
                            }}
                          >
                            {t[[9, 10, 3, 4][i]]}
                          </button>
                        ))}
                        <div className="actions">
                          {searching && !invalidRange && (
                            <button
                              title={
                                savedIndex === -1
                                  ? ru
                                    ? "Сохранить поиск"
                                    : "Save search"
                                  : unpinLabel
                              }
                              onClick={() => saveQuery(savedIndex)}
                            >
                              <Pin
                                className={savedIndex !== -1 ? "blue" : ""}
                              />
                            </button>
                          )}
                          {[List, LayoutGrid].map((Icon, i) => (
                            <button
                              key={i}
                              aria-label={i ? "Grid" : "List"}
                              className={grid === !!i ? "active" : ""}
                              onClick={() => G(!!i)}
                            >
                              <Icon />
                            </button>
                          ))}
                          <SelectionButton
                            lang={lang}
                            enabled={selection.enabled}
                            disabled={writing || busy || !rows.length}
                            toggle={() => {
                              if (selection.enabled) selection.clear();
                              else {
                                selection.enable(true);
                                I(null);
                              }
                            }}
                          />
                        </div>
                      </div>
                    )}
                    {selection.enabled && !writing && (
                      <SelectionBar
                        lang={lang}
                        count={selection.picked.size}
                        busy={busy}
                        move={() => pop({ kind: "bulkMove" })}
                        remove={() => askRemove()}
                        clear={selection.clear}
                      />
                    )}
                    {!searching && current && db.folderNotes?.[view] && (
                      <details className="folderNotes" key={view}>
                        <summary>
                          {ru ? "Заметки папки" : "Folder notes"}
                        </summary>
                        <p>{db.folderNotes[view]}</p>
                        <button
                          disabled={writing || busy}
                          onClick={() => folderEditor(view)}
                        >
                          <Pencil />
                          {folderLabel}
                        </button>
                      </details>
                    )}
                    {!board &&
                      !organizing &&
                      groups.map(([label, cards]) => (
                        <React.Fragment key={label}>
                          {group(label, cards)}
                        </React.Fragment>
                      ))}
                    {!board &&
                      !organizing &&
                      !rows.length &&
                      (inboxInfo &&
                      !searching &&
                      filter === 9 &&
                      (current || ["inbox", "files"].includes(view)) ? (
                        <div className="capture">
                          <FolderOpen />
                          <h2>
                            {lang === "en"
                              ? "Drop files here"
                              : "Перетащите файлы сюда"}
                          </h2>
                          <p>
                            {lang === "en"
                              ? "Keep related files together in one card, or start with a note."
                              : "Объедините файлы в одной карточке или начните с заметки."}
                          </p>
                          <button
                            onClick={() =>
                              document.getElementById("import-picker")?.click()
                            }
                          >
                            <Paperclip />
                            {t[54]}
                          </button>
                          <input
                            hidden
                            type="file"
                            multiple
                            id="import-picker"
                            onChange={(e) => {
                              importFiles(e.target.files);
                              e.target.value = "";
                            }}
                          />
                        </div>
                      ) : (
                        <p>
                          {showingDuplicates && filter === 9
                            ? ru
                              ? "Точных дубликатов вложений нет"
                              : "No exact duplicate attachments"
                            : t[29]}
                        </p>
                      ))}
                  </>
                ) : (
                  activityRows(events).map((y, i) => {
                    const card = y.folderEvent
                      ? undefined
                      : items.find((z) => z.id === y.id);
                    const destination = y.folderEvent
                      ? String(y.id)
                      : card?.folder;
                    return (
                      <div className="event" key={y.seq ?? i}>
                        <History />
                        <button
                          disabled={
                            !destination ||
                            (y.folderEvent && !folderIndex.has(destination))
                          }
                          onClick={() => {
                            if (!destination) return;
                            reveal(destination);
                            go(validView(destination) ? destination : "inbox");
                            if (card) I(card.id);
                          }}
                        >
                          <strong>{y.name}</strong>
                          <small>
                            {author(y.author)}
                            {y.model ? " · " + y.model : ""} ·{" "}
                            {y.restored && y.action === 50
                              ? ru
                                ? "Восстановлено"
                                : "Restored"
                              : y.batchMove
                                ? ru
                                  ? "Перемещено"
                                  : "Moved"
                                : t[y.action]}{" "}
                            · {when(y.time)}
                          </small>
                        </button>
                        {live && !y.folderEvent && y.seq && (
                          <button onClick={() => reviewEvent(y.seq!)}>
                            {y.operationId
                              ? ru
                                ? "Операция"
                                : "Operation"
                              : ru
                                ? "Версии"
                                : "Versions"}
                          </button>
                        )}
                        {!y.folderEvent && y.recoverable && !y.operationId && (
                          <button
                            title={
                              lang === "en"
                                ? "Open previous version as a new card"
                                : "Открыть предыдущую версию как новую карточку"
                            }
                            onClick={async () => {
                              try {
                                const old = await api("previous", {
                                  seq: y.seq,
                                });
                                edit({
                                  ...old,
                                  id: uid(),
                                  time: undefined,
                                  author: "You",
                                });
                              } catch (e) {
                                E(e.message);
                              }
                            }}
                          >
                            <History />
                            {lang === "en" ? "Recover copy" : "Вернуть копию"}
                          </button>
                        )}
                        {i === 0 &&
                          !y.folderEvent &&
                          !y.batchMove &&
                          db.undo && (
                            <button onClick={undo}>
                              <Undo2 />
                              {t[28]}
                            </button>
                          )}
                      </div>
                    );
                  })
                )}
              </div>
            </div>
            {!activity && !calendar && !writing && (
              <div className="quick">
                <input
                  maxLength={512}
                  readOnly={busy}
                  value={quick}
                  placeholder={ru ? "Добавить запись…" : "Add an item…"}
                  aria-label={t[35]}
                  onChange={(e) => setQuick(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.nativeEvent.isComposing || e.repeat || busy) return;
                    if (matchesShortcut(e.nativeEvent, shortcuts.expandQuick)) {
                      e.preventDefault();
                      expandQuick();
                    } else if (
                      e.key === "Enter" &&
                      !e.ctrlKey &&
                      !e.altKey &&
                      !e.metaKey &&
                      !e.shiftKey
                    ) {
                      e.preventDefault();
                      void addQuick();
                    }
                  }}
                />
                <div className="quickTools">
                  <button
                    title={t[41]}
                    disabled={busy}
                    onClick={() => {
                      expandQuick();
                      setTimeout(() => chooser.current?.click(), 30);
                    }}
                  >
                    <Paperclip />
                  </button>
                  <button
                    title={
                      ru
                        ? "Открыть редактор (" +
                          shortcutLabel(shortcuts.expandQuick) +
                          ")"
                        : "Expand editor (" +
                          shortcutLabel(shortcuts.expandQuick) +
                          ")"
                    }
                    disabled={busy}
                    onClick={expandQuick}
                  >
                    <Expand />
                  </button>
                  <span className="destination">
                    <Folder />
                    {name(folder)}
                  </span>
                  {view === "today" ||
                  view === "tasks" ||
                  board ||
                  quickKind === 33 ? (
                    <span className="kind">{t[quickKind]}</span>
                  ) : (
                    <button
                      disabled={busy}
                      title={ru ? "Сменить тип записи" : "Switch item type"}
                      onClick={() =>
                        setOverrideKind(quickKind === 31 ? 32 : 31)
                      }
                    >
                      <ArrowLeftRight />
                      {t[quickKind]}
                    </button>
                  )}
                  <button
                    disabled={busy}
                    className="round"
                    title={ru ? "Добавить (Enter)" : "Add (Enter)"}
                    onClick={() => void addQuick()}
                  >
                    <ArrowUp />
                  </button>
                </div>
              </div>
            )}
          </article>
          {x && !activity && !modal && (
            <CardDetails
              onTag={(tag) =>
                openSavedSearch({
                  query: "",
                  filter: 9,
                  grid: false,
                  filters: { tag },
                })
              }
              card={x}
              desktop={desktop}
              lang={lang}
              folder={name(x.folder)}
              modified={when(x.time)}
              reminderTime={reminderTime}
              mark={mark(x)}
              star={star(x)}
              steps={steps(x, false)}
              links={
                <CardLinks
                  card={x}
                  cards={items}
                  ru={ru}
                  pathLabel={pathLabel}
                  open={openRelated}
                />
              }
              similar={
                <SimilarCards
                  card={x}
                  cards={items}
                  lang={lang}
                  pathLabel={pathLabel}
                  open={openRelated}
                />
              }
              attachments={
                <CardAttachments
                  files={x.files}
                  lang={lang}
                  token={previewToken}
                  download={downloadAttachment}
                />
              }
              onPin={() => commit({ ...x, pin: !x.pin })}
              onClose={() => I(null)}
              onEdit={() => edit(x)}
              moreLabel={moreLabel}
              onMore={(e) => pop({ kind: "card", key: x.id, point: at(e) })}
            />
          )}
        </div>
      </div>
      {popup && !writing && renderPopup()}
      {confirmation && (
        <ConfirmDialog request={confirmation} ru={ru} close={() => ask(null)} />
      )}
      {trashOpen && (
        <TrashDialog
          key={db.rev}
          db={db}
          ru={ru}
          load={live ? api : undefined}
          path={(key) =>
            validDestination(key)
              ? pathLabel(key)
              : ru
                ? "Папка удалена → Входящие"
                : "Folder deleted → Inbox"
          }
          restore={restoreCard}
          close={() => showTrash(false)}
        />
      )}
      {reviewSeq !== null && (
        <OperationDialog
          seq={reviewSeq}
          lang={lang}
          api={api}
          path={pathLabel}
          close={() => reviewEvent(null)}
          recover={(old) => {
            reviewEvent(null);
            edit({ ...old, id: uid(), time: undefined, author: "You" });
          }}
          undo={async (seq, count) => {
            applyRemote(
              await api("undoOperation", {
                seq,
                count,
                rev: db.rev,
                delta: true,
              }),
            );
            I(null);
          }}
        />
      )}
      {folderDeletion && (
        <FolderDelete
          lang={lang}
          path={folderDeletion.path}
          issue={folderDeletionIssue}
          busy={busy}
          close={() => setFolderDeletion(null)}
          remove={deleteFolder}
        />
      )}
      {modal === "settings" && (
        <SettingsPanel
          sidebarLabels={[...labels, ru ? "Корзина" : "Trash"]}
          lang={lang}
          prefs={prefs}
          toggle={toggle}
          settingsPage={settingsPage}
          choosePage={choosePage}
          live={live}
          desktop={desktop}
          inboxInfo={inboxInfo}
          reminderLabel={reminderLabel}
          paletteLabel={paletteLabel}
          shortcuts={shortcuts}
          updateShortcuts={async (next) => {
            if (live && !(await change("shortcuts", { shortcuts: next })))
              return;
            if (!live) saveShortcuts(next);
            setShortcuts(next);
          }}
          busy={busy}
          close={() => M("")}
          setLanguage={async (code) => {
            if (!live || (await change("language", { language: code })))
              language(code);
          }}
          openInbox={() => api("openInbox").catch((e) => E(e.message))}
          resetDemo={() =>
            ask({
              title: t[40],
              action: t[39],
              accept: () => {
                save(seed());
                N({ stack: ["studio"], pos: 0 });
                go("studio", 0);
                I(1);
                M("");
              },
            })
          }
        />
      )}
      {modal && modal !== "settings" && (
        <div
          className={"surface " + (modal === "folder" ? "folderEdit" : modal)}
          role="region"
          aria-label={
            modal === "folder"
              ? t[14]
              : modal === "alarms"
                ? reminderLabel
                : t[35]
          }
        >
          <header>
            <b>
              {modal === "alarms"
                ? reminderLabel
                : modal === "folder"
                  ? original
                    ? folderLabel
                    : t[14]
                  : items.some((y) => y.id === draft.id)
                    ? t[62]
                    : t[35]}
            </b>
            <button title={t[44]} disabled={busy} onClick={() => M("")}>
              {modal === "settings" ? (
                <>
                  <ArrowLeft />
                  {ru ? "К библиотеке" : "Back to library"}
                </>
              ) : (
                <X />
              )}
            </button>
          </header>
          {modal === "alarms" ? (
            <div className="form agenda">
              {deliveryError && (
                <p role="alert">
                  {ru
                    ? "Windows не приняла уведомление. Попробуем снова."
                    : "Windows notification failed. Storage will retry."}
                </p>
              )}
              {!prefs.notifications && (
                <small>
                  {ru
                    ? "Уведомления Windows выключены"
                    : "Windows notifications are off"}
                </small>
              )}
              {alarms.length === 0 && (
                <p>
                  {ru
                    ? "Напоминаний пока нет. Укажите дату и время в карточке."
                    : "No reminders yet. Set a date and time when editing a card."}
                </p>
              )}
              {(
                [
                  [ru ? "Прошедшие" : "Earlier", past.slice().reverse()],
                  [ru ? "Предстоящие" : "Upcoming", upcoming],
                ] as [string, (Card & { remind: string })[]][]
              ).map(
                ([label, group]) =>
                  group.length > 0 && (
                    <section key={label}>
                      <h4>{label}</h4>
                      {group.map((item) => (
                        <div key={item.id} className="alarmRow">
                          <button
                            onClick={() => {
                              M("");
                              selectDay(localTime(item.remind).slice(0, 10));
                              go("calendar");
                              I(item.id);
                            }}
                          >
                            <strong>{item.name}</strong>
                            <small>
                              {reminderTime(item.remind)} · {name(item.folder)}
                            </small>
                          </button>
                          <button
                            title={ru ? "Снять напоминание" : "Clear reminder"}
                            onClick={() => commit({ ...item, remind: "" })}
                          >
                            <X />
                          </button>
                        </div>
                      ))}
                    </section>
                  ),
              )}
            </div>
          ) : (
            <EditorForm
              links={
                <LinkEditor
                  card={draft}
                  cards={items}
                  ru={ru}
                  pathLabel={pathLabel}
                  change={(linkedIds) => D({ ...draft, linkedIds })}
                />
              }
              draft={draft}
              update={(next) => {
                if (next.folder !== draft.folder) setMissingDestination(false);
                D(next);
              }}
              missingDestination={missingDestination}
              lang={lang}
              editingCard={modal === "edit"}
              newCard={!items.some((item) => item.id === draft.id)}
              original={original}
              folders={folders}
              pathTo={pathTo}
              pathLabel={pathLabel}
              live={live}
              busy={busy}
              chooser={chooser}
              attach={attach}
              submit={submit}
              cancel={() => M("")}
              steps={steps(draft, true)}
              attachments={
                <CardAttachments
                  files={draft.files}
                  lang={lang}
                  token={previewToken}
                  download={downloadAttachment}
                  remove={(index) =>
                    D({
                      ...draft,
                      files: draft.files.filter((_, i) => i !== index),
                    })
                  }
                />
              }
            />
          )}
        </div>
      )}
      {error && (
        <button className="error" onClick={() => E("")}>
          {error}
        </button>
      )}
    </main>
  );
}
