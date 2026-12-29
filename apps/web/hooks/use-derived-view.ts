import { useEffect, useMemo, useState } from "react";
import type {
  Card,
  Language,
  Search as SavedSearch,
  Snapshot,
} from "../../../packages/contracts";
import { sidebarViews } from "../../../packages/contracts";
import {
  hasSearchFilters,
  modifiedRange,
  type SearchFilters,
} from "../../../packages/contracts/search";
import { searchFilterMatch } from "../components/search-filters";
import { localTime, onDate } from "../features/calendar/calendar";
import { colorName } from "../components/color-label";
import { duplicateAttachments } from "../lib/duplicates";
import { compareCardOrder } from "../lib/order";
import { api, live } from "../lib/api";

export function useDerivedView({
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
  tasksMode = "all",
  onError,
}: {
  db: Snapshot;
  indexRev: number;
  lang: Language;
  t: Record<number, string>;
  view: string;
  q: string;
  searchFilters: SearchFilters;
  filter: number;
  selectedDay: string;
  today: string;
  now: number;
  tasksMode?: "all" | "unsorted";
  onError: (msg: string) => void;
}) {
  const { folders, items } = db;
  const ru = lang === "ru";
  const author = (a: string) => (a === "You" ? t[34] : a);
  const folderIndex = useMemo(
    () => new Map(folders.map((f) => [f[0], f])),
    [folders],
  );
  const validView = (key: string) =>
    key === "trash" ||
    sidebarViews.some((v) => v === key) ||
    folderIndex.has(key);
  const validDestination = (key: string) =>
    key === "inbox" || folderIndex.has(key);
  const labels = [
    t[0],
    t[1],
    t[2],
    t[3],
    ru ? "Доска" : "Board",
    t[82],
    ru ? "Фокус" : "Focus",
    t[4],
    ru ? "Дубликаты" : "Duplicates",
    t[5],
  ];
  const name = (k = "") =>
    k === "trash"
      ? ru
        ? "Корзина"
        : "Trash"
      : folderIndex.get(k)?.[1] ||
        labels[sidebarViews.findIndex((v) => v === k)];
  const formatters = useMemo(
    () => ({
      date: new Intl.DateTimeFormat(lang, { day: "numeric", month: "short" }),
      time: new Intl.DateTimeFormat(lang, {
        hour: "2-digit",
        minute: "2-digit",
        hour12: false,
      }),
      reminderSameYear: new Intl.DateTimeFormat(lang, {
        day: "numeric",
        month: "short",
        hour: "2-digit",
        minute: "2-digit",
        hour12: false,
      }),
      reminderOtherYear: new Intl.DateTimeFormat(lang, {
        year: "numeric",
        day: "numeric",
        month: "short",
        hour: "2-digit",
        minute: "2-digit",
        hour12: false,
      }),
    }),
    [lang],
  );
  const todayStr = new Date(now).toDateString();
  const currentYear = new Date(now).getFullYear();
  const date = (d: string | number) => formatters.date.format(new Date(d));
  const when = (x = 0) => {
    const dt = new Date(x);
    return dt.toDateString() === todayStr
      ? formatters.time.format(dt)
      : formatters.date.format(dt);
  };
  const reminderTime = (value: string | number) => {
    const dt = new Date(value);
    return (
      dt.getFullYear() !== currentYear
        ? formatters.reminderOtherYear
        : formatters.reminderSameYear
    ).format(dt);
  };

  function pathTo(key?: string) {
    const path: string[] = [];
    while (key && !path.includes(key)) {
      path.unshift(key);
      key = folderIndex.get(key)?.[2];
    }
    return path;
  }
  const pathLabel = (key: string) =>
    pathTo(key)
      .map((k) => name(k))
      .join(" / ");

  const query = q.trim();
  const filtersActive = hasSearchFilters(searchFilters);
  const searching = !!query || filtersActive;
  const invalidRange =
    !!searchFilters.from &&
    !!searchFilters.to &&
    searchFilters.from > searchFilters.to;
  const searchKey = JSON.stringify([query, filter, searchFilters]);

  const current = folders.find((f) => f[0] === view);
  const title = searching ? t[63] : name(view);
  const folder = current ? view : "inbox";
  const calendar = !searching && view === "calendar";
  const focusPage = !searching && view === "focus";
  const board = !searching && view === "board";
  const filesPage = !searching && view === "files";
  const activity = !searching && view === "activity";
  const trash = !searching && view === "trash";
  const duplicates = useMemo(() => duplicateAttachments(items), [items]);
  const showingDuplicates = !searching && view === "duplicates";

  const matches = (x: Card, v: string) =>
    ({
      today:
        !x.done &&
        ((x.due && x.due <= today) ||
          localTime(x.remind).slice(0, 10) === today),
      calendar: onDate(x, selectedDay),
      focus: false,
      duplicates: duplicates.has(x.id),
      stars: x.star,
      tasks: x.type === 31 && (tasksMode !== "unsorted" || x.folder === "inbox"),
      board: x.type === 31,
      files: x.files.length > 0,
    })[v] ?? x.folder === v;

  const [suggestions, setSuggestions] = useState<{
    key: string;
    rev?: number;
    ranks: Map<Card["id"], number>;
  } | null>(null);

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
        if (active) onError(e.message);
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
  const viewOrder = useMemo(() => {
    if (searching) return null;
    const list = db.cardOrder?.[view];
    return list?.length ? new Map(list.map((id, i) => [id, i])) : null;
  }, [searching, db.cardOrder, view]);
  const rows = useMemo(() => {
    const range = modifiedRange(searchFilters);
    const withinFolder = (key: string) =>
      pathTo(key).includes(searchFilters.folder ?? "");
    const normalizedQuery = query.normalize("NFC").toLowerCase();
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
          .includes(normalizedQuery)
      );
    });
    return results
      .filter(
        (x) =>
          filter === 9 || x.type === filter || (filter === 33 && x.files.length),
      )
      .sort(
        (a, b) =>
          (ranks?.get(a.id) ?? 999) - (ranks?.get(b.id) ?? 999) ||
          Number(!!b.pin) - Number(!!a.pin) ||
          Number(!!a.done) - Number(!!b.done) ||
          compareCardOrder(viewOrder, a.id, b.id) ||
          (b.time ?? 0) - (a.time ?? 0),
      );
  }, [
    items,
    searching,
    view,
    today,
    selectedDay,
    duplicates,
    invalidRange,
    searchFilters,
    query,
    ranks,
    filter,
    tasksMode,
    viewOrder,
    folderIndex,
    lang,
  ]);
  const isToday = view === "today" && !searching;
  const groups = useMemo(() => {
    const overdue = (x: Card) => x.due && x.due < today;
    return isToday
      ? ([
          [56, rows.filter(overdue)],
          [1, rows.filter((x) => !overdue(x))],
        ] as const)
      : ([
          [11, rows.filter((x) => x.pin)],
          [rows.some((x) => x.pin) ? 12 : 59, rows.filter((x) => !x.pin)],
        ] as const);
  }, [isToday, rows, today]);

  const unsortedTasksCount = useMemo(
    () => items.filter((x) => x.type === 31 && x.folder === "inbox").length,
    [items],
  );
  const { alarms, past, upcoming } = useMemo(() => {
    const list = items
      .filter((x): x is Card & { remind: string } => !!x.remind && !x.done)
      .sort((a, b) => Date.parse(a.remind) - Date.parse(b.remind));
    const p = list.filter((x) => Date.parse(x.remind) <= now);
    return { alarms: list, past: p, upcoming: list.slice(p.length) };
  }, [items, now]);

  function searchLabel(search: SavedSearch) {
    const {
      folder: f,
      from,
      to,
      fileType,
      author: creator,
    } = search.filters ?? {};
    return [
      search.query,
      f &&
        (validDestination(f)
          ? pathLabel(f)
          : ru
            ? "Удалённая папка"
            : "Deleted folder"),
      (from || to) && [from || "…", to || "…"].join(" – "),
      fileType && "." + fileType,
      creator && author(creator),
      search.filters?.tag && "#" + search.filters.tag,
      search.filters?.color && colorName(search.filters.color, ru),
      search.filters?.status &&
        (search.filters.status === "done"
          ? ru
            ? "Завершённые"
            : "Completed"
          : ru
            ? "Активные"
            : "Open"),
    ]
      .filter(Boolean)
      .join(" · ");
  }

  return {
    ru,
    author,
    folderIndex,
    validView,
    validDestination,
    labels,
    name,
    date,
    when,
    reminderTime,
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
    focusPage,
    board,
    filesPage,
    activity,
    trash,
    duplicates,
    showingDuplicates,
    unsortedTasksCount,
    matches,
    rows,
    groups,
    alarms,
    past,
    upcoming,
    searchLabel,
  };
}
