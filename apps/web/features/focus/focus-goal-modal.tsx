import { msg, t } from "../../locales";
import { useEffect, useState } from "react";
import { Save, X } from "lucide-react";
import type { FocusData } from "../../../../packages/contracts";
import { Choice } from "../../components/inputs";

const GOAL_OPTIONS = [15, 30, 45, 60, 90, 120, 180, 240, 300, 360, 480];

function goalLabel(mins: number, ru: boolean) {
  if (mins < 60) return t(ru, "focusMinutesFull", { mins });
  const h = mins / 60;
  if (Number.isInteger(h)) {
    const key = h === 1 ? "focusHourOne" : h < 5 ? "focusHourFew" : "focusHourMany";
    return t(ru, key, { h });
  }
  return t(ru, "focusHoursFrac", { h });
}

export function FocusGoalModal({
  data,
  ru,
  onSave,
  onClose,
}: {
  data: FocusData;
  ru: boolean;
  onSave: (
    patch: Pick<FocusData, "dailyGoalMinutes" | "resetHour" | "includeWeekends">,
  ) => void;
  onClose: () => void;
}) {
  const [goal, setGoal] = useState(
    GOAL_OPTIONS.includes(data.dailyGoalMinutes)
      ? data.dailyGoalMinutes
      : GOAL_OPTIONS.reduce((best, cur) =>
          Math.abs(cur - data.dailyGoalMinutes) <
          Math.abs(best - data.dailyGoalMinutes)
            ? cur
            : best,
        ),
  );
  const [resetHour, setResetHour] = useState(data.resetHour ?? 0);
  const [includeWeekends, setIncludeWeekends] = useState(
    data.includeWeekends !== false,
  );

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !document.querySelector(".choiceMenu")) {
        e.preventDefault();
        onClose();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  const goalChoices: [string, string][] = GOAL_OPTIONS.map((m) => [
    String(m),
    goalLabel(m, ru),
  ]);
  const hourChoices: [string, string][] = Array.from({ length: 24 }, (_, h) => [
    String(h),
    `${String(h).padStart(2, "0")}:00`,
  ]);

  return (
    <div
      className="focusGoalBackdrop"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        className="focusGoalDialog"
        role="dialog"
        aria-modal="true"
        aria-label={msg(ru).focusEditYourDailyGoal}
      >
        <div className="focusGoalModalBody">
          <h2>{msg(ru).focusEditYourDailyGoal}</h2>
          <div className="focusGoalField">
            <span>{msg(ru).focusDailyGoal}</span>
            <Choice
              label={msg(ru).focusDailyGoal}
              value={String(goal)}
              options={goalChoices}
              change={(v) => setGoal(Number(v))}
            />
          </div>
          <div className="focusGoalField">
            <span>
              {msg(ru).focusClearDailyProgressAt}
            </span>
            <Choice
              label={
                msg(ru).focusClearDailyProgressAt
              }
              value={String(resetHour)}
              options={hourChoices}
              change={(v) => setResetHour(Number(v))}
            />
          </div>
          <label className="focusGoalCheck">
            <input
              type="checkbox"
              checked={includeWeekends}
              onChange={(e) => setIncludeWeekends(e.target.checked)}
            />
            <span>
              {msg(ru).focusIncludeWeekendsInStreaks}
            </span>
          </label>
          <div className="focusGoalActions">
            <button
              type="button"
              className="focusPrimaryBtn"
              onClick={() => {
                onSave({
                  dailyGoalMinutes: goal,
                  resetHour,
                  includeWeekends,
                });
                onClose();
              }}
            >
              <Save />
              {msg(ru).save}
            </button>
            <button type="button" onClick={onClose}>
              <X />
              {msg(ru).cancel}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
