import { useEffect, useState } from "react";
import { AlertCircle, CheckCircle2, Pin, Sun } from "lucide-react";
import type { Card, Language } from "../../../../packages/contracts";
import { useLibrary } from "../../contexts/library-context";
import { day } from "../../lib/data";
import { getHideTodaySummary } from "../../lib/ui-state";

function localDateKey(value?: string | number | null): string {
  if (!value) return "";
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return "";
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

export function TodayFocus({
  lang,
  ru,
  onSelect,
  onCommit,
}: {
  lang: Language;
  ru: boolean;
  onSelect: (id: Card["id"]) => void;
  onCommit: (card: Card) => void;
}) {
  const { db } = useLibrary();
  const [hidden, setHidden] = useState(getHideTodaySummary);
  useEffect(() => {
    const sync = () => setHidden(getHideTodaySummary());
    window.addEventListener("storage:list-meta", sync);
    window.addEventListener("storage", sync);
    return () => {
      window.removeEventListener("storage:list-meta", sync);
      window.removeEventListener("storage", sync);
    };
  }, []);
  if (hidden) return null;
  const today = day();

  const isDueOrRemindToday = (x: Card) =>
    !x.done &&
    ((!!x.due && x.due <= today) || localDateKey(x.remind) === today);

  const overdue = db.items.filter((x) => !x.done && !!x.due && x.due < today);
  const dueToday = db.items.filter(
    (x) => isDueOrRemindToday(x) && !(!!x.due && x.due < today),
  );
  const inMainToday = new Set(
    [...overdue, ...dueToday].map((item) => item.id),
  );
  const pinned = db.items.filter(
    (x) => !x.done && x.pin && !inMainToday.has(x.id),
  );
  const doneToday = db.items.filter(
    (x) =>
      x.done &&
      ((x.doneAt && localDateKey(x.doneAt) === today) ||
        (x.due === today && !x.doneAt)),
  );

  const totalPlanned = overdue.length + dueToday.length + doneToday.length;
  const percent =
    totalPlanned > 0 ? Math.round((doneToday.length / totalPlanned) * 100) : 0;

  const formattedDate = new Date(today + "T12:00").toLocaleDateString(lang, {
    weekday: "long",
    day: "numeric",
    month: "long",
  });

  return (
    <section className="todayFocus" aria-label={ru ? "Мой день" : "My Day"}>
      <div className="todayFocusHead">
        <div className="todayFocusDate">
          <Sun />
          <span>{formattedDate}</span>
        </div>
        <div className="todayFocusStats">
          {overdue.length > 0 && (
            <span className="todayStat overdue" data-today-stat="overdue">
              <AlertCircle />
              {ru ? "Просрочено" : "Overdue"}: <b>{overdue.length}</b>
            </span>
          )}
          <span className="todayStat" data-today-stat="today">
            {ru ? "На сегодня" : "Due today"}: <b>{dueToday.length}</b>
          </span>
          {pinned.length > 0 && (
            <span className="todayStat" data-today-stat="pinned">
              <Pin />
              {ru ? "Закреплено" : "Pinned"}: <b>{pinned.length}</b>
            </span>
          )}
          <span className="todayStat done" data-today-stat="done">
            <CheckCircle2 />
            {ru ? "Выполнено" : "Done"}: <b>{doneToday.length}</b>
          </span>
        </div>
      </div>

      {totalPlanned > 0 && (
        <div className="todayProgressRow">
          <div
            className="todayProgressTrack"
            role="progressbar"
            aria-valuenow={percent}
            aria-valuemin={0}
            aria-valuemax={100}
            aria-label={ru ? "Прогресс за сегодня" : "Today progress"}
          >
            <div
              className="todayProgressFill"
              style={{ width: `${percent}%` }}
            />
          </div>
          <small>
            {doneToday.length}/{totalPlanned} ({percent}%)
          </small>
        </div>
      )}

      {pinned.length > 0 && (
        <div className="todaySubBlock">
          <h4>
            <Pin />
            {ru ? "Закреплено в фокусе" : "Pinned focus"}{" "}
            <small>{pinned.length}</small>
          </h4>
          <div className="todayCompactList">
            {pinned.map((item) => (
              <div className="todayCompactRow" key={item.id}>
                {item.type === 31 && (
                  <input
                    type="checkbox"
                    aria-label={item.name}
                    checked={!!item.done}
                    onChange={() => onCommit({ ...item, done: !item.done })}
                  />
                )}
                <button type="button" onClick={() => onSelect(item.id)}>
                  {item.name}
                </button>
              </div>
            ))}
          </div>
        </div>
      )}

      {doneToday.length > 0 && (
        <details className="todayDoneDetails">
          <summary>
            <CheckCircle2 />
            {ru ? "Выполнено сегодня" : "Completed today"} ({doneToday.length})
          </summary>
          <div className="todayCompactList">
            {doneToday.map((item) => (
              <div className="todayCompactRow done" key={item.id}>
                <input
                  type="checkbox"
                  aria-label={item.name}
                  checked={!!item.done}
                  onChange={() => onCommit({ ...item, done: false })}
                />
                <button type="button" onClick={() => onSelect(item.id)}>
                  {item.name}
                </button>
              </div>
            ))}
          </div>
        </details>
      )}
    </section>
  );
}
