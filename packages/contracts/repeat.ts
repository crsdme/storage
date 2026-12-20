import type { Card } from "./index";

export const intervals = ["daily", "weekly", "monthly"] as const;
export const repeatError =
  "Choose a valid task date and repeat interval / Выберите корректный срок и период повтора задачи";

// Calendar arithmetic uses UTC day numbers. Reminders keep their local wall time.
export function scheduleTask(next: Card, old: Card | undefined, now: Date) {
  if (next.repeat == null) {
    delete next.repeat;
    delete next.monthDay;
    return;
  }
  if (!next.due || next.type !== 31 || !intervals.includes(next.repeat))
    throw Error(repeatError);
  const due = new Date(next.due + "T00:00:00Z");
  if (!Number.isFinite(due.getTime())) throw Error(repeatError);
  if (next.repeat === "monthly")
    next.monthDay =
      (old?.due === next.due && old.repeat === "monthly" && old.monthDay) ||
      due.getUTCDate();
  else delete next.monthDay;
  if (!next.done || !old || old.done) return;

  const today = Date.UTC(now.getFullYear(), now.getMonth(), now.getDate());
  const day = 86400000;
  const date = new Date(due);
  if (next.monthDay) {
    const start = new Date(Math.max(today, due.getTime()));
    // Clamp February without losing the original day for March.
    for (const offset of [0, 1]) {
      date.setUTCFullYear(
        start.getUTCFullYear(),
        start.getUTCMonth() + offset + 1,
        0,
      );
      date.setUTCDate(Math.min(next.monthDay, date.getUTCDate()));
      if (date > start) break;
    }
  } else {
    const step = next.repeat === "weekly" ? 7 : 1;
    const count = Math.max(
      1,
      Math.floor((today - due.getTime()) / (step * day)) + 1,
    );
    date.setUTCDate(date.getUTCDate() + count * step);
  }
  if (date.getUTCFullYear() > 9999) throw Error(repeatError);
  if (next.remind) {
    const alarm = new Date(next.remind);
    alarm.setDate(alarm.getDate() + (date.getTime() - due.getTime()) / day);
    if (alarm.getUTCFullYear() > 9999) throw Error(repeatError);
    next.remind = alarm.toISOString();
  }
  next.due = date.toISOString().slice(0, 10);
  next.done = false;
  next.doneAt = null;
  delete next.inProgress;
  delete next.boardColumn;
  next.steps = next.steps?.map((step) => ({ ...step, done: false }));
}
