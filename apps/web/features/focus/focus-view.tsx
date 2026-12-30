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

  return (
    <div className="focusPage">
      <div className="focusGrid">
        <section className="focusCard focusTimerCard">
          {!active ? (
            <>
              <div className="focusTimerIntro">
                <h3>{msg(ru).focusGetReadyToFocus}</h3>
                <p>
                  {msg(ru).focusChooseASessionLength}
                </p>
              </div>
              <div className="focusStepper">
                <div className="focusStepperVal">
                  <b>{minutes}</b>
                  <span>{msg(ru).focusMins}</span>
                </div>
                <div className="focusStepperBtns">
                  <button
                    type="button"
                    aria-label={msg(ru).focusIncreaseMinutes}
                    onClick={() => adjustMinutes(5)}
                  >
                    <ChevronUp />
                  </button>
                  <button
                    type="button"
                    aria-label={msg(ru).focusDecreaseMinutes}
                    onClick={() => adjustMinutes(-5)}
                  >
                    <ChevronDown />
                  </button>
                </div>
              </div>
              <div className="focusPresets">
                {PRESETS.map((p) => (
                  <button
                    key={p}
                    type="button"
                    aria-pressed={minutes === p}
                    onClick={() => setMinutes(p)}
                  >
                    {p}
                    {msg(ru).focusM}
                  </button>
                ))}
              </div>
              <div className="focusBreakHint">
                {breaks > 0
                  ? t(ru, "focusBreaksSummary", { breaks })
                  : msg(ru).focusNoBreaks}
              </div>
              <label className="focusSkipToggle">
                <Checkbox
                  checked={skipBreaks}
                  onCheckedChange={(v) => setSkipBreaks(v === true)}
                />
                <span>{msg(ru).focusSkipBreaks}</span>
              </label>
              <button
                type="button"
                className="focusStartBtn"
                onClick={() => focus.start(minutes, skipBreaks)}
              >
                <Play />
                {msg(ru).focusStartFocusSession}
              </button>
            </>
          ) : (
            <div className="focusRunning">
              <span className={"focusPhaseBadge" + (isBreak ? " isBreak" : "")}>
                {timer.status === "paused"
                  ? msg(ru).focusPaused
                  : isBreak
                    ? msg(ru).focusBreak
                    : msg(ru).focusFocus}
              </span>
              <div className="focusRingWrap">
                <svg viewBox="0 0 160 160" className="focusRing">
                  <circle cx="80" cy="80" r={RING_R} className="focusRingTrack" />
                  <circle
                    cx="80"
                    cy="80"
                    r={RING_R}
                    className={"focusRingFill" + (isBreak ? " isBreak" : "")}
                    strokeDasharray={RING_C}
                    strokeDashoffset={timerOffset}
                  />
                </svg>
                <div className="focusRingCenter">
                  <b className="focusClock">{formatClock(timer.remainingSec)}</b>
                  <small>
                    {timer.segments.length > 1
                      ? `${timer.segmentIndex + 1} / ${timer.segments.length}`
                      : formatDuration(timer.plannedMinutes, ru)}
                  </small>
                </div>
              </div>
              {(timer.completedTasks.length > 0 ||
                timer.createdItems.length > 0) && (
                <small className="focusSessionLive">
                  {msg(ru).focusDone}: {timer.completedTasks.length} ·{" "}
                  {msg(ru).focusCreated}: {timer.createdItems.length}
                </small>
              )}
              <div className="focusControls">
                {timer.status === "running" ? (
                  <button
                    type="button"
                    className="focusPrimaryBtn"
                    onClick={focus.pause}
                  >
                    <Pause />
                    {msg(ru).focusPause}
                  </button>
                ) : (
                  <button
                    type="button"
                    className="focusPrimaryBtn"
                    onClick={focus.resume}
                  >
                    <Play />
                    {msg(ru).focusResume}
                  </button>
                )}
                {isBreak && (
                  <button type="button" onClick={focus.skipBreak}>
                    <FastForward />
                    {msg(ru).focusSkipBreak}
                  </button>
                )}
                {elapsedFocusSec >= 60 && (
                  <button type="button" onClick={focus.finishEarly}>
                    <Square />
                    {msg(ru).focusFinishLog}
                  </button>
                )}
                <button
                  type="button"
                  title={msg(ru).focusResetTimer}
                  onClick={focus.reset}
                >
                  <RotateCcw />
                </button>
              </div>
            </div>
          )}
        </section>

        <section className="focusCard focusProgressCard">
          <div className="focusCardHead">
            <h3>{msg(ru).focusDailyProgress}</h3>
            <button
              type="button"
              className="focusGoalEditBtn"
              title={msg(ru).focusEditDailyGoal}
              aria-label={msg(ru).focusEditDailyGoal}
              onClick={() => setEditingGoal(true)}
            >
              <Pencil />
            </button>
          </div>
          <div className="focusProgressBody">
            <div className="focusStatCol">
              <small>{msg(ru).focusYesterday}</small>
              <b>{stats.yesterdayMinutes}</b>
              <small>{msg(ru).focusMinutes}</small>
            </div>
            <div className="focusRingWrap">
              <svg viewBox="0 0 160 160" className="focusRing">
                <circle cx="80" cy="80" r={RING_R} className="focusRingTrack" />
                <circle
                  cx="80"
                  cy="80"
                  r={RING_R}
                  className="focusRingFill"
                  strokeDasharray={RING_C}
                  strokeDashoffset={goalOffset}
                />
              </svg>
              <div className="focusRingCenter">
                <small>{msg(ru).focusDailyGoal2}</small>
                <b>{formatDuration(data.dailyGoalMinutes, ru)}</b>
                <small>{stats.goalPct}%</small>
              </div>
            </div>
            <div className="focusStatCol">
              <small>{msg(ru).focusStreak}</small>
              <b>{stats.streak}</b>
              <small>{stats.streak === 1 ? msg(ru).focusDayOne : msg(ru).focusDayMany}</small>
            </div>
          </div>
          <div className="focusCompletedFoot">
            {msg(ru).focusCompleted}{" "}
            <b>{formatDuration(stats.todayMinutes, ru)}</b>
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
