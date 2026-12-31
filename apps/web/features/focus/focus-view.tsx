import { msg, t } from "../../locales";
import { useMemo, useState } from "react";
import {
  ChevronDown,
  ChevronUp,
  FastForward,
  Pause,
  Pencil,
  Play,
  RotateCcw,
  Square,
} from "lucide-react";
import type { Card, Language } from "../../../../packages/contracts";
import type { useFocusTimer } from "../../hooks/use-focus-timer";
import {
  computeFocusStats,
  countBreaks,
  dateKeyFromDate,
  formatClock,
  formatDuration,
} from "../../lib/focus";
import { Checkbox } from "../../components/ui";
import { FocusGoalModal } from "./focus-goal-modal";
import { FocusHeatmap } from "./focus-heatmap";

const PRESETS = [15, 25, 30, 45, 60, 90];
const RING_R = 68;
const RING_C = 2 * Math.PI * RING_R;

export function FocusView({
  focus,
  cards,
  onOpenCard,
  lang,
  ru,
}: {
  focus: ReturnType<typeof useFocusTimer>;
  cards: Card[];
  onOpenCard: (card: Card) => void;
  lang: Language;
  ru: boolean;
}) {
  const { data, timer, currentSegment } = focus;
  const [minutes, setMinutes] = useState(data.defaultMinutes);
  const [skipBreaks, setSkipBreaks] = useState(data.skipBreaks);
  const [editingGoal, setEditingGoal] = useState(false);
  const [now] = useState(() => Date.now());
  const todayKey = dateKeyFromDate(new Date(now), data.resetHour ?? 0);
  const stats = useMemo(
    () => computeFocusStats(data, todayKey),
    [data, todayKey],
  );
  const breaks = countBreaks(minutes, skipBreaks);
  const active = timer.status !== "idle";
  const isBreak = currentSegment?.kind === "break";
  const timerProgress =
    active && timer.segmentTotalSec > 0
      ? 1 - timer.remainingSec / timer.segmentTotalSec
      : 0;
  const goalOffset = RING_C * (1 - stats.goalPct / 100);
  const timerOffset = RING_C * (1 - timerProgress);

  const adjustMinutes = (delta: number) => {
    setMinutes((cur) => Math.max(5, Math.min(240, cur + delta)));
  };

  const elapsedFocusSec = active
    ? timer.accumulatedFocusSec +
      (!isBreak ? Math.max(0, timer.segmentTotalSec - timer.remainingSec) : 0)
    : 0;

  const ctrlBtn =
    "border border-edge bg-surface-2 text-fg px-3 py-[7px] hover:bg-hover";
  const primaryBtn =
    "bg-primary text-primary-fg px-4 py-[7px] rounded-lg font-medium justify-center hover:bg-[var(--primary-hover)] hover:text-primary-fg";

  return (
    <div className="focusPage flex flex-col gap-3.5 pt-1.5 pb-6">
      <div className="grid grid-cols-2 max-[860px]:grid-cols-1 gap-3.5">
        <section className="bg-surface border border-edge rounded-xl px-5 py-[18px] flex flex-col gap-3.5 items-center text-center justify-center min-h-[310px]">
          {!active ? (
            <>
              <div>
                <h3 className="m-0 text-[15px] font-semibold text-fg">{msg(ru).focusGetReadyToFocus}</h3>
                <p className="mt-1.5 mb-0 mx-auto max-w-[320px] text-[12.5px] leading-[1.5] text-muted">
                  {msg(ru).focusChooseASessionLength}
                </p>
              </div>
              <div className="inline-flex items-stretch border border-edge rounded-[10px] bg-surface-2 overflow-hidden">
                <div className="flex flex-col items-center justify-center min-w-[96px] px-[18px] py-2.5">
                  <b className="text-[30px] font-semibold leading-[1.05] tabular-nums text-fg">{minutes}</b>
                  <span className="text-[11.5px] text-muted mt-0.5">{msg(ru).focusMins}</span>
                </div>
                <div className="flex flex-col border-l border-edge">
                  <button
                    type="button"
                    className="flex-1 min-h-0 px-2.5 py-1 rounded-none justify-center"
                    aria-label={msg(ru).focusIncreaseMinutes}
                    onClick={() => adjustMinutes(5)}
                  >
                    <ChevronUp />
                  </button>
                  <button
                    type="button"
                    className="flex-1 min-h-0 px-2.5 py-1 rounded-none justify-center border-t border-edge"
                    aria-label={msg(ru).focusDecreaseMinutes}
                    onClick={() => adjustMinutes(-5)}
                  >
                    <ChevronDown />
                  </button>
                </div>
              </div>
              <div className="flex flex-wrap justify-center gap-[5px]">
                {PRESETS.map((p) => (
                  <button
                    key={p}
                    type="button"
                    aria-pressed={minutes === p}
                    className="min-h-0 h-[26px] px-[9px] text-[12px] rounded-full border border-edge bg-transparent text-muted aria-pressed:border-accent aria-pressed:bg-accent-soft aria-pressed:text-fg"
                    onClick={() => setMinutes(p)}
                  >
                    {p}
                    {msg(ru).focusM}
                  </button>
                ))}
              </div>
              <div className="text-[12px] text-muted">
                {breaks > 0
                  ? t(ru, "focusBreaksSummary", { breaks })
                  : msg(ru).focusNoBreaks}
              </div>
              <label className="inline-flex items-center gap-2 text-[13px] text-fg-soft cursor-pointer">
                <Checkbox
                  checked={skipBreaks}
                  onCheckedChange={(v) => setSkipBreaks(v === true)}
                />
                <span>{msg(ru).focusSkipBreaks}</span>
              </label>
              <button
                type="button"
                className={"focusStartBtn " + primaryBtn}
                onClick={() => focus.start(minutes, skipBreaks)}
              >
                <Play />
                {msg(ru).focusStartFocusSession}
              </button>
            </>
          ) : (
            <div className="flex flex-col items-center gap-3.5 w-full">
              <span
                className={
                  "text-[11.5px] px-2.5 py-0.5 rounded-full border " +
                  (isBreak
                    ? "bg-[#64cc9c1f] text-[#9be0be] border-[#64cc9c40]"
                    : "bg-accent-soft text-fg border-accent/45")
                }
              >
                {timer.status === "paused"
                  ? msg(ru).focusPaused
                  : isBreak
                    ? msg(ru).focusBreak
                    : msg(ru).focusFocus}
              </span>
              <div className="relative w-[152px] h-[152px] flex items-center justify-center">
                <svg viewBox="0 0 160 160" className="w-full h-full -rotate-90">
                  <circle cx="80" cy="80" r={RING_R} className="fill-none stroke-[var(--edge-strong)]" strokeWidth={8} />
                  <circle
                    cx="80"
                    cy="80"
                    r={RING_R}
                    className={
                      "fill-none transition-[stroke-dashoffset] duration-200 ease-linear " +
                      (isBreak ? "stroke-[#64cc9c]" : "stroke-[var(--blue)]")
                    }
                    strokeWidth={8}
                    strokeLinecap="round"
                    strokeDasharray={RING_C}
                    strokeDashoffset={timerOffset}
                  />
                </svg>
                <div className="absolute inset-0 flex flex-col items-center justify-center gap-0.5">
                  <b className="focusClock text-[28px] tracking-[-0.02em] font-semibold text-fg tabular-nums">
                    {formatClock(timer.remainingSec)}
                  </b>
                  <small>
                    {timer.segments.length > 1
                      ? `${timer.segmentIndex + 1} / ${timer.segments.length}`
                      : formatDuration(timer.plannedMinutes, ru)}
                  </small>
                </div>
              </div>
              {(timer.completedTasks.length > 0 ||
                timer.createdItems.length > 0) && (
                <small className="text-muted text-[12px]">
                  {msg(ru).focusDone}: {timer.completedTasks.length} ·{" "}
                  {msg(ru).focusCreated}: {timer.createdItems.length}
                </small>
              )}
              <div className="flex flex-wrap justify-center gap-2">
                {timer.status === "running" ? (
                  <button
                    type="button"
                    className={primaryBtn}
                    onClick={focus.pause}
                  >
                    <Pause />
                    {msg(ru).focusPause}
                  </button>
                ) : (
                  <button
                    type="button"
                    className={primaryBtn}
                    onClick={focus.resume}
                  >
                    <Play />
                    {msg(ru).focusResume}
                  </button>
                )}
                {isBreak && (
                  <button type="button" className={ctrlBtn} onClick={focus.skipBreak}>
                    <FastForward />
                    {msg(ru).focusSkipBreak}
                  </button>
                )}
                {elapsedFocusSec >= 60 && (
                  <button type="button" className={ctrlBtn} onClick={focus.finishEarly}>
                    <Square />
                    {msg(ru).focusFinishLog}
                  </button>
                )}
                <button
                  type="button"
                  className={ctrlBtn}
                  title={msg(ru).focusResetTimer}
                  onClick={focus.reset}
                >
                  <RotateCcw />
                </button>
              </div>
            </div>
          )}
        </section>

        <section className="focusProgressCard bg-surface border border-edge rounded-xl px-5 py-[18px] flex flex-col gap-3.5">
          <div className="flex items-center justify-between gap-2">
            <h3 className="m-0 text-[15px] font-semibold text-fg">{msg(ru).focusDailyProgress}</h3>
            <button
              type="button"
              className="min-h-0 p-1.5"
              title={msg(ru).focusEditDailyGoal}
              aria-label={msg(ru).focusEditDailyGoal}
              onClick={() => setEditingGoal(true)}
            >
              <Pencil />
            </button>
          </div>
          <div className="flex-1 grid grid-cols-[1fr_auto_1fr] items-center gap-2.5 py-1.5">
            <div className="flex flex-col items-center gap-0.5 text-center">
              <small>{msg(ru).focusYesterday}</small>
              <b className="text-[24px] font-semibold text-fg tabular-nums">{stats.yesterdayMinutes}</b>
              <small>{msg(ru).focusMinutes}</small>
            </div>
            <div className="relative w-[152px] h-[152px] flex items-center justify-center">
              <svg viewBox="0 0 160 160" className="w-full h-full -rotate-90">
                <circle cx="80" cy="80" r={RING_R} className="fill-none stroke-[var(--edge-strong)]" strokeWidth={8} />
                <circle
                  cx="80"
                  cy="80"
                  r={RING_R}
                  className="fill-none stroke-[var(--blue)] transition-[stroke-dashoffset] duration-200 ease-linear"
                  strokeWidth={8}
                  strokeLinecap="round"
                  strokeDasharray={RING_C}
                  strokeDashoffset={goalOffset}
                />
              </svg>
              <div className="absolute inset-0 flex flex-col items-center justify-center gap-0.5">
                <small>{msg(ru).focusDailyGoal2}</small>
                <b className="text-[22px] font-semibold text-fg tabular-nums">{formatDuration(data.dailyGoalMinutes, ru)}</b>
                <small>{stats.goalPct}%</small>
              </div>
            </div>
            <div className="flex flex-col items-center gap-0.5 text-center">
              <small>{msg(ru).focusStreak}</small>
              <b className="text-[24px] font-semibold text-fg tabular-nums">{stats.streak}</b>
              <small>{stats.streak === 1 ? msg(ru).focusDayOne : msg(ru).focusDayMany}</small>
            </div>
          </div>
          <div className="text-center text-[12.5px] text-muted">
            {msg(ru).focusCompleted}{" "}
            <b className="text-fg font-medium">{formatDuration(stats.todayMinutes, ru)}</b>
          </div>
        </section>
      </div>

      <FocusHeatmap
        byDate={stats.byDate}
        todayKey={todayKey}
        dailyGoalMinutes={data.dailyGoalMinutes}
        cards={cards}
        onOpenCard={onOpenCard}
        lang={lang}
        ru={ru}
      />

      {editingGoal && (
        <FocusGoalModal
          data={data}
          ru={ru}
          onSave={(patch) => void focus.saveConfig(patch)}
          onClose={() => setEditingGoal(false)}
        />
      )}
    </div>
  );
}
