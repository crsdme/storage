import { msg } from "../../locales";
import type { Card, Language } from "../../../../packages/contracts";
import React from "react";
import {
  Bell,
  ChevronLeft,
  ChevronRight,
  Circle,
  CheckCircle2,
} from "lucide-react";
import { day } from "../../lib/data";

export function localTime(value?: string | Date) {
  if (!value) return "";
  const d = new Date(value);
  return new Date(d.getTime() - d.getTimezoneOffset() * 60000)
    .toISOString()
    .slice(0, 16);
}
export function onDate(card: Card, date: string) {
  return card.due === date || localTime(card.remind).slice(0, 10) === date;
}
export function monthCells(selected: string) {
  const first = new Date(selected + "T12:00");
  first.setDate(1);
  const start = new Date(first);
  start.setDate(1 - ((first.getDay() + 6) % 7));
  return Array.from({ length: 42 }, (_, i) => {
    const d = new Date(start);
    d.setDate(start.getDate() + i);
    return localTime(d).slice(0, 10);
  });
}
export function Calendar({
  items,
  selected,
  select,
  lang,
  dayTarget,
}: {
  items: Card[];
  selected: string;
  select: (s: string) => void;
  lang: Language;
  dayTarget?: (dayKey: string) => Record<string, unknown>;
}) {
  const ru = lang === "ru",
    today = day();
  const date = new Date(selected + "T12:00");
  const days = monthCells(selected);
  if (days[35].slice(0, 7) !== selected.slice(0, 7)) days.splice(35);
  const format = (key: string, options: Intl.DateTimeFormatOptions) =>
    new Date(key + "T12:00").toLocaleDateString(lang, options);
  function shift(offset: number) {
    const d = new Date(date);
    d.setDate(1);
    d.setMonth(d.getMonth() + offset);
    const last = new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate();
    d.setDate(Math.min(last, date.getDate()));
    select(localTime(d).slice(0, 10));
  }
  const entries = new Map();
  for (const item of items) {
    const reminder = localTime(item.remind).slice(0, 10);
    for (const key of new Set([item.due, reminder])) {
      if (!key) continue;
      if (!entries.has(key))
        entries.set(key, { due: 0, done: 0, bells: 0, names: [], labels: [] });
      const group = entries.get(key);
      if (item.due === key) group[item.done ? "done" : "due"]++;
      if (reminder === key && !item.done) group.bells++;
      group.names.push(item.name);
      group.labels.push({
        name: item.name,
        done: item.done,
        alarm: reminder === key,
        time: reminder === key ? localTime(item.remind).slice(11) : "",
      });
    }
  }
  return (
    <section className="month mt-[18px]">
      <div className="monthBar [&_h2]:text-lg">
        <h2>{format(selected, { month: "long", year: "numeric" })}</h2>
        <button onClick={() => select(today)}>
          {msg(ru).today}
        </button>
        <button
          title={msg(ru).viewsPreviousMonth}
          onClick={() => shift(-1)}
        >
          <ChevronLeft />
        </button>
        <button
          title={msg(ru).viewsNextMonth}
          onClick={() => shift(1)}
        >
          <ChevronRight />
        </button>
      </div>
      <div className="monthDays bg-transparent gap-1 border-0 rounded-none overflow-visible [&>small]:bg-transparent [&>small]:pt-1.5 [&>small]:pb-2 [&>small]:text-muted [&>button]:rounded-lg [&>button]:bg-surface [&>button]:border [&>button]:border-edge [&>button]:text-fg [&>button]:h-[clamp(74px,9vh,99px)] [&>button]:gap-[3px] [&>button]:p-1.5 [&>button]:overflow-hidden [&>button]:justify-start [&>button]:relative [&>button.neighbor]:bg-subtle [&>button.neighbor]:border-transparent [&>button.neighbor]:text-muted [&>button:hover]:bg-surface-2 [&>button:hover]:border-edge-strong [&>button[aria-pressed='true']]:bg-accent-soft [&>button[aria-pressed='true']]:border-accent [&>button[aria-pressed='true']]:shadow-none [&>button[data-drop='active']]:outline [&>button[data-drop='active']]:outline-[1.5px] [&>button[data-drop='active']]:outline-accent [&>button[data-drop='active']]:bg-[color-mix(in_srgb,var(--blue)_22%,transparent)] [@media(max-height:740px)]:[&>button]:h-[67px] [@media(max-height:740px)]:[&>button]:p-1 [@media(max-height:740px)]:[&>button]:gap-px [&>button>span:first-child]:flex-none [&>button>span:first-child]:inline-flex [&>button>span:first-child]:items-center [&>button>span:first-child]:text-xs [&>button>span:first-child]:font-medium [&>button>span:first-child]:leading-[1.2] [&>button[aria-current='date']>span:first-child]:bg-transparent [&>button[aria-current='date']>span:first-child]:text-accent [&>button[aria-current='date']>span:first-child]:font-bold [&_.eventLine]:flex-none [&_.eventLine]:w-full [&_.eventLine]:truncate [&_.eventLine]:rounded [&_.eventLine]:border-l-2 [&_.eventLine]:border-accent [&_.eventLine]:bg-accent-soft [&_.eventLine]:text-fg [&_.eventLine]:font-medium [&_.eventLine]:py-[3px] [&_.eventLine]:px-[5px] [&_.eventLine]:text-[11px] [&_.eventLine]:tracking-[-0.015em] [&_.eventLine.ringing]:border-[#edb86b] [&_.eventLine.ringing]:bg-[rgba(237,184,107,0.2)] [&_.eventLine.complete]:text-muted [&_.eventLine.complete]:border-edge-strong [&_.eventLine.complete]:bg-surface-2 [&_.eventLine.complete]:line-through [@media(max-height:740px)]:[&_.eventLine]:py-0.5 [@media(max-height:740px)]:[&_.eventLine]:px-1 [&_.dayMarks]:absolute [&_.dayMarks]:right-1.5 [&_.dayMarks]:top-[9px] [&_.dayMarks]:gap-[3px] [&_.dayMarks_small]:text-[11px]">
        {days.slice(0, 7).map((key) => (
          <small key={key}>{format(key, { weekday: "short" })}</small>
        ))}
        {days.map((key) => {
          const entry = entries.get(key);
          return (
            <button
              key={key}
              data-day={key}
              aria-pressed={selected === key}
              aria-current={key === today ? "date" : undefined}
              aria-label={format(key, { dateStyle: "full" })}
              title={entry?.names.join("\n")}
              className={
                key.slice(0, 7) !== selected.slice(0, 7) ? "neighbor" : ""
              }
              onClick={() => select(key)}
              {...dayTarget?.(key)}
            >
              <span>{Number(key.slice(-2))}</span>
              {entry?.labels
                .slice(0, 2)
                .map(
                  (
                    a: {
                      name: string;
                      done: boolean;
                      alarm: boolean;
                      time: string;
                    },
                    i: number,
                  ) => (
                    <span
                      key={i}
                      className={
                        "eventLine" +
                        (a.done ? " complete" : a.alarm ? " ringing" : "")
                      }
                    >
                      {a.time && a.time + " "}
                      {a.name}
                    </span>
                  ),
                )}
              <span className="dayMarks">
                {entry?.due > 0 && (
                  <small className="blue">
                    <Circle />
                    {entry.due}
                  </small>
                )}
                {entry?.bells > 0 && (
                  <small className="alarm">
                    <Bell />
                    {entry.bells}
                  </small>
                )}
                {entry?.done > 0 && (
                  <small>
                    <CheckCircle2 />
                    {entry.done}
                  </small>
                )}
              </span>
            </button>
          );
        })}
      </div>
      <div className="monthCaption pt-[5px] pb-4">
        <span>
          {format(selected, { weekday: "long", day: "numeric", month: "long" })}
        </span>
        <small>
          <Circle className="blue" />
          {msg(ru).viewsDue}
        </small>
        <small>
          <Bell className="alarm" />
          {msg(ru).reminder}
        </small>
      </div>
    </section>
  );
}
