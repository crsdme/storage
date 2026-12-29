import { useCallback, useEffect, useRef, useState } from "react";
import type {
  Card,
  FocusCardRef,
  FocusData,
  FocusSession,
  Snapshot,
} from "../../../packages/contracts";
import { api, live } from "../lib/api";
import type { RemoteSnapshot } from "./use-library-sync";
import {
  DEFAULT_FOCUS_DATA,
  dateKeyFromDate,
  formatClock,
  planSegments,
  playFocusChime,
  type FocusSegment,
} from "../lib/focus";

export type FocusTimerState = {
  status: "idle" | "running" | "paused";
  segments: FocusSegment[];
  segmentIndex: number;
  remainingSec: number;
  segmentTotalSec: number;
  plannedMinutes: number;
  startedAt: number;
  accumulatedFocusSec: number;
  completedTasks: FocusCardRef[];
  createdItems: FocusCardRef[];
};

const IDLE_STATE: FocusTimerState = {
  status: "idle",
  segments: [],
  segmentIndex: 0,
  remainingSec: 0,
  segmentTotalSec: 0,
  plannedMinutes: 30,
  startedAt: 0,
  accumulatedFocusSec: 0,
  completedTasks: [],
  createdItems: [],
};

export function useFocusTimer({
  db,
  ru,
  notificationsEnabled,
  applyRemote,
  save,
  onToast,
}: {
  db: Snapshot;
  ru: boolean;
  notificationsEnabled: boolean;
  applyRemote: (next: RemoteSnapshot) => void;
  save: (next: Snapshot) => Promise<boolean>;
  onToast?: (title: string, body?: string) => void;
}) {
  const data = db.focus ?? DEFAULT_FOCUS_DATA;
  const [timer, setTimer] = useState<FocusTimerState>(IDLE_STATE);
  const endAtRef = useRef<number>(0);
  const dbRef = useRef(db);
  useEffect(() => {
    dbRef.current = db;
  }, [db]);

  const onToastRef = useRef(onToast);
  useEffect(() => {
    onToastRef.current = onToast;
  }, [onToast]);

  const onSaveConfig = useCallback(
    async (
      patch: Partial<
        Pick<
          FocusData,
          | "dailyGoalMinutes"
          | "defaultMinutes"
          | "skipBreaks"
          | "resetHour"
          | "includeWeekends"
        >
      >,
    ) => {
      if (live) {
        const res = await api("focusConfig", patch);
        applyRemote({ ...dbRef.current, focus: res.focus });
      } else {
        const cur = dbRef.current;
        await save({
          ...cur,
          focus: { ...(cur.focus ?? DEFAULT_FOCUS_DATA), ...patch },
        });
      }
    },
    [applyRemote, save],
  );

  const onLogSession = useCallback(
    async (entry: Omit<FocusSession, "id"> & { id?: string }) => {
      if (live) {
        const res = await api("focusSession", entry);
        applyRemote({ ...dbRef.current, focus: res.focus });
      } else {
        const cur = dbRef.current;
        const f = cur.focus ?? DEFAULT_FOCUS_DATA;
        const item = { ...entry, id: entry.id || String(Date.now()) };
        await save({ ...cur, focus: { ...f, sessions: [item, ...f.sessions] } });
      }
    },
    [applyRemote, save],
  );

  const onLogRef = useRef(onLogSession);
  useEffect(() => {
    onLogRef.current = onLogSession;
  }, [onLogSession]);

  const notify = useCallback(
    (title: string, body: string) => {
      playFocusChime();
      onToastRef.current?.(title, body);
      if (!notificationsEnabled) return;
      if (window.storageDesktop?.notify) {
        window.storageDesktop.notify(title, body);
        return;
      }
      if (typeof Notification !== "undefined" && Notification.permission === "granted") {
        try {
          new Notification(title, { body });
        } catch {}
      }
    },
    [notificationsEnabled],
  );

  const commitMinutes = useCallback(
    (
      seconds: number,
      plannedMinutes: number,
      startedAt: number,
      completed: boolean,
      completedTasks: FocusCardRef[],
      createdItems: FocusCardRef[],
    ) => {
      const minutes = Math.round(seconds / 60);
      if (minutes < 1) return;
      const resetHour = dbRef.current.focus?.resetHour ?? 0;
      void onLogRef.current({
        date: dateKeyFromDate(new Date(), resetHour),
        startedAt: startedAt || Date.now(),
        minutes,
        plannedMinutes,
        completed,
        completedTasks: completedTasks.length ? completedTasks : undefined,
        createdItems: createdItems.length ? createdItems : undefined,
      });
    },
    [],
  );

  useEffect(() => {
    if (timer.status !== "running") return;
    const id = window.setInterval(() => {
      const left = Math.max(0, Math.ceil((endAtRef.current - Date.now()) / 1000));
      setTimer((cur) => {
        if (cur.status !== "running") return cur;
        if (left > 0) {
          return left === cur.remainingSec ? cur : { ...cur, remainingSec: left };
        }
        const seg = cur.segments[cur.segmentIndex];
        const nextAccum =
          cur.accumulatedFocusSec + (seg?.kind === "focus" ? cur.segmentTotalSec : 0);
        const nextIndex = cur.segmentIndex + 1;
        if (nextIndex < cur.segments.length) {
          const nextSeg = cur.segments[nextIndex];
          const nextSec = nextSeg.minutes * 60;
          endAtRef.current = Date.now() + nextSec * 1000;
          if (nextSeg.kind === "break") {
            notify(
              ru ? "Время перерыва" : "Break time",
              ru ? `Отдохните ${nextSeg.minutes} мин` : `Take a ${nextSeg.minutes} min break`,
            );
          } else {
            notify(
              ru ? "Возвращаемся к фокусу" : "Back to focus",
              ru ? `Следующий блок: ${nextSeg.minutes} мин` : `Next block: ${nextSeg.minutes} min`,
            );
          }
          return {
            ...cur,
            segmentIndex: nextIndex,
            remainingSec: nextSec,
            segmentTotalSec: nextSec,
            accumulatedFocusSec: nextAccum,
          };
        }
        const loggedMin = Math.round(nextAccum / 60);
        commitMinutes(
          nextAccum,
          cur.plannedMinutes,
          cur.startedAt,
          true,
          cur.completedTasks,
          cur.createdItems,
        );
        notify(
          ru ? "Фокус-сессия завершена" : "Focus session complete",
          ru ? `Засчитано ${loggedMin} мин` : `Logged ${loggedMin} min`,
        );
        return IDLE_STATE;
      });
    }, 250);
    return () => window.clearInterval(id);
  }, [timer.status, commitMinutes, notify, ru]);

  const recordCardChange = useCallback((prev: Card | undefined, next: Card) => {
    setTimer((cur) => {
      if (cur.status === "idle") return cur;
      const ref: FocusCardRef = { id: String(next.id), name: next.name };
      let completedTasks = cur.completedTasks;
      let createdItems = cur.createdItems;
      if (!prev) {
        if (!createdItems.some((x) => x.id === ref.id)) {
          createdItems = [...createdItems, ref];
        }
      } else if (!prev.done && next.done) {
        if (!completedTasks.some((x) => x.id === ref.id)) {
          completedTasks = [...completedTasks, ref];
        }
      } else if (prev.done && !next.done) {
        completedTasks = completedTasks.filter((x) => x.id !== ref.id);
      } else {
        return cur;
      }
      return { ...cur, completedTasks, createdItems };
    });
  }, []);

  const start = useCallback(
    (minutes: number, skipBreaks: boolean) => {
      const segments = planSegments(minutes, skipBreaks);
      const firstSec = segments[0].minutes * 60;
      endAtRef.current = Date.now() + firstSec * 1000;
      setTimer({
        status: "running",
        segments,
        segmentIndex: 0,
        remainingSec: firstSec,
        segmentTotalSec: firstSec,
        plannedMinutes: minutes,
        startedAt: Date.now(),
        accumulatedFocusSec: 0,
        completedTasks: [],
        createdItems: [],
      });
      if (minutes !== data.defaultMinutes || skipBreaks !== data.skipBreaks) {
        void onSaveConfig({ defaultMinutes: minutes, skipBreaks });
      }
    },
    [data.defaultMinutes, data.skipBreaks, onSaveConfig],
  );

  const pause = useCallback(() => {
    setTimer((cur) => {
      if (cur.status !== "running") return cur;
      const left = Math.max(1, Math.ceil((endAtRef.current - Date.now()) / 1000));
      return { ...cur, status: "paused", remainingSec: left };
    });
  }, []);

  const resume = useCallback(() => {
    setTimer((cur) => {
      if (cur.status !== "paused") return cur;
      endAtRef.current = Date.now() + cur.remainingSec * 1000;
      return { ...cur, status: "running" };
    });
  }, []);

  const skipBreak = useCallback(() => {
    setTimer((cur) => {
      const seg = cur.segments[cur.segmentIndex];
      if (!seg || seg.kind !== "break") return cur;
      const nextSeg = cur.segments[cur.segmentIndex + 1];
      if (!nextSeg) return IDLE_STATE;
      const nextSec = nextSeg.minutes * 60;
      endAtRef.current = Date.now() + nextSec * 1000;
      return {
        ...cur,
        status: "running",
        segmentIndex: cur.segmentIndex + 1,
        remainingSec: nextSec,
        segmentTotalSec: nextSec,
      };
    });
  }, []);

  const finishEarly = useCallback(() => {
    setTimer((cur) => {
      if (cur.status === "idle") return cur;
      const seg = cur.segments[cur.segmentIndex];
      const elapsedInCurrent =
        seg?.kind === "focus" ? Math.max(0, cur.segmentTotalSec - cur.remainingSec) : 0;
      const totalSec = cur.accumulatedFocusSec + elapsedInCurrent;
      commitMinutes(
        totalSec,
        cur.plannedMinutes,
        cur.startedAt,
        false,
        cur.completedTasks,
        cur.createdItems,
      );
      return IDLE_STATE;
    });
  }, [commitMinutes]);

  const reset = useCallback(() => {
    setTimer(IDLE_STATE);
  }, []);

  const currentSegment = timer.segments[timer.segmentIndex];
  const badgeText =
    timer.status === "idle" ? null : formatClock(timer.remainingSec);

  return {
    data,
    timer,
    currentSegment,
    badgeText,
    recordCardChange,
    start,
    pause,
    resume,
    skipBreak,
    finishEarly,
    reset,
    saveConfig: onSaveConfig,
  };
}
