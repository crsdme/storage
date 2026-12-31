import { t } from "../locales";
import type {
  FocusCardRef,
  FocusData,
  FocusSession,
} from "../../../packages/contracts";

export const DEFAULT_FOCUS_DATA: FocusData = {
  dailyGoalMinutes: 120,
  defaultMinutes: 30,
  skipBreaks: false,
  resetHour: 0,
  includeWeekends: true,
  sessions: [],
};

export type FocusSegment = {
  kind: "focus" | "break";
  minutes: number;
};

export function planSegments(
  totalMinutes: number,
  skipBreaks: boolean,
): FocusSegment[] {
  const mins = Math.max(5, Math.min(240, Math.round(totalMinutes)));
  if (skipBreaks || mins <= 30) return [{ kind: "focus", minutes: mins }];
  const block = mins <= 50 ? 25 : 30;
  const segments: FocusSegment[] = [];
  let left = mins;
  while (left > 0) {
    const chunk = left > block + 10 ? block : left;
    segments.push({ kind: "focus", minutes: chunk });
    left -= chunk;
    if (left > 0) segments.push({ kind: "break", minutes: 5 });
  }
  return segments;
}

export function countBreaks(totalMinutes: number, skipBreaks: boolean) {
  return planSegments(totalMinutes, skipBreaks).filter(
    (s) => s.kind === "break",
  ).length;
}

export function dateKeyFromDate(d: Date, resetHour = 0) {
  const shifted =
    resetHour > 0 ? new Date(d.getTime() - resetHour * 3600_000) : d;
  const y = shifted.getFullYear();
  const m = String(shifted.getMonth() + 1).padStart(2, "0");
  const day = String(shifted.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

export function shiftDateKey(key: string, deltaDays: number) {
  const [y, m, d] = key.split("-").map(Number);
  const dt = new Date(y, m - 1, d + deltaDays);
  return dateKeyFromDate(dt);
}

function isWeekendKey(key: string) {
  const [y, m, d] = key.split("-").map(Number);
  const dow = new Date(y, m - 1, d).getDay();
  return dow === 0 || dow === 6;
}

export type DayFocusSummary = {
  minutes: number;
  count: number;
  sessions: FocusSession[];
  completedTasks: FocusCardRef[];
  createdItems: FocusCardRef[];
};

function mergeRefs(target: FocusCardRef[], incoming?: FocusCardRef[]) {
  if (!incoming?.length) return;
  const seen = new Set(target.map((x) => x.id));
  for (const ref of incoming) {
    if (!seen.has(ref.id)) {
      seen.add(ref.id);
      target.push(ref);
    }
  }
}

export function computeFocusStats(focus: FocusData, todayKey: string) {
  const byDate = new Map<string, DayFocusSummary>();
  for (const s of focus.sessions) {
    const prev = byDate.get(s.date) ?? {
      minutes: 0,
      count: 0,
      sessions: [],
      completedTasks: [],
      createdItems: [],
    };
    prev.minutes += s.minutes;
    prev.count += 1;
    prev.sessions.push(s);
    mergeRefs(prev.completedTasks, s.completedTasks);
    mergeRefs(prev.createdItems, s.createdItems);
    byDate.set(s.date, prev);
  }
  const todayMinutes = byDate.get(todayKey)?.minutes ?? 0;
  const yesterdayKey = shiftDateKey(todayKey, -1);
  const yesterdayMinutes = byDate.get(yesterdayKey)?.minutes ?? 0;
  const includeWeekends = focus.includeWeekends !== false;

  let streak = 0;
  let cursor =
    todayMinutes >= focus.dailyGoalMinutes ? todayKey : yesterdayKey;
  for (let steps = 0; steps < 3650; steps++) {
    const mins = byDate.get(cursor)?.minutes ?? 0;
    if (mins >= focus.dailyGoalMinutes) {
      streak += 1;
      cursor = shiftDateKey(cursor, -1);
    } else if (!includeWeekends && isWeekendKey(cursor)) {
      cursor = shiftDateKey(cursor, -1);
    } else {
      break;
    }
  }

  return {
    byDate,
    todayMinutes,
    yesterdayMinutes,
    streak,
    goalPct: Math.min(
      100,
      Math.round((todayMinutes / Math.max(1, focus.dailyGoalMinutes)) * 100),
    ),
  };
}

export function formatClock(totalSeconds: number) {
  const sec = Math.max(0, Math.ceil(totalSeconds));
  const h = Math.floor(sec / 3600);
  const m = Math.floor((sec % 3600) / 60);
  const s = sec % 60;
  const pad = (n: number) => String(n).padStart(2, "0");
  return h > 0 ? `${h}:${pad(m)}:${pad(s)}` : `${pad(m)}:${pad(s)}`;
}

export function formatDuration(minutes: number, ru: boolean) {
  const m = Math.max(0, Math.round(minutes));
  const h = Math.floor(m / 60);
  const rem = m % 60;
  if (h === 0) return t(ru, "focusShortMin", { m: rem });
  if (rem === 0) return t(ru, "focusShortHour", { h });
  return t(ru, "focusShortHourMin", { h, m: rem });
}

export function playFocusChime() {
  try {
    const Ctx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext })
        .webkitAudioContext;
    if (!Ctx) return;
    const ctx = new Ctx();
    const notes = [523.25, 659.25, 783.99];
    const now = ctx.currentTime;
    notes.forEach((freq, i) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = "sine";
      osc.frequency.value = freq;
      gain.gain.setValueAtTime(0.0001, now + i * 0.14);
      gain.gain.exponentialRampToValueAtTime(0.08, now + i * 0.14 + 0.03);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + i * 0.14 + 0.55);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now + i * 0.14);
      osc.stop(now + i * 0.14 + 0.58);
    });
    setTimeout(() => void ctx.close().catch(() => {}), 1500);
  } catch {}
}
