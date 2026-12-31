import { msg, t } from "../../locales";
import { useMemo, useState } from "react";
import { CheckCircle2, PlusCircle } from "lucide-react";
import type { Card, Language } from "../../../../packages/contracts";
import {
  formatDuration,
  shiftDateKey,
  type DayFocusSummary,
} from "../../lib/focus";

const WEEKS = 52;

export function FocusHeatmap({
  byDate,
  todayKey,
  dailyGoalMinutes,
  cards,
  onOpenCard,
  lang,
  ru,
}: {
  byDate: Map<string, DayFocusSummary>;
  todayKey: string;
  dailyGoalMinutes: number;
  cards: Card[];
  onOpenCard: (card: Card) => void;
  lang: Language;
  ru: boolean;
}) {
  const [selectedDay, setSelectedDay] = useState(todayKey);

  const { columns, monthLabels } = useMemo(() => {
    const [y, m, d] = todayKey.split("-").map(Number);
    const todayDate = new Date(y, m - 1, d);
    const dow = (todayDate.getDay() + 6) % 7;
    const totalDays = (WEEKS - 1) * 7 + dow + 1;
    const startKey = shiftDateKey(todayKey, -(totalDays - 1));
    const fmtMonth = new Intl.DateTimeFormat(lang, { month: "short" });
    const cols: { key: string; minutes: number; level: number; future: boolean }[][] = [];
    const labels: string[] = [];
    let lastMonth = -1;
    for (let w = 0; w < WEEKS; w++) {
      const col: { key: string; minutes: number; level: number; future: boolean }[] = [];
      let label = "";
      for (let r = 0; r < 7; r++) {
        const key = shiftDateKey(startKey, w * 7 + r);
        const future = key > todayKey;
        const minutes = future ? 0 : (byDate.get(key)?.minutes ?? 0);
        const ratio = minutes / Math.max(1, dailyGoalMinutes);
        const level =
          minutes === 0 ? 0 : ratio >= 1 ? 4 : ratio >= 0.65 ? 3 : ratio >= 0.3 ? 2 : 1;
        if (r === 0) {
          const [cy, cm, cd] = key.split("-").map(Number);
          if (cm !== lastMonth) {
            lastMonth = cm;
            label = fmtMonth.format(new Date(cy, cm - 1, cd));
          }
        }
        col.push({ key, minutes, level, future });
      }
      cols.push(col);
      labels.push(label);
    }
    return { columns: cols, monthLabels: labels };
  }, [byDate, todayKey, dailyGoalMinutes, lang]);

  const cardById = useMemo(
    () => new Map(cards.map((c) => [String(c.id), c])),
    [cards],
  );
  const activeSummary = byDate.get(selectedDay);
  const formattedDay = useMemo(() => {
    const [y, m, d] = selectedDay.split("-").map(Number);
    return new Intl.DateTimeFormat(lang, {
      day: "numeric",
      month: "long",
      weekday: "short",
    }).format(new Date(y, m - 1, d));
  }, [selectedDay, lang]);

  const lvlBg = (lvl: number) =>
    lvl === 4
      ? "bg-accent"
      : lvl === 3
        ? "bg-[color-mix(in_srgb,var(--blue)_70%,var(--surface-2))]"
        : lvl === 2
          ? "bg-[color-mix(in_srgb,var(--blue)_44%,var(--surface-2))]"
          : lvl === 1
            ? "bg-[color-mix(in_srgb,var(--blue)_22%,var(--surface-2))]"
            : "bg-surface-2";

  return (
    <section className="bg-surface border border-edge rounded-xl px-5 py-[18px] flex flex-col gap-3">
      <div className="flex items-center justify-between gap-2">
        <h3 className="m-0 text-[15px] font-semibold text-fg">{msg(ru).focusYearlyActivity}</h3>
        <div className="inline-flex items-center gap-1 text-[11px] text-muted" aria-hidden="true">
          <span>{msg(ru).focusLess}</span>
          {[0, 1, 2, 3, 4].map((lvl) => (
            <span
              key={lvl}
              className={`block w-[11px] h-[11px] rounded-[2.5px] border border-transparent shrink-0 ${lvlBg(lvl)}`}
            />
          ))}
          <span>{msg(ru).focusMore}</span>
        </div>
      </div>
      <div className="overflow-x-auto pb-1">
        <div className="grid grid-cols-[repeat(52,minmax(10px,1fr))] gap-[3px] mb-[5px] text-[10.5px] text-muted" aria-hidden="true">
          {monthLabels.map((lbl, i) => (
            <span key={i} className="whitespace-nowrap overflow-visible">{lbl}</span>
          ))}
        </div>
        <div
          className="focusHeatGrid grid grid-cols-[repeat(52,minmax(10px,1fr))] gap-[3px]"
          role="grid"
          aria-label={msg(ru).focusFocusHeatmap}
        >
          {columns.map((col, ci) => (
            <div className="flex flex-col gap-[3px] min-w-0" key={ci}>
              {col.map((cell) =>
                cell.future ? (
                  <span
                    key={cell.key}
                    className="block w-full aspect-square min-h-0 p-0 rounded-[2.5px] border border-transparent bg-surface-2 shrink-0 opacity-25 pointer-events-none"
                  />
                ) : (
                  <button
                    key={cell.key}
                    type="button"
                    className={
                      `focusCell block w-full aspect-square min-h-0 p-0 rounded-[2.5px] border shrink-0 ${lvlBg(cell.level)} ` +
                      (cell.key === selectedDay ? "border-fg" : "border-transparent")
                    }
                    title={`${cell.key} · ${formatDuration(cell.minutes, ru)}`}
                    aria-label={`${cell.key}: ${formatDuration(cell.minutes, ru)}`}
                    aria-pressed={cell.key === selectedDay}
                    onClick={() => setSelectedDay(cell.key)}
                  />
                ),
              )}
            </div>
          ))}
        </div>
      </div>
      <div className="flex items-center justify-between text-[12.5px] text-muted border-t border-edge pt-2.5">
        <span className="text-fg-soft capitalize">{formattedDay}</span>
        <span>
          {activeSummary ? (
            <>
              <b className="text-fg font-medium">{formatDuration(activeSummary.minutes, ru)}</b>
              {" · "}
              {t(ru, "focusSessionsShort", { count: activeSummary.count })}
            </>
          ) : (
            msg(ru).focusNoSessions
          )}
        </span>
      </div>
      {activeSummary &&
        (activeSummary.completedTasks.length > 0 ||
          activeSummary.createdItems.length > 0) && (
          <div className="flex flex-wrap gap-1.5 pt-1">
            {activeSummary.completedTasks.map((ref) => {
              const card = cardById.get(ref.id);
              return (
                <button
                  key={"done-" + ref.id}
                  type="button"
                  className="inline-flex items-center gap-1.5 min-h-0 px-[9px] py-1 text-[12px] rounded-[7px] border border-edge bg-surface-2 text-fg max-w-[260px]"
                  disabled={!card}
                  onClick={() => card && onOpenCard(card)}
                >
                  <CheckCircle2 className="w-[13px] h-[13px] shrink-0 text-[#64cc9c]" />
                  <span className="truncate">{card?.name ?? ref.name}</span>
                </button>
              );
            })}
            {activeSummary.createdItems.map((ref) => {
              const card = cardById.get(ref.id);
              return (
                <button
                  key={"new-" + ref.id}
                  type="button"
                  className="inline-flex items-center gap-1.5 min-h-0 px-[9px] py-1 text-[12px] rounded-[7px] border border-edge bg-surface-2 text-fg max-w-[260px]"
                  disabled={!card}
                  onClick={() => card && onOpenCard(card)}
                >
                  <PlusCircle className="w-[13px] h-[13px] shrink-0 text-accent" />
                  <span className="truncate">{card?.name ?? ref.name}</span>
                </button>
              );
            })}
          </div>
        )}
    </section>
  );
}
