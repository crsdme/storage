import React from "react";
import {
  Bell,
  Bot,
  CalendarDays,
  CheckCircle2,
  FolderOpen,
  Paperclip,
  Pin,
  SquareCheckBig,
  Star,
} from "lucide-react";
import type {
  Attachment,
  Card,
  Language,
  Preferences,
  TaskField,
} from "../../../../packages/contracts";
import { day } from "../../lib/data";
import { stripWikiBrackets } from "../../lib/wiki-links";
import { types } from "./editor-form";
import { AttachmentImage, canPreview } from "../files/attachment-gallery";
import { TodayFocus } from "./today-focus";
import { ColorDot } from "../../components/color-label";
import { useProgressiveSlice } from "../../hooks/use-progressive-slice";
import type { useCardSelection } from "./card-selection";
import type { useLibraryDrag } from "../../hooks/library-drag";
import type { PopupState } from "../../components/app-popup";

export function CardMark({
  card,
  doneTitle,
  onToggleDone,
}: {
  card: Card;
  doneTitle: string;
  onToggleDone: () => void;
}) {
  if (card.type === 31) {
    return (
      <input
        type="checkbox"
        className="taskCheck"
        checked={card.done}
        title={doneTitle}
        aria-label={doneTitle}
        onChange={onToggleDone}
      />
    );
  }
  const Icon = types[card.type];
  return <Icon className={"type" + card.type} />;
}

export function CardStar({
  card,
  starTitle,
  onToggleStar,
}: {
  card: Card;
  starTitle: string;
  onToggleStar: () => void;
}) {
  return (
    <button title={starTitle} onClick={onToggleStar}>
      <Star className={card.star ? "gold" : ""} />
    </button>
  );
}

export function CardListView({
  groups,
  rowsCount,
  selectedId,
  showGrid,
  prefs,
  lang,
  ru,
  t,
  searching,
  current,
  view,
  filter,
  showingDuplicates,
  duplicates,
  hasInbox,
  writing,
  busy,
  previewToken,
  selection,
  drag,
  folderName,
  date,
  when,
  reminderTime,
  at,
  onSelect,
  onCommit,
  onPop,
  onImportFiles,
}: {
  groups: readonly (readonly [number, Card[]])[];
  rowsCount: number;
  selectedId: Card["id"] | null;
  showGrid: boolean;
  prefs: Preferences;
  lang: Language;
  ru: boolean;
  t: Record<number, string>;
  searching: boolean;
  current: unknown;
  view: string;
  filter: number;
  showingDuplicates: boolean;
  duplicates: Map<Card["id"], string>;
  hasInbox: boolean;
  writing: boolean;
  busy: boolean;
  previewToken?: string;
  selection: ReturnType<typeof useCardSelection>;
  drag: ReturnType<typeof useLibraryDrag>;
  folderName: (k?: string) => string;
  date: (d: string | number) => string;
  when: (x?: number) => string;
  reminderTime: (v: string | number) => string;
  at: (e: React.MouseEvent) => { left: number; top: number };
  onSelect: (id: Card["id"] | null) => void;
  onCommit: (card: Card) => void;
  onPop: (popup: PopupState) => void;
  onImportFiles: (files: FileList | null) => void;
}) {
  function visibleField(card: Card, field: TaskField) {
    return card.type !== 31 || showGrid || !prefs[`hideTask:${field}`];
  }
  function thumb(file?: Attachment) {
    return file && canPreview(file, previewToken) ? (
      <AttachmentImage
        key={file.hash || file.name}
        file={file}
        token={previewToken}
      />
    ) : null;
  }
  function rowInfo(x: Card) {
    const fields: React.ReactNode[] = [];
    if (visibleField(x, "folder"))
      fields.push(searching || !current ? folderName(x.folder) : t[x.type]);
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

  const [justToggled, setJustToggled] = React.useState<Set<Card["id"]>>(
    () => new Set(),
  );
  React.useEffect(() => {
    setJustToggled(new Set());
  }, [view, searching]);

  const splitDone = !searching && view !== "today";
  const { activeGroups, completedCards } = React.useMemo(() => {
    if (!splitDone) return { activeGroups: groups, completedCards: [] as Card[] };
    const done: Card[] = [];
    const next = groups.map(([label, arr]) => {
      const open: Card[] = [];
      for (const c of arr) {
        if (c.type === 31 && c.done && !justToggled.has(c.id)) done.push(c);
        else open.push(c);
      }
      return [label, open] as const;
    });
    return { activeGroups: next, completedCards: done };
  }, [groups, splitDone, justToggled]);

  const allCards = React.useMemo(
    () => activeGroups.flatMap(([, arr]) => arr),
    [activeGroups],
  );
  const { limit, hasMore, sentinelRef } = useProgressiveSlice(
    allCards,
    `${view}:${filter}:${searching ? 1 : 0}:${showGrid ? 1 : 0}`,
    60,
  );
  const visibleGroups = React.useMemo(() => {
    let budget = limit;
    const out: { label: number; total: number; slice: Card[]; groupIds: Card["id"][] }[] = [];
    for (const [label, arr] of activeGroups) {
      if (!arr.length || budget <= 0) continue;
      const slice = arr.length > budget ? arr.slice(0, budget) : arr;
      budget -= slice.length;
      out.push({ label, total: arr.length, slice, groupIds: arr.map((item) => item.id) });
    }
    return out;
  }, [activeGroups, limit]);

  function renderRow(x: Card, label: number, groupIds: Card["id"][]) {
    return (
      <div
        key={x.id}
        data-card-id={String(x.id)}
        {...drag.source({ kind: "card", card: x, groupKey: label })}
        {...(!searching &&
          !selection.picked.size &&
          drag.cardTarget(x, view, label, groupIds))}
        onContextMenu={(e) =>
          !writing &&
          !busy &&
          onPop(
            selection.picked.has(x.id)
              ? { kind: "bulkMove", point: at(e) }
              : { kind: "card", key: x.id, point: at(e) },
          )
        }
        className={
          "row " +
          (x.id === selectedId ? "active " : "") +
          (selection.picked.has(x.id) ? "selected " : "") +
          (x.done ? "done" : "")
        }
      >
        <CardMark
          card={x}
          doneTitle={t[55]}
          onToggleDone={() => {
            setJustToggled((prev) => new Set(prev).add(x.id));
            onCommit({ ...x, done: !x.done });
          }}
        />
        <button
          className="entry"
          aria-pressed={selection.enabled ? selection.picked.has(x.id) : undefined}
          onClick={(event) => {
            if (busy) return;
            if (
              !writing &&
              selection.select(x, event.ctrlKey || event.metaKey, event.shiftKey, selectedId)
            )
              onSelect(null);
            else onSelect(x.id);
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
                <span className="blurb">{stripWikiBrackets(x.body).slice(0, 150)}</span>
              )
            )}
            {rowInfo(x)}
          </div>
        </button>
        {visibleField(x, "modified") && <small>{when(x.time)}</small>}
        {x.pin && (
          <button
            className="pinButton pinned"
            title={t[46]}
            aria-label={t[46]}
            onClick={() => onCommit({ ...x, pin: false })}
          >
            <Pin />
          </button>
        )}
        <CardStar
          card={x}
          starTitle={t[2]}
          onToggleStar={() => onCommit({ ...x, star: !x.star })}
        />
      </div>
    );
  }

  return (
    <>
      {view === "today" && !searching && (
        <TodayFocus lang={lang} ru={ru} onSelect={onSelect} onCommit={onCommit} />
      )}
      {visibleGroups.map(({ label, total, slice, groupIds }) => (
        <section key={label}>
          <h4>
            {label === 11 && <Pin />}
            {t[label]} <small>{total}</small>
          </h4>
          <div className={showGrid ? "grid" : ""}>
            {slice.map((x) => renderRow(x, label, groupIds))}
          </div>
        </section>
      ))}
      {completedCards.length > 0 && (
        <details className="completedSection" key={view + "-done"}>
          <summary>
            <CheckCircle2 />
            {ru ? "Завершённые" : "Completed"} <small>{completedCards.length}</small>
          </summary>
          <div className={showGrid ? "grid" : ""}>
            {completedCards.map((x) =>
              renderRow(x, 59, completedCards.map((c) => c.id)),
            )}
          </div>
        </details>
      )}
      {hasMore && <div ref={sentinelRef} className="listSentinel" aria-hidden="true" />}
      {!rowsCount &&
        (hasInbox &&
        !searching &&
        filter === 9 &&
        (!!current || ["inbox", "files"].includes(view)) ? (
          <div className="capture">
            <FolderOpen />
            <h2>
              {lang === "en" ? "Drop files here" : "Перетащите файлы сюда"}
            </h2>
            <p>
              {lang === "en"
                ? "Keep related files together in one card, or start with a note."
                : "Объедините файлы в одной карточке или начните с заметки."}
            </p>
            <button
              onClick={() => document.getElementById("import-picker")?.click()}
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
                onImportFiles(e.target.files);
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
  );
}
