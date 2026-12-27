import React from "react";
import {
  Bell,
  Bot,
  CalendarDays,
  FolderOpen,
  Paperclip,
  Pencil,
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
import { types } from "./editor-form";
import { AttachmentImage, canPreview } from "../files/attachment-gallery";
import { TodayFocus } from "./today-focus";
import { ColorDot } from "../../components/color-label";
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
  folderNotes,
  folderLabel,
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
  onEditFolder,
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
  folderNotes?: string;
  folderLabel: string;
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
  onEditFolder: (key: string) => void;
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

  return (
    <>
      {!searching && !!current && folderNotes && (
        <details className="folderNotes" key={view}>
          <summary>{ru ? "Заметки папки" : "Folder notes"}</summary>
          <p>{folderNotes}</p>
          <button disabled={writing || busy} onClick={() => onEditFolder(view)}>
            <Pencil />
            {folderLabel}
          </button>
        </details>
      )}
      {view === "today" && !searching && (
        <TodayFocus lang={lang} ru={ru} onSelect={onSelect} onCommit={onCommit} />
      )}
      {groups.map(
        ([label, arr]) =>
          arr.length > 0 && (
            <section key={label}>
              <h4>
                {label === 11 && <Pin />}
                {t[label]} <small>{arr.length}</small>
              </h4>
              <div className={showGrid ? "grid" : ""}>
                {arr.map((x) => {
                  const groupIds = arr.map((item) => item.id);
                  return (
                  <div
                    key={x.id}
                    data-card-id={String(x.id)}
                    {...(!selection.picked.has(x.id) &&
                      drag.source({ kind: "card", card: x, groupKey: label }))}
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
                      onToggleDone={() => onCommit({ ...x, done: !x.done })}
                    />
                    <button
                      className="entry"
                      aria-pressed={
                        selection.enabled
                          ? selection.picked.has(x.id)
                          : undefined
                      }
                      onClick={(event) => {
                        if (busy) return;
                        if (
                          !writing &&
                          selection.select(
                            x,
                            event.ctrlKey || event.metaKey,
                            event.shiftKey,
                            selectedId,
                          )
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
                            <span className="blurb">
                              {x.body.slice(0, 150)}
                            </span>
                          )
                        )}
                        {rowInfo(x)}
                      </div>
                    </button>
                    {visibleField(x, "modified") && (
                      <small>{when(x.time)}</small>
                    )}
                    <CardStar
                      card={x}
                      starTitle={t[2]}
                      onToggleStar={() => onCommit({ ...x, star: !x.star })}
                    />
                  </div>
                  );
                })}
              </div>
            </section>
          ),
      )}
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
