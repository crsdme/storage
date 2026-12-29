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

  return (
    <section className="focusCard focusHeatmapCard">
      <div className="focusCardHead">
        <h3>{ru ? "Активность за год" : "Yearly activity"}</h3>
        <div className="focusLegend" aria-hidden="true">
          <span>{ru ? "Меньше" : "Less"}</span>
          {[0, 1, 2, 3, 4].map((lvl) => (
            <i key={lvl} className={`focusCell lvl${lvl}`} />
          ))}
          <span>{ru ? "Больше" : "More"}</span>
        </div>
      </div>
      <div className="focusHeatScroll">
        <div className="focusHeatMonths" aria-hidden="true">
          {monthLabels.map((lbl, i) => (
            <span key={i}>{lbl}</span>
          ))}
        </div>
        <div
          className="focusHeatGrid"
          role="grid"
          aria-label={ru ? "Тепловая карта фокуса" : "Focus heatmap"}
        >
          {columns.map((col, ci) => (
            <div className="focusHeatCol" key={ci}>
              {col.map((cell) =>
                cell.future ? (
                  <span key={cell.key} className="focusCell future" />
                ) : (
                  <button
                    key={cell.key}
                    type="button"
                    className={
                      `focusCell lvl${cell.level}` +
                      (cell.key === selectedDay ? " selected" : "")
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
      <div className="focusHeatFoot">
        <span className="focusHeatDate">{formattedDay}</span>
        <span className="focusHeatSummary">
          {activeSummary ? (
            <>
              <b>{formatDuration(activeSummary.minutes, ru)}</b>
              {" · "}
              {ru
                ? `${activeSummary.count} сес.`
                : `${activeSummary.count} ${activeSummary.count === 1 ? "session" : "sessions"}`}
            </>
          ) : ru ? (
            "Нет сессий"
          ) : (
            "No sessions"
          )}
        </span>
      </div>
      {activeSummary &&
        (activeSummary.completedTasks.length > 0 ||
          activeSummary.createdItems.length > 0) && (
          <div className="focusDayItems">
            {activeSummary.completedTasks.map((ref) => {
              const card = cardById.get(ref.id);
              return (
                <button
                  key={"done-" + ref.id}
                  type="button"
                  className="focusDayItem done"
                  disabled={!card}
                  onClick={() => card && onOpenCard(card)}
                >
                  <CheckCircle2 />
                  <span>{card?.name ?? ref.name}</span>
                </button>
              );
            })}
            {activeSummary.createdItems.map((ref) => {
              const card = cardById.get(ref.id);
              return (
                <button
                  key={"new-" + ref.id}
                  type="button"
                  className="focusDayItem created"
                  disabled={!card}
                  onClick={() => card && onOpenCard(card)}
                >
                  <PlusCircle />
                  <span>{card?.name ?? ref.name}</span>
                </button>
              );
            })}
          </div>
        )}
    </section>
  );
}
