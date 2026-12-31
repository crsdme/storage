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
import { AttachmentImage, canPreview } from "../files/attachment-gallery";
import { CardMark, CardStar } from "./card-mark";
export { CardMark, CardStar } from "./card-mark";
import { ColorDot } from "../../components/color-label";
import { useProgressiveSlice } from "../../hooks/use-progressive-slice";
import type { useCardSelection } from "./card-selection";
import type { useLibraryDrag } from "../../hooks/library-drag";
import { msg, cardTypeLabel, groupLabel, type Messages } from "../../locales";
import { VirtualList } from "../../components/ui";
import type { PopupState } from "../../components/app-popup";

export function CardListView({
  groups,
  rowsCount,
  selectedId,
  showGrid,
  prefs,
  lang,
  ru,
  m,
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
  m: Messages;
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
      fields.push(searching || !current ? folderName(x.folder) : cardTypeLabel(lang, x.type));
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
          {x.due === day() ? m.today : date(x.due + "T12:00")}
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
    const out: { label: number; total: number; slice: Card[]; full: Card[]; groupIds: Card["id"][] }[] = [];
    for (const [label, arr] of activeGroups) {
      if (!arr.length || (showGrid && budget <= 0)) continue;
      const slice = showGrid && arr.length > budget ? arr.slice(0, budget) : arr;
      if (showGrid) budget -= slice.length;
      out.push({ label, total: arr.length, slice, full: arr, groupIds: arr.map((item) => item.id) });
    }
    return out;
  }, [activeGroups, limit, showGrid]);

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
          "row rounded-[var(--radius)] [content-visibility:auto] [&>svg]:mx-[7px] [&>.taskCheck]:mx-[6.5px] [&>button:not(.ui-checkbox):hover]:bg-transparent [&>button:not(.entry):not(.ui-checkbox):hover]:text-fg [&>small]:whitespace-nowrap [&[draggable='true']_img]:[-webkit-user-drag:none] [&[data-drop='before']]:shadow-[inset_0_2px_0_#779cff] [&[data-drop='after']]:shadow-[inset_0_-2px_0_#779cff] [&:has(.blurb)]:min-h-[77px] " +
          (showGrid
            ? "flex flex-wrap items-center content-between min-w-0 h-full min-h-[188px] overflow-hidden [contain-intrinsic-size:0_188px] bg-surface border-edge mb-0 [&>small]:ml-auto " +
              (x.id === selectedId ? "border-accent " : "")
            : "[contain-intrinsic-size:0_58px] mb-1 ") +
          (x.id === selectedId ? "active [&_strong]:text-fg " : "") +
          (selection.picked.has(x.id) ? "selected !bg-[#253146] !border-[#617a9f] " : "") +
          (x.done ? "done [&_strong]:line-through [&_strong]:text-muted" : "")
        }
      >
        <CardMark
          card={x}
          doneTitle={m.done}
          onToggleDone={() => {
            setJustToggled((prev) => new Set(prev).add(x.id));
            onCommit({ ...x, done: !x.done });
          }}
        />
        <button
          className={
            "entry p-1 gap-3 text-fg [&>div]:min-w-0 [&_strong]:block [&_strong]:font-[550] [&_strong]:tracking-[-0.02em] [&_small]:flex [&_small]:items-center [&_small]:flex-wrap [&_small]:gap-[5px] [&_small]:mt-[5px] [&_small]:text-muted [&_small]:leading-[1.4] [&_small]:[overflow-wrap:anywhere] [&_img]:object-cover [&_img]:rounded-[5px] " +
            (showGrid
              ? "-order-1 flex-[0_0_100%] w-full min-h-[calc(100%-36px)] flex flex-col items-stretch justify-start gap-1 [&_img]:w-full [&_img]:h-[155px] [&_img]:aspect-[16/10] [&_img]:mb-1.5"
              : "[&_img]:w-[68px] [&_img]:h-12")
          }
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
              <span className="blurb block truncate text-[13px] text-muted mt-1 tracking-[-0.01em]" title={duplicates.get(x.id)}>
                {duplicates.get(x.id)}
              </span>
            ) : (
              x.body &&
              visibleField(x, "description") &&
              !showGrid &&
              !prefs.compact && (
                <span className="blurb block truncate text-[13px] text-muted mt-1 tracking-[-0.01em]">{stripWikiBrackets(x.body).slice(0, 150)}</span>
              )
            )}
            {rowInfo(x)}
          </div>
        </button>
        {visibleField(x, "modified") && <small>{when(x.time)}</small>}
        {x.pin && (
          <button
            className="text-accent [&_svg]:fill-current"
            title={m.unpin}
            aria-label={m.unpin}
            onClick={() => onCommit({ ...x, pin: false })}
          >
            <Pin />
          </button>
        )}
        <CardStar
          card={x}
          starTitle={m.important}
          onToggleStar={() => onCommit({ ...x, star: !x.star })}
        />
      </div>
    );
  }

  return (
    <>
      {visibleGroups.map(({ label, total, slice, full, groupIds }) => (
        <section key={label}>
          <h4>
            {label === 11 && <Pin />}
            {groupLabel(lang, label)} <small>{total}</small>
          </h4>
          {showGrid ? (
            <div className="grid grid-cols-[repeat(auto-fill,minmax(min(216px,100%),1fr))] gap-3.5 items-stretch">
              {slice.map((x) => renderRow(x, label, groupIds))}
            </div>
          ) : (
            <VirtualList
              items={full}
              estimateSize={56}
              threshold={60}
              getKey={(x) => x.id}
              renderItem={(x) => renderRow(x, label, groupIds)}
            />
          )}
        </section>
      ))}
      {completedCards.length > 0 && (
        <details className="mt-4 group/done" key={view + "-done"}>
          <summary className="inline-flex items-center gap-1.5 cursor-pointer list-none [&::-webkit-details-marker]:hidden py-[5px] px-2 rounded-[7px] text-muted text-[12.5px] font-medium select-none hover:bg-hover hover:text-fg [&_svg]:w-3.5 [&_svg]:h-3.5 [&_svg]:opacity-75 [&_small]:text-muted group-open/done:mb-1.5">
            <CheckCircle2 />
            {msg(ru).viewsCompleted} <small>{completedCards.length}</small>
          </summary>
          <div className={showGrid ? "grid grid-cols-[repeat(auto-fill,minmax(min(216px,100%),1fr))] gap-3.5 items-stretch" : ""}>
            {completedCards.map((x) =>
              renderRow(x, 59, completedCards.map((c) => c.id)),
            )}
          </div>
        </details>
      )}
      {hasMore && <div ref={sentinelRef} className="h-px w-full" aria-hidden="true" />}
      {!rowsCount &&
        (hasInbox &&
        !searching &&
        filter === 9 &&
        (!!current || ["inbox", "files"].includes(view)) ? (
          <div className="capture flex flex-col items-center text-center pt-[clamp(20px,12vh,120px)] px-5 pb-11 rounded-[14px] mt-7 bg-transparent border-0 [&>svg]:text-muted [&>svg]:w-8 [&>svg]:h-8 [&>svg]:mb-[15px] [&_h2]:text-lg [&_p]:max-w-[350px] [&_p]:mt-[7px] [&_p]:mx-auto [&_p]:mb-[18px] [&_button]:bg-surface-2 [&_button]:py-2 [&_button]:px-3.5 [&_button]:text-[13px]">
            <FolderOpen />
            <h2>{m.dropFilesHere}</h2>
            <p>{m.dropFilesHint}</p>
            <button
              onClick={() => document.getElementById("import-picker")?.click()}
            >
              <Paperclip />
              {m.chooseFiles}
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
              ? msg(ru).cardsNoExactDuplicateAttachments
              : m.empty}
          </p>
        ))}
    </>
  );
}
