import type { Transaction } from "@electric-sql/pglite";
import { randomUUID } from "node:crypto";
import { z } from "zod";
import type {
  FocusCardRef,
  FocusData,
  FocusSession,
} from "../../packages/contracts";
import { all } from "./library-schema";

const DEFAULT_FOCUS: FocusData = {
  dailyGoalMinutes: 120,
  defaultMinutes: 30,
  skipBreaks: false,
  resetHour: 0,
  includeWeekends: true,
  sessions: [],
};

const MAX_SESSIONS = 1500;

const cardRefSchema = z.object({
  id: z.string().min(1).max(80),
  name: z.string().min(1).max(512),
});

const configSchema = z.object({
  dailyGoalMinutes: z.number().int().min(5).max(720).optional(),
  defaultMinutes: z.number().int().min(5).max(240).optional(),
  skipBreaks: z.boolean().optional(),
  resetHour: z.number().int().min(0).max(23).optional(),
  includeWeekends: z.boolean().optional(),
});

const sessionSchema = z.object({
  id: z.string().min(1).max(80).optional(),
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  startedAt: z.number().int().positive(),
  minutes: z.number().int().min(1).max(480),
  plannedMinutes: z.number().int().min(1).max(480),
  completed: z.boolean(),
  completedTasks: z.array(cardRefSchema).max(200).optional(),
  createdItems: z.array(cardRefSchema).max(200).optional(),
});

function cleanRefs(raw: unknown): FocusCardRef[] | undefined {
  if (!Array.isArray(raw) || !raw.length) return undefined;
  const out = raw.filter(
    (r): r is FocusCardRef =>
      !!r && typeof r.id === "string" && typeof r.name === "string",
  );
  return out.length ? out : undefined;
}

function normalizeFocus(raw: unknown): FocusData {
  if (!raw || typeof raw !== "object") return { ...DEFAULT_FOCUS, sessions: [] };
  const obj = raw as Partial<FocusData>;
  const dailyGoalMinutes =
    typeof obj.dailyGoalMinutes === "number" &&
    obj.dailyGoalMinutes >= 5 &&
    obj.dailyGoalMinutes <= 720
      ? Math.round(obj.dailyGoalMinutes)
      : DEFAULT_FOCUS.dailyGoalMinutes;
  const defaultMinutes =
    typeof obj.defaultMinutes === "number" &&
    obj.defaultMinutes >= 5 &&
    obj.defaultMinutes <= 240
      ? Math.round(obj.defaultMinutes)
      : DEFAULT_FOCUS.defaultMinutes;
  const skipBreaks = !!obj.skipBreaks;
  const resetHour =
    typeof obj.resetHour === "number" && obj.resetHour >= 0 && obj.resetHour <= 23
      ? Math.round(obj.resetHour)
      : 0;
  const includeWeekends = obj.includeWeekends !== false;
  const sessions: FocusSession[] = Array.isArray(obj.sessions)
    ? obj.sessions
        .filter(
          (s): s is FocusSession =>
            !!s &&
            typeof s.id === "string" &&
            typeof s.date === "string" &&
            typeof s.startedAt === "number" &&
            typeof s.minutes === "number" &&
            s.minutes > 0,
        )
        .map((s) => ({
          ...s,
          completedTasks: cleanRefs(s.completedTasks),
          createdItems: cleanRefs(s.createdItems),
        }))
    : [];
  return {
    dailyGoalMinutes,
    defaultMinutes,
    skipBreaks,
    resetHour,
    includeWeekends,
    sessions,
  };
}

export async function readFocus(tx: Transaction): Promise<FocusData> {
  const [row] = await all(tx, "select value from preferences where key='focus'");
  if (!row) return { ...DEFAULT_FOCUS, sessions: [] };
  try {
    return normalizeFocus(JSON.parse(row.value));
  } catch {
    return { ...DEFAULT_FOCUS, sessions: [] };
  }
}

async function writeFocus(tx: Transaction, next: FocusData) {
  await tx.query(
    "insert into preferences values ('focus',$1) on conflict(key) do update set value=excluded.value",
    [JSON.stringify(next)],
  );
  return { focus: next };
}

export async function setFocusConfig(tx: Transaction, arg: unknown) {
  const parsed = configSchema.safeParse(arg);
  if (!parsed.success) throw Error("Invalid focus settings");
  const cur = await readFocus(tx);
  const next: FocusData = {
    ...cur,
    ...(parsed.data.dailyGoalMinutes !== undefined && {
      dailyGoalMinutes: parsed.data.dailyGoalMinutes,
    }),
    ...(parsed.data.defaultMinutes !== undefined && {
      defaultMinutes: parsed.data.defaultMinutes,
    }),
    ...(parsed.data.skipBreaks !== undefined && {
      skipBreaks: parsed.data.skipBreaks,
    }),
    ...(parsed.data.resetHour !== undefined && {
      resetHour: parsed.data.resetHour,
    }),
    ...(parsed.data.includeWeekends !== undefined && {
      includeWeekends: parsed.data.includeWeekends,
    }),
  };
  return writeFocus(tx, next);
}

export async function logFocusSession(tx: Transaction, arg: unknown) {
  const parsed = sessionSchema.safeParse(arg);
  if (!parsed.success) throw Error("Invalid focus session");
  const cur = await readFocus(tx);
  const id = parsed.data.id || randomUUID();
  const entry: FocusSession = {
    id,
    date: parsed.data.date,
    startedAt: parsed.data.startedAt,
    minutes: parsed.data.minutes,
    plannedMinutes: parsed.data.plannedMinutes,
    completed: parsed.data.completed,
    ...(parsed.data.completedTasks?.length && {
      completedTasks: parsed.data.completedTasks,
    }),
    ...(parsed.data.createdItems?.length && {
      createdItems: parsed.data.createdItems,
    }),
  };
  const filtered = cur.sessions.filter((s) => s.id !== id);
  const sessions = [entry, ...filtered].slice(0, MAX_SESSIONS);
  return writeFocus(tx, { ...cur, sessions });
}
