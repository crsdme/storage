import { useState } from "react";
import { Save } from "lucide-react";
import type { FocusData } from "../../../../packages/contracts";
import { msg, t } from "../../locales";
import {
  Button,
  Checkbox,
  Dialog,
  DialogBody,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  Field,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "../../components/ui";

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
  const m = msg(ru);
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

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent
        className="max-w-[380px]"
        closeLabel={m.close}
        aria-label={m.focusEditYourDailyGoal}
      >
        <DialogHeader>
          <DialogTitle>{m.focusEditYourDailyGoal}</DialogTitle>
        </DialogHeader>
        <DialogBody>
          <Field label={m.focusDailyGoal}>
            <Select value={String(goal)} onValueChange={(v) => setGoal(Number(v))}>
              <SelectTrigger aria-label={m.focusDailyGoal}>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {GOAL_OPTIONS.map((mins) => (
                  <SelectItem key={mins} value={String(mins)}>
                    {goalLabel(mins, ru)}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </Field>
          <Field label={m.focusClearDailyProgressAt}>
            <Select
              value={String(resetHour)}
              onValueChange={(v) => setResetHour(Number(v))}
            >
              <SelectTrigger aria-label={m.focusClearDailyProgressAt}>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {Array.from({ length: 24 }, (_, h) => (
                  <SelectItem key={h} value={String(h)}>
                    {`${String(h).padStart(2, "0")}:00`}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </Field>
          <label className="flex items-center gap-2.5 text-[13px] cursor-pointer pt-1">
            <Checkbox
              checked={includeWeekends}
              onCheckedChange={(v) => setIncludeWeekends(v === true)}
            />
            <span>{m.focusIncludeWeekendsInStreaks}</span>
          </label>
        </DialogBody>
        <DialogFooter>
          <Button variant="ghost" onClick={onClose}>
            {m.cancel}
          </Button>
          <Button
            variant="primary"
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
            {m.save}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
