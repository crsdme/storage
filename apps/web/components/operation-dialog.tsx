import { ConfirmDialog } from "./confirm-dialog";
import { Choice } from "./inputs";
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import type {
  Activity,
  Card,
  Language,
  OperationReview,
  Versions,
} from "../../../packages/contracts";
import { msg, cardTypeLabel, eventActionLabel, getMessages } from "../locales";
import { Description } from "./description";

export function activityRows(events: Activity[]) {
  const seen = new Set<string>();
  return events.filter((event) => {
    if (!event.operationId) return true;
    const key = event.author + "/" + event.operationId;
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

function Comparison({
  pair,
  lang,
  path,
}: {
  pair: Versions;
  lang: Language;
  path: (key: string) => string;
}) {
  const ru = lang === "ru",
    m = getMessages(lang);
  const fields: [string, (card: Card) => string | undefined][] = [
    [m.title, (c) => c.name],
    [m.folder, (c) => path(c.folder) || c.folder],
    [m.type, (c) => cardTypeLabel(lang, c.type)],
    [m.description, (c) => c.body],
    [m.dueDate, (c) => c.due],
    [m.reminder, (c) => c.remind],
    [
      msg(ru).cardsSteps,
      (c) => c.steps?.map((s) => (s.done ? "✓ " : "○ ") + s.name).join("\n"),
    ],
    [
      m.attachments,
      (c) =>
        c.files.map((f) => f.name + (f.hash ? " · " + f.hash : "")).join("\n"),
    ],
    [msg(ru).links, (c) => c.linkedIds?.join("\n")],
    [
      msg(ru).status,
      (c) =>
        [
          c.pin && m.pinned,
          c.star && m.important,
          c.done && (msg(ru).done2),
          c.bodyFormat,
        ]
          .filter(Boolean)
          .join(" · "),
    ],
  ];
  return (
    <>
      {fields.map(([label, value]) => {
        const before = pair.before && value(pair.before),
          after = pair.after && value(pair.after);
        if ((!before && !after) || before === after) return null;
        return (
          <section key={label}>
            <h4>{label}</h4>
            {before && (
              <div className="[&>b]:text-[#ffadad]">
                <b>{msg(ru).before}</b>
                <Description body={before} placeholder="" ru={ru} />
              </div>
            )}
            {after && (
              <div>
                <b>{msg(ru).after}</b>
                <Description body={after} placeholder="" ru={ru} />
              </div>
            )}
          </section>
        );
      })}
    </>
  );
}

export function OperationDialog({
  seq,
  lang,
  api,
  path,
  undo,
  close,
  recover,
}: {
  seq: number;
  lang: Language;
  api: (op: string, arg: unknown) => Promise<any>;
  path: (key: string) => string;
  undo: (seq: number, count: number) => Promise<void>;
  close: () => void;
  recover: (card: Card) => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [review, setReview] = useState<OperationReview>();
  const [selected, select] = useState(seq);
  const [pair, setPair] = useState<Versions>();
  const [error, fail] = useState("");

  const [confirming, setConfirming] = useState(false);
  const ru = lang === "ru",
    m = getMessages(lang);
  const title = msg(ru).reviewOperation;
  useLayoutEffect(() => {
    const el = dialog.current!;
    el.showModal();
    return () => el.close();
  }, []);
  useEffect(() => {
    let active = true;
    api("operation", { seq })
      .then((data) => {
        if (active) setReview(data);
      })
      .catch((e) => {
        if (active) fail(e.message);
      });
    return () => {
      active = false;
    };
  }, [seq, api]);
  useEffect(() => {
    let active = true;
    api("versions", { seq: selected })
      .then((data) => {
        if (active) setPair(data);
      })
      .catch((e) => {
        if (active) fail(e.message);
      });
    return () => {
      active = false;
    };
  }, [selected, api]);
  const event = review?.events.find((e) => e.seq === selected);
  const count = review?.events.length ?? 0;
  const move = event?.batchMove;
  const fileMove = event?.batchFileMove;
  const warning = event?.batchRemove
    ? msg(ru).restoreCardsFromTrash
    : fileMove
      ? msg(ru).moveAttachmentsBackTo
      : move
        ? msg(ru).moveCardsBackTo
        : msg(ru).deleteCreatedCards;
  return (
    <dialog
      ref={dialog}
      className="operationReview w-[min(560px,94vw)] max-h-[85vh] p-4 open:flex open:flex-col open:gap-3 [&>header]:flex [&>header]:items-center [&>header]:justify-between [&>header]:gap-2 [&>footer]:flex [&>footer]:items-center [&>footer]:justify-between [&>footer]:gap-2 [&_button]:py-[7px] [&_button]:px-2.5 [&_button]:border [&_button]:border-edge [&_button]:shrink-0 [&>footer_button]:text-[#ffadad]"
      aria-label={title}
      onCancel={(e) => {
        e.preventDefault();
        close();
      }}
    >
      <header>
        <b>
          {title} · {count}
        </b>
        <button onClick={close}>{m.close}</button>
      </header>
      {event && (
        <div className="overflow-auto [overflow-wrap:anywhere] [&_p]:whitespace-pre-wrap [&_p]:mt-1 [&_p]:mb-2.5 [&_b]:text-xs [&_b]:text-[#93c5fd]">
          {count > 1 ? (
            <Choice
              label={msg(ru).operationCard}
              value={String(selected)}
              options={(review?.events ?? []).map((ev) => [
                String(ev.seq),
                `#${ev.seq} · ${ev.name}`,
              ])}
              change={(v) => {
                setPair(undefined);
                select(Number(v));
              }}
              align="start"
            />
          ) : (
            <strong>{event.name}</strong>
          )}
          <p>
            {event.author === "You" ? m.you : event.author}{" "}
            {event.model && " · " + event.model} · {eventActionLabel(lang, event.action)} ·{" "}
            {new Date(event.time!).toLocaleString(lang)}
          </p>
          {pair && (
            <Comparison key={selected} pair={pair} lang={lang} path={path} />
          )}
          {pair?.before && (
            <button onClick={() => recover(pair.before!)}>
              {msg(ru).recoverCopy}
            </button>
          )}
        </div>
      )}
      {error ? (
        <p role="alert">{error}</p>
      ) : review?.events.some((e) => e.stale) ? (
        <p role="status">
          {msg(ru).newerChangesExistUndo}
        </p>
      ) : (
        review?.canUndo && (
          <footer>
            <span>
              {warning} ({count})
            </span>
            <button disabled={!pair} onClick={() => setConfirming(true)}>
              {msg(ru).undoOperation}
            </button>
          </footer>
        )
      )}
      {confirming && review && (
        <ConfirmDialog
          ru={ru}
          close={() => setConfirming(false)}
          request={{
            title: warning + " (" + count + ")?",
            action: msg(ru).undoOperation,
            accept: async () => {
              await undo(review.events[0].seq, count);
              close();
            },
          }}
        />
      )}
    </dialog>
  );
}
