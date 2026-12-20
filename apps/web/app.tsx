import { Choice, DateField } from "./inputs";
import { Keyboard, Palette, SlidersHorizontal, Bot } from "lucide-react";
import { Actions, type Action, type Point } from "./commands";
import { Ellipsis, FolderInput, FolderPlus, Command } from "lucide-react";
import { Grip, useDesktop } from "./desktop";
import "./style.css";
import "./workspace.css";
import type {
  Snapshot,
  Preferences,
  Language,
  Card,
  Attachment,
  Search as SavedSearch,
  Step,
} from "../../packages/contracts";
import React, { useState as use, useEffect, useRef } from "react";
import { createRoot } from "react-dom/client";
import {
  Link2,
  Layers,
  ArrowLeft,
  ArrowRight,
  SquarePen,
  ArrowLeftRight,
  Expand,
  PanelLeft,
  PanelRight,
  ChevronRight,
  Search,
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
  FileText,
  Image,
  Circle,
  CalendarDays,
  Trash2,
  Undo2,
  ArrowUp,
  HardDrive,
  User,
  Clock3,
  Download,
  CheckCircle2,
  LayoutGrid,
  List,
  Pencil,
} from "lucide-react";
import { seed, words, day, art } from "./data";
import { Bell } from "lucide-react";
import { Calendar, localTime, onDate } from "./calendar";
const icons = [Inbox, Sun, Star, SquareCheckBig, CalendarDays, Images, History],
  views = ["inbox", "today", "stars", "tasks", "calendar", "files", "activity"],
  labels = [0, 1, 2, 3, 82, 4, 5],
  types: Record<number, typeof Circle> = {
    31: Circle,
    32: FileText,
    33: Image,
  };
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
const uid = () => crypto.randomUUID();
if (window.storageDesktop) document.documentElement.classList.add("desktop");
const root = createRoot(document.getElementById("root")!);
const live = location.protocol === "http:";
const start = live ? "inbox" : "studio";
let request: IDBOpenDBRequest;
const token = window.storageDesktop
  ? "desktop"
  : location.hash.slice(1) || sessionStorage.token || "";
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
function Preview({ file }: { file: Attachment }) {
  const [src, setSrc] = use("");
  useEffect(() => {
    let url: string | undefined,
      closed = false;
    async function load() {
      if (file.local) url = URL.createObjectURL(file.local);
      else {
        const response = await fetch("/preview/" + file.hash, {
          headers: { Authorization: "Bearer " + token },
        });
        if (!response.ok) return;
        const blob = await response.blob();
        if (closed) return;
        url = URL.createObjectURL(blob);
      }
      setSrc(url);
    }
    load().catch(() => setSrc(""));
    return () => {
      closed = true;
      if (url) URL.revokeObjectURL(url);
    };
  }, [file.hash, file.local]);
  return src ? <img alt={file.name} src={src} /> : null;
}
function Description({
  body,
  placeholder,
  ru,
}: {
  body: string;
  placeholder: string;
  ru: boolean;
}) {
  const [status, setStatus] = use("idle");
  const last = body.trimEnd().split("\n").at(-1)?.trim() || "";
  const thread =
    /^\[([^\]\r\n]{1,240})\]\(t3-thread:\/\/v2\/[a-z0-9_-]{1,100}\/[a-z0-9_-]{1,100}\)$/i.exec(
      last,
    );
  if (!thread) return <p>{body || placeholder}</p>;
  const intro = body.trimEnd().slice(0, -last.length).trimEnd();
  return (
    <>
      {intro && <p>{intro}</p>}
      <button
        type="button"
        className="threadLink"
        title={last}
        onClick={async () => {
          try {
            await navigator.clipboard.writeText(last);
            setStatus("copied");
          } catch {
            setStatus("select");
          }
        }}
      >
        <Link2 />
        <span>
          {thread[1]}
          <small>
            {status === "copied"
              ? ru
                ? "Скопировано"
                : "Copied"
              : ru
                ? "Копировать ссылку T3"
                : "Copy T3 thread link"}
          </small>
        </span>
      </button>
      {status === "select" && (
        <input
          aria-label="T3"
          readOnly
          autoFocus
          onFocus={(e) => e.target.select()}
          value={last}
        />
      )}
    </>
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
  const [deliveryError, deliveryStatus] = use(initial.notificationError);
  const [popup, pop] = use<
    | { kind: "commands" }
    | { kind: "folder"; key: string; point: Point }
    | { kind: "card" | "move"; key: Card["id"]; point?: Point }
    | null
  >(null);
  const [original, setOriginal] = use<Snapshot["folders"][number] | null>(null);
  const [settingsPage, choosePage] = use("general");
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
  const name = (k = "") =>
    folderIndex.get(k)?.[1] || t[labels[views.indexOf(k)]];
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
  const selected = items.find((x) => x.id === id),
    current = folders.find((f) => f[0] === view),
    title = q ? t[63] : name(view);
  const folder = current ? view : "inbox";
  const calendar = !q && view === "calendar";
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
  const matches = (x: Card, v: string) =>
    ({
      today:
        !x.done &&
        ((x.due && x.due <= today) ||
          localTime(x.remind).slice(0, 10) === today),
      calendar: onDate(x, selectedDay),
      stars: x.star,
      tasks: x.type === 31,
      files: x.files.length > 0,
    })[v] ?? x.folder === v;
  const [suggestions, setSuggestions] = use<{
    q: string;
    rev?: number;
    ranks: Map<Card["id"], number>;
  } | null>(null);
  useEffect(() => {
    if (!live || !q.trim()) return;
    let active = true;
    const timer = setTimeout(async () => {
      try {
        const found = await api("search", { query: q.trim(), limit: 50 });
        if (active)
          setSuggestions({
            q,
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
  }, [q, db.rev]);
  const ranks =
    suggestions?.q === q && suggestions.rev === db.rev
      ? suggestions.ranks
      : null;
  const results = items.filter((x) =>
    q
      ? ranks?.has(x.id) ||
        [
          x.name,
          x.body,
          name(x.folder),
          ...(x.steps || []).map((s) => s.name),
          ...x.files.map((f) => f.name),
        ]
          .join(" ")
          .toLowerCase()
          .includes(q.trim().toLowerCase())
      : matches(x, view),
  );
  const rows = results
    .filter(
      (x) =>
        filter === 9 || x.type === filter || (filter === 33 && x.files.length),
    )
    .sort(
      (a, b) =>
        (ranks?.get(a.id) ?? 999) - (ranks?.get(b.id) ?? 999) ||
        Number(!!a.done) - Number(!!b.done) ||
        (b.time ?? 0) - (a.time ?? 0),
    );
  const isToday = view === "today" && !q;
  const overdue = (x: Card) => x.due && x.due < today;
  const activity = !q && view === "activity";
  const alarms = items
    .filter((x): x is Card & { remind: string } => !!x.remind && !x.done)
    .sort((a, b) => Date.parse(a.remind) - Date.parse(b.remind));
  const past = alarms.filter((x) => Date.parse(x.remind) <= now);
  const upcoming = alarms.slice(past.length);
  const ru = lang === "ru";
  const savedIndex = searches.findIndex(
    (s) => s.query === q.trim() && s.filter === filter && s.grid === grid,
  );
  const unpinLabel = ru ? "Убрать поиск" : "Remove saved search";
  async function saveQuery(index: number) {
    const next =
      index === -1
        ? [...searches, { query: q.trim(), filter, grid }]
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
  function option(key: keyof Preferences, label: string) {
    return (
      <label className="settingToggle">
        {label}
        <input
          type="checkbox"
          role="switch"
          checked={prefs[key]}
          onChange={() => toggle(key)}
        />
      </label>
    );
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
  function importFiles(list: FileList | null) {
    if (!inboxInfo || !list?.length) return;
    if (writing) {
      if (modal === "edit") void attach(list);
      return;
    }
    edit({
      id: uid(),
      name: list[0].name,
      folder,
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
    if ("notificationError" in data) deliveryStatus(data.notificationError);
    if (data.inbox) setInboxInfo(data.inbox);
    set((prev) => {
      if (!data.items || (data.rev ?? 0) <= (prev.rev ?? 0)) return prev;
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
        applyRemote(await api("sync", { rev: db.rev, delta: true }));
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
  }, [db.rev, lang]);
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
      if (e.defaultPrevented || popup) return;
      if (modal) {
        if (
          e.ctrlKey &&
          e.key === "Enter" &&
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
      if (e.ctrlKey && e.code === "Comma") {
        e.preventDefault();
        choosePage("general");
        M("settings");
      }
      if (e.ctrlKey && e.code === "KeyK") {
        e.preventDefault();
        pop({ kind: "commands" });
      }
      if (e.ctrlKey && e.code === "KeyN") {
        e.preventDefault();
        edit();
      }
      if (e.ctrlKey && e.code === "KeyF") {
        e.preventDefault();
        S(true);
        setTimeout(() => input.current?.focus(), 30);
      }
      if (e.ctrlKey && e.code === "KeyB") {
        e.preventDefault();
        S(!side);
      }
      if (e.key === "Escape") {
        if (q) Q("");
        else I(null);
      }
    };
    window.addEventListener("keydown", fn);
    return () => window.removeEventListener("keydown", fn);
  });
  function save(next: Snapshot) {
    const tx = request.result.transaction("demo", "readwrite");
    tx.onabort = () => E(t[57]);
    tx.objectStore("demo").put(next, "data");
    set(next);
  }
  function go(k: string, pos?: number) {
    if (pos == null && k !== view)
      N({ stack: [...nav.stack.slice(0, nav.pos + 1), k], pos: nav.pos + 1 });
    else if (pos != null) N({ ...nav, pos });
    V(k);
    I(null);
    Q("");
    F(9);
    G(k === "files");
    if (innerWidth <= 960) S(false);
  }
  async function commit(x: Card, remove = false) {
    if (live) {
      const ok = await change(remove ? "remove" : "put", { item: x });
      if (ok && remove) I(null);
      return ok;
    }
    const old = items.find((y) => y.id === x.id),
      stamp = Date.now(),
      next = { ...x, time: stamp };
    const event = {
      ...next,
      author: "You",
      files: undefined,
      action: remove ? 51 : old ? 49 : 50,
    };
    save({
      ...db,
      items: [...(remove ? [] : [next]), ...items.filter((y) => y.id !== x.id)],
      events: [event, ...events],
      undo: { id: x.id, old },
    });
    if (remove) I(null);
    return true;
  }
  function undo() {
    if (live) {
      change("undo").then((ok) => {
        if (ok) I(null);
      });
      return;
    }
    const { old, id } = db.undo!;
    save({
      ...db,
      items: [...(old ? [old] : []), ...items.filter((x) => x.id !== id)],
      events: [{ ...events[0], action: 28, time: Date.now() }, ...events],
      undo: null,
    });
    I(null);
  }
  const defaultKind =
    view === "tasks" || view === "today" || calendar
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
    return {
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
        if (q || !matches(card, view)) go(card.folder);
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
            name: local.name,
            size: local.size,
            local,
          })),
        ],
        name: d.name || files[0]?.name || "",
      }));
      return;
    }
    if (files.some((f) => (f.size ?? 0) > 5242880)) return alert(t[66]);
    B(true);
    try {
      const added = await Promise.all(
        files.map(
          (f) =>
            new Promise<Attachment>((ok, no) => {
              let r = new FileReader();
              r.onerror = no;
              r.onload = () => ok({ name: f.name, url: String(r.result) });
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
  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!draft.name.trim() || busy) return;
    if (modal === "folder") {
      if (
        folders.some(
          (f) =>
            f[1].toLowerCase() === draft.name.trim().toLowerCase() &&
            (f[2] || "") === (draft.parent || "") &&
            f[0] !== original?.[0],
        )
      )
        return E(t[79]);
      const k = original?.[0] ?? uid();
      if (live) {
        if (
          !(await change(original ? "updateFolder" : "folder", {
            before: original?.slice(1),
            row: [k, draft.name.trim(), draft.parent || null],
          }))
        )
          return;
      } else
        save({
          ...db,
          folders: [
            ...folders.filter((f) => f[0] !== k),
            [k, draft.name.trim(), draft.parent || undefined],
          ],
        });
      reveal(draft.parent);
      go(k);
    } else {
      const x = {
        ...draft,
        name: draft.name.trim(),
        steps: (draft.steps || [])
          .filter((s) => s.name.trim())
          .map((s) => ({ ...s, name: s.name.trim() })),
      };
      if (live && items.find((y) => y.id === x.id)?.time !== x.time) {
        alert(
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
          uploaded.push({ name: f.name, ...(await response.json()) });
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
        (!items.some((y) => y.id === x.id) && !calendar) ||
        !matches(x, view) ||
        q
      )
        go(x.folder);
      F(9);
      I(x.id);
    }
    M("");
  }
  function tree(parent?: string, depth = 0): React.ReactNode {
    return folders
      .filter((f) => f[2] === parent)
      .map(([k, label]) => {
        const children = folders.some((f) => f[2] === k),
          open = !collapsed.includes(k);
        return (
          <React.Fragment key={k}>
            <div
              className={"folder " + (!q && view === k ? "active" : "")}
              onContextMenu={(e) =>
                !writing && pop({ kind: "folder", key: k, point: at(e) })
              }
              style={{ paddingLeft: Math.min(depth, 5) * 12 }}
            >
              <button onClick={() => go(k)}>
                {view === k ? <FolderOpen /> : <Folder />}
                <span>{label}</span>
              </button>
              <button
                className="more"
                aria-label={moreLabel + " · " + label}
                onClick={(e) =>
                  !writing && pop({ kind: "folder", key: k, point: at(e) })
                }
              >
                <Ellipsis />
              </button>
              {children && (
                <button
                  aria-label={label}
                  onClick={() =>
                    C(
                      open
                        ? [...collapsed, k]
                        : collapsed.filter((x) => x !== k),
                    )
                  }
                >
                  <ChevronRight className={open ? "down" : ""} />
                </button>
              )}
            </div>
            {open && tree(k, depth + 1)}
          </React.Fragment>
        );
      });
  }
  function thumb(f: Attachment) {
    if (live)
      return f && /\.(png|jpe?g|gif|webp|avif|heic)$/i.test(f.name) ? (
        <Preview key={f.hash || f.name} file={f} />
      ) : null;
    return f && (f.art != null || f.url?.startsWith("data:image/")) ? (
      <img alt={f.name} src={f.art != null ? art(f.art) : f.url} />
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
                onContextMenu={(e) =>
                  !writing && pop({ kind: "card", key: x.id, point: at(e) })
                }
                className={
                  "row " +
                  (x.id === id ? "active " : "") +
                  (x.done ? "done" : "")
                }
              >
                {mark(x)}
                <button className="entry" onClick={() => I(x.id)}>
                  {thumb(x.files[0])}
                  <div>
                    <strong>{x.name}</strong>
                    {x.body && !showGrid && !prefs.compact && (
                      <span className="blurb">{x.body.slice(0, 150)}</span>
                    )}
                    <small>
                      {q || !current ? name(x.folder) : t[x.type]}
                      {x.author !== "You" && (
                        <>
                          {" "}
                          · <Bot />
                          {x.model || x.author}
                        </>
                      )}
                      {!!x.steps?.length && (
                        <>
                          {" "}
                          · <SquareCheckBig />
                          {x.steps.filter((s) => s.done).length}/
                          {x.steps.length}
                        </>
                      )}
                      {x.files.length > 0 && (
                        <>
                          {" "}
                          · <Paperclip />
                          {x.files.length}
                        </>
                      )}
                      {x.due && (
                        <>
                          {" "}
                          · <CalendarDays />
                          {x.due === day() ? t[1] : date(x.due + "T12:00")}
                        </>
                      )}
                      {x.remind && !x.done && (
                        <>
                          {" "}
                          · <Bell className="alarm" />
                          {reminderTime(x.remind)}
                        </>
                      )}
                    </small>
                  </div>
                </button>
                <small>{when(x.time)}</small>
                {star(x)}
              </div>
            ))}
          </div>
        </section>
      )
    );
  }
  function attachments(x: Card, editing = false) {
    return x.files.map((f, i) => (
      <div className="attachment" key={i}>
        {thumb(f)}
        <div>
          <Paperclip />
          <span>{f.name}</span>
          {live && (
            <small>
              {(f.size ?? 0) >= 1048576
                ? ((f.size ?? 0) / 1048576).toFixed(1) + " MB"
                : Math.ceil((f.size ?? 0) / 1024) + " KB"}
            </small>
          )}
          {editing ? (
            <button
              type="button"
              title={t[75]}
              onClick={() =>
                D({ ...x, files: x.files.filter((_, j) => j !== i) })
              }
            >
              <X />
            </button>
          ) : live ? (
            <button
              title={t[53]}
              onClick={async () => {
                try {
                  const { url } = await api("download", f);
                  const a = document.createElement("a");
                  a.href = url;
                  a.download = f.name;
                  a.click();
                } catch (e) {
                  E(e.message);
                }
              }}
            >
              <Download />
            </button>
          ) : (
            <a
              title={t[53]}
              download={f.name}
              href={f.art != null ? art(f.art) : f.url}
            >
              <Download />
            </a>
          )}
        </div>
      </div>
    ));
  }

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
  function reveal(key?: string) {
    const path = pathTo(key);
    C((old) => old.filter((k) => !path.includes(k)));
  }
  function folderEditor(key?: string, parent?: string) {
    if (writing) return;
    const row = folders.find((f) => f[0] === key);
    setOriginal(row ?? null);
    D({
      ...emptyDraft(),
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
  const folderLabel = ru ? "Изменить папку" : "Edit folder";
  const paletteLabel = ru ? "Команды и переходы" : "Commands and navigation";
  const moveLabel = ru ? "Переместить в папку" : "Move to folder";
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
          hint: "Ctrl N",
          run: () => edit(),
          group,
        },
        { icon: FolderPlus, label: t[14], run: () => folderEditor() },
        {
          icon: Search,
          label: t[30],
          hint: "Ctrl F",
          run: () => {
            S(true);
            setTimeout(() => input.current?.focus(), 30);
          },
        },
        { icon: PanelLeft, label: t[61], hint: "Ctrl B", run: () => S(!side) },
        {
          icon: Settings,
          label: t[7],
          hint: "Ctrl ,",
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
        ...views.map((key, i) => ({
          icon: icons[i],
          label: t[labels[i]],
          run: () => open(key),
          group: ru ? "Разделы" : "Views",
        })),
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
    } else if (popup.kind === "folder") {
      const key = popup.key;
      point = popup.point;
      actions = [
        {
          icon: FolderOpen,
          label: ru ? "Открыть" : "Open folder",
          run: () => open(key),
        },
        {
          icon: FolderPlus,
          label: t[76],
          run: () => folderEditor(undefined, key),
        },
        { icon: Pencil, label: folderLabel, run: () => folderEditor(key) },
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
            run: async () => {
              if (await commit({ ...card, folder: key })) {
                open(key);
                I(card.id);
              }
            },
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
            icon: Trash2,
            label: t[27],
            danger: true,
            run: () => {
              if (confirm(t[27] + " “" + card.name + "”?"))
                void commit(card, true);
            },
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
      />
    );
  }
  const historyButtons = [ArrowLeft, ArrowRight].map((Icon, i) => {
    let p = nav.pos + (i ? 1 : -1);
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
  const x = selected;
  const writing = modal === "edit" || modal === "folder";
  return (
    <main
      className={[
        prefs.compact ? "compact" : "",
        prefs.wide ? "wide" : "",
        prefs.graphite ? "graphite" : "",
        prefs.motionless ? "motionless" : "",
      ].join(" ")}
    >
      {side && modal !== "settings" && (
        <aside style={{ width: desktop.widths.left }}>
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
                <kbd>Ctrl F</kbd>
              )}
            </label>
            <button disabled={writing} title={t[35]} onClick={() => edit()}>
              <SquarePen />
            </button>
          </div>
          <nav>
            {views.map((k, i) => {
              const Icon = icons[i];
              return (
                <button
                  key={k}
                  className={view === k && !q ? "active" : ""}
                  onClick={() => go(k)}
                >
                  <Icon />
                  {t[labels[i]]}
                  <small>
                    {(prefs.counts &&
                      !["activity", "calendar"].includes(k) &&
                      items.filter((y) => matches(y, k)).length) ||
                      ""}
                  </small>
                </button>
              );
            })}
            {searches.length > 0 && (
              <>
                <h4>{ru ? "Сохранённый поиск" : "Saved searches"}</h4>
                {searches.map((s, i) => (
                  <div
                    className={"folder " + (savedIndex === i ? "active" : "")}
                    key={i}
                  >
                    <button
                      title={s.query}
                      onClick={() => {
                        Q(s.query);
                        F(s.filter);
                        G(s.grid);
                        I(null);
                        if (innerWidth <= 960) S(false);
                      }}
                    >
                      <Search />
                      <span>{s.query}</span>
                      {s.filter !== 9 && <small>{t[s.filter]}</small>}
                    </button>
                    <button title={unpinLabel} onClick={() => saveQuery(i)}>
                      <X />
                    </button>
                  </div>
                ))}
              </>
            )}
            <h4>
              {t[6]}
              <button
                disabled={writing}
                title={t[14]}
                onClick={() => {
                  folderEditor();
                }}
              >
                <Plus />
              </button>
            </h4>
            {tree()}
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
            </button>
            <small>
              <i />
              {t[64]}
            </small>
          </footer>
        </aside>
      )}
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
              className="commandLink"
              title={paletteLabel + " (Ctrl+K)"}
              onClick={() => pop({ kind: "commands" })}
            >
              <Command />
              <kbd>Ctrl K</kbd>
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
                inboxInfo &&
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
                {!activity ? (
                  <>
                    {calendar ? (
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
                          {q.trim() && (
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
                        </div>
                      </div>
                    )}
                    {isToday ? (
                      <>
                        {group(56, rows.filter(overdue))}
                        {group(
                          1,
                          rows.filter((y) => !overdue(y)),
                        )}
                      </>
                    ) : (
                      <>
                        {group(
                          11,
                          rows.filter((y) => y.pin),
                        )}
                        {group(
                          rows.some((y) => y.pin) ? 12 : 59,
                          rows.filter((y) => !y.pin),
                        )}
                      </>
                    )}
                    {!rows.length &&
                      (inboxInfo &&
                      !q &&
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
                        <p>{t[29]}</p>
                      ))}
                  </>
                ) : (
                  events.map((y, i) => (
                    <div className="event" key={i}>
                      <History />
                      <button
                        disabled={
                          !y.folderEvent && !items.some((z) => z.id === y.id)
                        }
                        onClick={() => {
                          if (y.folderEvent) return go(String(y.id));
                          go(y.folder ?? "inbox");
                          I(y.id);
                        }}
                      >
                        <strong>{y.name}</strong>
                        <small>
                          {author(y.author)}
                          {y.model ? " · " + y.model : ""} · {t[y.action]} ·{" "}
                          {when(y.time)}
                        </small>
                      </button>
                      {y.recoverable && (
                        <button
                          title={
                            lang === "en"
                              ? "Open previous version as a new card"
                              : "Открыть предыдущую версию как новую карточку"
                          }
                          onClick={async () => {
                            try {
                              const old = await api("previous", { seq: y.seq });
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
                      {i === 0 && db.undo && (
                        <button onClick={undo}>
                          <Undo2 />
                          {t[28]}
                        </button>
                      )}
                    </div>
                  ))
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
                    if (e.key === "Enter" && !e.nativeEvent.isComposing) {
                      e.preventDefault();
                      if (e.ctrlKey) expandQuick();
                      else void addQuick();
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
                        ? "Открыть редактор (Ctrl+Enter)"
                        : "Expand editor (Ctrl+Enter)"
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
                  {view === "today" || view === "tasks" || quickKind === 33 ? (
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
            <aside className="detail" style={{ width: desktop.widths.right }}>
              {window.storageDesktop && (
                <Grip
                  side="right"
                  resize={desktop.resize}
                  label={ru ? "Ширина карточки" : "Details width"}
                />
              )}
              <header>
                {mark(x)}
                {t[x.type]}
                <div className="actions">
                  {star(x)}
                  <button
                    className={x.pin ? "blue" : ""}
                    title={t[x.pin ? 46 : 45]}
                    onClick={() => commit({ ...x, pin: !x.pin })}
                  >
                    <Pin />
                  </button>
                  <button title={t[44]} onClick={() => I(null)}>
                    <X />
                  </button>
                </div>
              </header>
              <div className="detailBody">
                <h2>{x.name}</h2>
                <Description
                  key={x.id}
                  body={x.body}
                  placeholder={t[24]}
                  ru={ru}
                />
                {steps(x, false)}
                {x.done && x.doneAt && (
                  <small>
                    {ru ? "Выполнено" : "Completed"} · {reminderTime(x.doneAt)}
                  </small>
                )}
                {x.files.length > 0 && (
                  <>
                    <h4>{t[22]}</h4>
                    {attachments(x)}
                  </>
                )}
                <dl>
                  {(
                    [
                      [Folder, 18, name(x.folder)],
                      [
                        User,
                        20,
                        [author(x.author), x.model].filter(Boolean).join(" · "),
                      ],
                      [Clock3, 52, when(x.time)],
                      ...(x.remind ? [[Bell, 83, reminderTime(x.remind)]] : []),
                      ...(x.type === 31
                        ? [
                            [
                              CalendarDays,
                              21,
                              x.due
                                ? new Date(x.due + "T12:00").toLocaleDateString(
                                    lang,
                                    { dateStyle: "medium" },
                                  )
                                : t[71],
                            ],
                          ]
                        : []),
                    ] as [typeof Bell, number, string][]
                  ).map(([Icon, k, v]) => (
                    <div key={k}>
                      <dt>
                        <Icon />
                        {t[k]}
                      </dt>
                      <dd>{v}</dd>
                    </div>
                  ))}
                </dl>
              </div>
              <footer>
                <button
                  title={t[27]}
                  onClick={() => {
                    if (confirm(t[27] + " “" + x.name + "”?")) commit(x, true);
                  }}
                >
                  <Trash2 />
                </button>
                <button
                  title={moreLabel}
                  onClick={(e) =>
                    !writing && pop({ kind: "card", key: x.id, point: at(e) })
                  }
                >
                  <Ellipsis />
                </button>
                <button onClick={() => edit(x)}>
                  <Pencil />
                  {t[62]}
                </button>
              </footer>
            </aside>
          )}
        </div>
      </div>
      {popup && !writing && renderPopup()}
      {modal && (
        <div
          className={"surface " + (modal === "folder" ? "folderEdit" : modal)}
          role="region"
          aria-label={
            modal === "settings"
              ? t[7]
              : modal === "folder"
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
                : modal === "settings"
                  ? t[7]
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
          ) : modal === "settings" ? (
            <div className="form">
              <h1>{t[7]}</h1>
              <div className="settingTabs">
                {Object.entries({
                  general: t[16],
                  look: ru ? "Вид" : "Appearance",
                  storage: ru ? "Хранилище" : "Storage",
                  shortcuts: ru ? "Клавиши" : "Shortcuts",
                }).map(([k, label]) => (
                  <button
                    key={k}
                    className={settingsPage === k ? "active" : ""}
                    onClick={() => choosePage(k)}
                  >
                    {k === "general" ? (
                      <SlidersHorizontal />
                    ) : k === "look" ? (
                      <Palette />
                    ) : k === "storage" ? (
                      <HardDrive />
                    ) : (
                      <Keyboard />
                    )}
                    {label}
                  </button>
                ))}
              </div>
              <h2>
                {
                  (
                    {
                      general: ru ? "Основные настройки" : "General settings",
                      look: ru ? "Внешний вид" : "Customize appearance",
                      storage: ru ? "Локальная библиотека" : "Local library",
                      shortcuts: ru ? "Сочетания клавиш" : "Keyboard shortcuts",
                    } as Record<string, string>
                  )[settingsPage]
                }
              </h2>
              {settingsPage === "general" ? (
                <>
                  {desktop.settings?.packaged && (
                    <label className="settingToggle">
                      {ru
                        ? "Запускать с Windows в трее"
                        : "Start in tray with Windows"}
                      <input
                        type="checkbox"
                        role="switch"
                        checked={desktop.settings.login}
                        onChange={(e) =>
                          desktop
                            .setLogin(e.target.checked)
                            .catch((err) => alert(err.message))
                        }
                      />
                    </label>
                  )}
                  <div className="prop">
                    <span>{t[15]}</span>
                    <Choice
                      label={t[15]}
                      value={lang}
                      options={[
                        ["en", "English"],
                        ["ru", "Русский"],
                      ]}
                      change={async (code) => {
                        if (
                          !live ||
                          (await change("language", { language: code }))
                        )
                          language(code as Language);
                      }}
                    />
                  </div>
                  {live && (
                    <>
                      <h4>
                        <Bell />
                        {reminderLabel}
                      </h4>
                      {option(
                        "notifications",
                        ru ? "Уведомления Windows" : "Windows notifications",
                      )}
                      {option(
                        "privateAlerts",
                        ru
                          ? "Скрывать текст в уведомлениях"
                          : "Hide titles in notifications",
                      )}
                      <small>
                        {ru
                          ? "Закрытие окна сворачивает Storage в трей. Для напоминаний приложение должно работать."
                          : "Closing the window keeps Storage in the tray. Keep Storage running to receive reminders."}
                      </small>
                    </>
                  )}
                </>
              ) : settingsPage === "shortcuts" ? (
                <div className="shortcuts">
                  {[
                    [paletteLabel, "Ctrl K"],
                    [t[30], "Ctrl F"],
                    [t[35], "Ctrl N"],
                    [t[61], "Ctrl B"],
                    [t[7], "Ctrl ,"],
                    [
                      ru ? "Сохранить быстрый ввод" : "Save quick entry",
                      "Enter",
                    ],
                    [
                      ru ? "Открыть в редакторе" : "Expand quick entry",
                      "Ctrl Enter",
                    ],
                    [t[44], "Esc"],
                  ].map(([label, keys]) => (
                    <div key={keys}>
                      <span>{label}</span>
                      <kbd>{keys}</kbd>
                    </div>
                  ))}
                </div>
              ) : settingsPage === "look" ? (
                <>
                  <div className="lookPreview">
                    {[false, true].map((graphite) => (
                      <button
                        key={String(graphite)}
                        aria-pressed={prefs.graphite === graphite}
                        onClick={() => {
                          if (prefs.graphite !== graphite)
                            void toggle("graphite");
                        }}
                      >
                        <span
                          className={graphite ? "previewGray" : "previewBlack"}
                        >
                          <i />
                          <i />
                          <i />
                        </span>
                        {graphite
                          ? ru
                            ? "Графит"
                            : "Graphite"
                          : ru
                            ? "Чёрный"
                            : "Black"}
                        {prefs.graphite === graphite && <CheckCircle2 />}
                      </button>
                    ))}
                  </div>
                  {window.storageDesktop && (
                    <small>
                      {ru
                        ? "Перетащите границу панели. Двойной щелчок вернёт исходную ширину."
                        : "Drag a panel edge to resize. Double-click to reset."}
                    </small>
                  )}

                  {option(
                    "motionless",
                    ru ? "Уменьшить движение" : "Reduce motion",
                  )}
                  {option("compact", ru ? "Компактные строки" : "Compact rows")}
                  {option(
                    "counts",
                    ru ? "Счётчики в боковой панели" : "Sidebar counts",
                  )}
                  {option(
                    "wide",
                    ru ? "Использовать всю ширину" : "Use full width",
                  )}
                </>
              ) : (
                <>
                  <h4>
                    <HardDrive />
                    {live ? "PostgreSQL · PGlite" : t[17]}
                  </h4>
                  {live ? (
                    <>
                      <p>
                        {lang === "en"
                          ? "Local library · Shared with CLI and MCP"
                          : "Локальная библиотека · Общая с CLI и MCP"}
                      </p>
                      {inboxInfo ? (
                        <>
                          <button
                            onClick={() =>
                              api("openInbox").catch((e) => alert(e.message))
                            }
                          >
                            <FolderOpen />
                            {lang === "en"
                              ? "Open Inbox in Explorer"
                              : "Открыть входящие в Проводнике"}
                          </button>
                          <small style={{ overflowWrap: "anywhere" }}>
                            {inboxInfo.path}
                          </small>
                          <small>
                            {lang === "en"
                              ? "Files placed here are copied while Storage is running. Originals stay in place."
                              : "Пока Storage запущен, файлы из этой папки копируются в библиотеку. Оригиналы остаются на месте."}
                          </small>
                          {inboxInfo.error && (
                            <p role="alert">{inboxInfo.error}</p>
                          )}
                        </>
                      ) : (
                        <p>
                          {lang === "en"
                            ? "Previous service running. Close Storage for 15 minutes to update."
                            : "Запущена старая версия. Закройте Storage на 15 минут для обновления."}
                        </p>
                      )}
                    </>
                  ) : (
                    <>
                      <p>{t[38]}</p>
                      <button
                        onClick={() => {
                          if (confirm(t[40])) {
                            save(seed());
                            N({ stack: ["studio"], pos: 0 });
                            go("studio", 0);
                            I(1);
                            M("");
                          }
                        }}
                      >
                        {t[39]}
                      </button>
                    </>
                  )}
                </>
              )}
            </div>
          ) : (
            <form
              className="form"
              onSubmit={submit}
              key={String(draft.id)}
              onDragOver={(e) => e.preventDefault()}
              onDrop={(e) => {
                e.preventDefault();
                if (modal === "edit") attach(e.dataTransfer.files);
              }}
            >
              <input
                className="itemTitle"
                required
                autoFocus
                placeholder={t[36]}
                value={draft.name}
                onChange={(e) => D({ ...draft, name: e.target.value })}
              />
              {modal === "edit" ? (
                <>
                  <div className="kindTabs">
                    {[32, 31, 33].map((n) => {
                      const Icon = types[n];
                      return (
                        <button
                          key={n}
                          type="button"
                          aria-pressed={draft.type === n}
                          onClick={() => {
                            if (n !== draft.type)
                              D({ ...draft, type: n, due: "", done: false });
                          }}
                        >
                          <Icon />
                          {t[n]}
                        </button>
                      );
                    })}
                  </div>
                  <textarea
                    rows={5}
                    placeholder={t[24]}
                    value={draft.body}
                    onChange={(e) => D({ ...draft, body: e.target.value })}
                  />
                  <div className="prop">
                    <span>
                      <Folder />
                      {t[18]}
                    </span>
                    <Choice
                      folder
                      label={t[18]}
                      value={draft.folder}
                      options={["inbox", ...folders.map((f) => f[0])].map(
                        (k) => [k, pathLabel(k)],
                      )}
                      change={(folder) => D({ ...draft, folder })}
                    />
                  </div>
                  {draft.type === 31 && (
                    <DateField
                      label={t[21]}
                      russian={ru}
                      value={draft.due}
                      change={(due) => D({ ...draft, due })}
                    />
                  )}
                  <DateField
                    alarm
                    label={t[83]}
                    russian={ru}
                    value={localTime(draft.remind)}
                    change={(v) =>
                      D({
                        ...draft,
                        remind: v ? new Date(v).toISOString() : "",
                      })
                    }
                  />
                  {draft.remind && <small>{live ? t[85] : t[86]}</small>}
                  {(draft.type === 31 || !!draft.steps?.length) &&
                    steps(draft, true)}

                  {attachments(draft, true)}
                  <input
                    hidden
                    type="file"
                    multiple
                    ref={chooser}
                    onChange={(e) => attach(e.target.files)}
                  />
                  <button
                    type="button"
                    onClick={() => chooser.current?.click()}
                  >
                    <Paperclip />
                    {t[41]}
                  </button>
                </>
              ) : (
                <div className="prop">
                  <span>
                    <Folder />
                    {t[77]}
                  </span>
                  <Choice
                    label={t[77]}
                    value={draft.parent || ""}
                    options={[
                      ["", t[78]],
                      ...folders
                        .filter(
                          ([k]) =>
                            !original || !pathTo(k).includes(original[0]),
                        )
                        .map(([k]): [string, string] => [k, pathLabel(k)]),
                    ]}
                    change={(parent) => D({ ...draft, parent })}
                  />
                </div>
              )}
              <div className="actions">
                <button disabled={busy} type="button" onClick={() => M("")}>
                  {t[26]}
                </button>
                <button
                  disabled={busy || !draft.name.trim()}
                  className="primary"
                >
                  {busy ? "…" : t[25]}
                </button>
              </div>
            </form>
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
