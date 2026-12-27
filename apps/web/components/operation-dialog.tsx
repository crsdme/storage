import { ConfirmDialog } from "./confirm-dialog";
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import type {
  Activity,
  Card,
  Language,
  OperationReview,
  Versions,
} from "../../../packages/contracts";
import { words } from "../lib/data";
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
    t = words[lang];
  const fields: [string, (card: Card) => string | undefined][] = [
    [t[36], (c) => c.name],
    [t[18], (c) => path(c.folder) || c.folder],
    [t[19], (c) => t[c.type]],
    [t[23], (c) => c.body],
    [t[21], (c) => c.due],
    [t[83], (c) => c.remind],
    [
      ru ? "Шаги" : "Steps",
      (c) => c.steps?.map((s) => (s.done ? "✓ " : "○ ") + s.name).join("\n"),
    ],
    [
      t[22],
      (c) =>
        c.files.map((f) => f.name + (f.hash ? " · " + f.hash : "")).join("\n"),
    ],
    [ru ? "Ссылки" : "Links", (c) => c.linkedIds?.join("\n")],
    [
      ru ? "Состояние" : "Status",
      (c) =>
        [
          c.pin && t[11],
          c.star && t[2],
          c.done && (ru ? "Выполнено" : "Done"),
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
              <div className="oldValue">
                <b>{ru ? "Было" : "Before"}</b>
                <Description body={before} placeholder="" ru={ru} />
              </div>
            )}
            {after && (
              <div>
                <b>{ru ? "Стало" : "After"}</b>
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
    t = words[lang];
  const title = ru ? "Проверка операции" : "Review operation";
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
    ? ru
      ? "Восстановить карточки из корзины"
      : "Restore cards from Trash"
    : fileMove
      ? ru
        ? "Вернуть вложения в прежние папки"
        : "Move attachments back to their original folders"
      : move
        ? ru
          ? "Вернуть карточки в прежние папки"
          : "Move cards back to their original folders"
        : ru
          ? "Удалить созданные карточки"
          : "Delete created cards";
  return (
    <dialog
      ref={dialog}
      className="operationReview"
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
        <button onClick={close}>{t[44]}</button>
      </header>
      {event && (
        <div className="reviewBody">
          {count > 1 ? (
            <select
              aria-label={ru ? "Карточка операции" : "Operation card"}
              value={selected}
              onChange={(e) => {
                setPair(undefined);
                select(Number(e.target.value));
              }}
            >
              {review?.events.map((e) => (
                <option key={e.seq} value={e.seq}>
                  #{e.seq} · {e.name}
                </option>
              ))}
            </select>
          ) : (
            <strong>{event.name}</strong>
          )}
          <p>
            {event.author === "You" ? t[34] : event.author}{" "}
            {event.model && " · " + event.model} · {t[event.action]} ·{" "}
            {new Date(event.time!).toLocaleString(lang)}
          </p>
          {pair && (
            <Comparison key={selected} pair={pair} lang={lang} path={path} />
          )}
          {pair?.before && (
            <button onClick={() => recover(pair.before!)}>
              {ru ? "Вернуть копию" : "Recover copy"}
            </button>
          )}
        </div>
      )}
      {error ? (
        <p role="alert">{error}</p>
      ) : review?.events.some((e) => e.stale) ? (
        <p role="status">
          {ru
            ? "Есть более свежие изменения. Отмена недоступна."
            : "Newer changes exist. Undo is unavailable."}
        </p>
      ) : (
        review?.canUndo && (
          <footer>
            <span>
              {warning} ({count})
            </span>
            <button disabled={!pair} onClick={() => setConfirming(true)}>
              {ru ? "Отменить операцию" : "Undo operation"}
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
            action: ru ? "Отменить операцию" : "Undo operation",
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
