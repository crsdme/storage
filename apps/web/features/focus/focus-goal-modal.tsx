import { useEffect, useState } from "react";
import { Save, X } from "lucide-react";
import type { FocusData } from "../../../../packages/contracts";
import { Choice } from "../../components/inputs";

const GOAL_OPTIONS = [15, 30, 45, 60, 90, 120, 180, 240, 300, 360, 480];

function goalLabel(mins: number, ru: boolean) {
  if (mins < 60) return ru ? `${mins} мин` : `${mins} minutes`;
  const h = mins / 60;
  if (Number.isInteger(h)) {
    return ru
      ? `${h} ${h === 1 ? "час" : h < 5 ? "часа" : "часов"}`
      : `${h} ${h === 1 ? "hour" : "hours"}`;
  }
  return ru ? `${h} часа` : `${h} hours`;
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
        aria-label={ru ? "Изменить дневную цель" : "Edit your daily goal"}
      >
        <div className="focusGoalModalBody">
          <h2>{ru ? "Изменить дневную цель" : "Edit your daily goal"}</h2>
          <div className="focusGoalField">
            <span>{ru ? "Дневная цель" : "Daily goal"}</span>
            <Choice
              label={ru ? "Дневная цель" : "Daily goal"}
              value={String(goal)}
              options={goalChoices}
              change={(v) => setGoal(Number(v))}
            />
          </div>
          <div className="focusGoalField">
            <span>
              {ru
                ? "Сбрасывать дневной прогресс в"
                : "Clear daily progress at"}
            </span>
            <Choice
              label={
                ru
                  ? "Сбрасывать дневной прогресс в"
                  : "Clear daily progress at"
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
              {ru
                ? "Учитывать выходные в серии дней"
                : "Include weekends in streaks"}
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
              {ru ? "Сохранить" : "Save"}
            </button>
            <button type="button" onClick={onClose}>
              <X />
              {ru ? "Отмена" : "Cancel"}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
