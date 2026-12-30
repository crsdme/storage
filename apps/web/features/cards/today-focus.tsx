import { msg } from "../../locales";
import { useEffect, useState } from "react";
import { AlertCircle, CheckCircle2, Pin, Sun } from "lucide-react";
import type { Card, Language } from "../../../../packages/contracts";
import { Checkbox } from "../../components/ui";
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
    <section
      className="mb-[18px] px-3.5 py-3 rounded-[10px] border border-edge bg-surface flex flex-col gap-2.5"
      aria-label={msg(ru).focusMyDay}
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="inline-flex items-center gap-[7px] text-[13px] font-medium text-fg capitalize">
          <Sun className="w-3.5 h-3.5 text-muted" />
          <span>{formattedDate}</span>
        </div>
        <div className="flex flex-wrap items-center gap-3 text-[12px] text-muted">
          {overdue.length > 0 && (
            <span className="inline-flex items-center gap-1 text-danger" data-today-stat="overdue">
              <AlertCircle className="w-3 h-3 opacity-80" />
              {msg(ru).overdue}: <b className="font-semibold text-danger">{overdue.length}</b>
            </span>
          )}
          <span className="inline-flex items-center gap-1" data-today-stat="today">
            {msg(ru).focusDueToday}: <b className="font-semibold text-fg">{dueToday.length}</b>
          </span>
          {pinned.length > 0 && (
            <span className="inline-flex items-center gap-1" data-today-stat="pinned">
              <Pin className="w-3 h-3 opacity-75" />
              {msg(ru).pinned}: <b className="font-semibold text-fg">{pinned.length}</b>
            </span>
          )}
          <span className="inline-flex items-center gap-1 text-[#22c55e]" data-today-stat="done">
            <CheckCircle2 className="w-3 h-3 opacity-80" />
            {msg(ru).done2}: <b className="font-semibold text-[#22c55e]">{doneToday.length}</b>
          </span>
        </div>
      </div>

      {totalPlanned > 0 && (
        <div className="flex items-center gap-2.5">
          <div
            className="flex-1 h-1 rounded-full bg-chip overflow-hidden"
            role="progressbar"
            aria-valuenow={percent}
            aria-valuemin={0}
            aria-valuemax={100}
            aria-label={msg(ru).focusTodayProgress}
          >
            <div
              className="h-full rounded-full bg-accent transition-[width] duration-200"
              style={{ width: `${percent}%` }}
            />
          </div>
          <small className="text-[11.5px] text-muted whitespace-nowrap">
            {doneToday.length}/{totalPlanned} ({percent}%)
          </small>
        </div>
      )}

      {pinned.length > 0 && (
        <div>
          <h4 className="inline-flex items-center gap-1.5 m-0 mb-1.5 text-[12px] text-muted font-normal">
            <Pin className="w-[13px] h-[13px]" />
            {msg(ru).focusPinnedFocus} <small>{pinned.length}</small>
          </h4>
          <div className="flex flex-col gap-0.5">
            {pinned.map((item) => (
              <div className="flex items-center gap-2 px-1.5 py-1 rounded-md hover:bg-hover" key={item.id}>
                {item.type === 31 && (
                  <Checkbox
                    aria-label={item.name}
                    checked={!!item.done}
                    onCheckedChange={() => onCommit({ ...item, done: !item.done })}
                  />
                )}
                <button
                  type="button"
                  className="flex-1 text-left text-[13px] text-fg justify-start"
                  onClick={() => onSelect(item.id)}
                >
                  {item.name}
                </button>
              </div>
            ))}
          </div>
        </div>
      )}

      {doneToday.length > 0 && (
        <details>
          <summary className="inline-flex items-center gap-1.5 mb-1.5 text-[12px] text-muted cursor-pointer">
            <CheckCircle2 className="w-[13px] h-[13px]" />
            {msg(ru).focusCompletedToday} ({doneToday.length})
          </summary>
          <div className="flex flex-col gap-0.5">
            {doneToday.map((item) => (
              <div className="flex items-center gap-2 px-1.5 py-1 rounded-md hover:bg-hover" key={item.id}>
                <Checkbox
                  aria-label={item.name}
                  checked={!!item.done}
                  onCheckedChange={() => onCommit({ ...item, done: false })}
                />
                <button
                  type="button"
                  className="flex-1 text-left text-[13px] text-muted line-through justify-start"
                  onClick={() => onSelect(item.id)}
                >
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
