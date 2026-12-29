import { useState } from "react";
import * as Popover from "@radix-ui/react-popover";
import { DayPicker } from "react-day-picker";
import "react-day-picker/style.css";
import { enUS, ru } from "date-fns/locale";
import {
  Bell,
  CalendarDays,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Clock3,
} from "lucide-react";
import { day } from "../lib/data";
import { localTime } from "../features/calendar/calendar";

const HOURS = Array.from({ length: 24 }, (_, i) => String(i).padStart(2, "0"));
const MINUTES = Array.from({ length: 60 }, (_, i) => String(i).padStart(2, "0"));

export function DateField({
  label,
  value,
  change,
  russian,
  alarm = false,
  bare = false,
}: {
  label: string;
  value: string;
  change: (s: string) => void;
  russian: boolean;
  alarm?: boolean;
  bare?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const [date, setDate] = useState(day());
  const [time, setTime] = useState("09:00");
  const [month, setMonth] = useState(() => new Date());
  const [pickMode, setPickMode] = useState<"days" | "years" | "months">("days");
  const [yearBase, setYearBase] = useState(
    () => Math.floor(new Date().getFullYear() / 12) * 12,
  );
  const base = value.slice(0, 10);
  const locale = russian ? "ru" : "en";
  const formatted = (d: string) =>
    new Date(d + "T12:00").toLocaleDateString(locale, {
      day: "numeric",
      month: "short",
      year: "numeric",
    });

  function chooseDate(d: string) {
    setDate(d);
    setMonth(new Date(d + "T12:00"));
    if (alarm) {
      change(`${d}T${time}`);
    } else {
      change(d);
      setOpen(false);
    }
  }

  function chooseTime(t: string) {
    setTime(t);
    change(`${date}T${t}`);
  }

  const [curHour = "09", curMin = "00"] = time.split(":");

  const heading =
    pickMode === "years"
      ? `${yearBase} – ${yearBase + 11}`
      : pickMode === "months"
        ? String(month.getFullYear())
        : month.toLocaleDateString(locale, { month: "long", year: "numeric" });

  const popover = (
    <Popover.Root
      open={open}
      onOpenChange={(next) => {
        if (next) {
          const d = base || day();
          const parsed = new Date(d + "T12:00");
          setDate(d);
          setMonth(parsed);
          setYearBase(Math.floor(parsed.getFullYear() / 12) * 12);
          setPickMode("days");
          setTime(value.slice(11, 16) || "09:00");
        }
        setOpen(next);
      }}
    >
      <Popover.Trigger
        className="dateTrigger"
        data-value={value}
        type="button"
        aria-label={label}
      >
        {value
          ? formatted(base) + (alarm ? " · " + value.slice(11, 16) : "")
          : russian
            ? "Выбрать дату"
            : "Choose date"}
        <ChevronDown />
      </Popover.Trigger>
      <Popover.Portal>
        <Popover.Content
          className={"dateMenu" + (alarm ? " withTime" : "")}
          align="end"
          sideOffset={6}
          collisionPadding={12}
          aria-label={label}
        >
          <div className="dateCalendarPane">
            <div className="presets">
              {[0, 1, 7].map((n, i) => (
                <button type="button" key={n} onClick={() => chooseDate(day(n))}>
                  {
                    (russian
                      ? ["Сегодня", "Завтра", "+7 дней"]
                      : ["Today", "Tomorrow", "+7 days"])[i]
                  }
                </button>
              ))}
            </div>
            <div className="dateNav">
              <button
                type="button"
                aria-label={russian ? "Назад" : "Previous"}
                onClick={() => {
                  if (pickMode === "years") setYearBase((y) => y - 12);
                  else if (pickMode === "months")
                    setMonth(new Date(month.getFullYear() - 1, month.getMonth(), 1));
                  else
                    setMonth(new Date(month.getFullYear(), month.getMonth() - 1, 1));
                }}
              >
                <ChevronLeft />
              </button>
              <button
                type="button"
                className="dateTitleBtn"
                onClick={() => {
                  if (pickMode === "days") {
                    setYearBase(Math.floor(month.getFullYear() / 12) * 12);
                    setPickMode("years");
                  } else {
                    setPickMode("days");
                  }
                }}
              >
                {heading}
              </button>
              <button
                type="button"
                aria-label={russian ? "Вперёд" : "Next"}
                onClick={() => {
                  if (pickMode === "years") setYearBase((y) => y + 12);
                  else if (pickMode === "months")
                    setMonth(new Date(month.getFullYear() + 1, month.getMonth(), 1));
                  else
                    setMonth(new Date(month.getFullYear(), month.getMonth() + 1, 1));
                }}
              >
                <ChevronRight />
              </button>
            </div>
            <div className="dateBody">
              {pickMode === "years" ? (
                <div className="dateGridPick">
                  {Array.from({ length: 12 }, (_, i) => yearBase + i).map((y) => (
                    <button
                      key={y}
                      type="button"
                      className={y === month.getFullYear() ? "active" : ""}
                      onClick={() => {
                        setMonth(new Date(y, month.getMonth(), 1));
                        setPickMode("months");
                      }}
                    >
                      {y}
                    </button>
                  ))}
                </div>
              ) : pickMode === "months" ? (
                <div className="dateGridPick">
                  {Array.from({ length: 12 }, (_, i) => i).map((m) => (
                    <button
                      key={m}
                      type="button"
                      className={m === month.getMonth() ? "active" : ""}
                      onClick={() => {
                        setMonth(new Date(month.getFullYear(), m, 1));
                        setPickMode("days");
                      }}
                    >
                      {new Date(2026, m, 1).toLocaleDateString(locale, {
                        month: "short",
                      })}
                    </button>
                  ))}
                </div>
              ) : (
                <DayPicker
                  locale={russian ? ru : enUS}
                  weekStartsOn={1}
                  mode="single"
                  required
                  showOutsideDays
                  fixedWeeks
                  hideNavigation
                  month={month}
                  onMonthChange={setMonth}
                  selected={new Date(date + "T12:00")}
                  onSelect={(d) => chooseDate(localTime(d).slice(0, 10))}
                />
              )}
            </div>
          </div>

          {alarm && (
            <div className="timeRail">
              <div className="timeRailHead">
                <Clock3 />
                <span>{russian ? "Время" : "Time"}</span>
              </div>
              <div className="timeCols">
                <div className="timeRailList" role="listbox" aria-label={russian ? "Часы" : "Hours"}>
                  {HOURS.map((h) => (
                    <button
                      key={h}
                      type="button"
                      role="option"
                      aria-selected={curHour === h}
                      className={curHour === h ? "active" : ""}
                      onClick={() => chooseTime(`${h}:${curMin}`)}
                    >
                      {h}
                    </button>
                  ))}
                </div>
                <div className="timeRailList" role="listbox" aria-label={russian ? "Минуты" : "Minutes"}>
                  {MINUTES.map((m) => (
                    <button
                      key={m}
                      type="button"
                      role="option"
                      aria-selected={curMin === m}
                      className={curMin === m ? "active" : ""}
                      onClick={() => chooseTime(`${curHour}:${m}`)}
                    >
                      {m}
                    </button>
                  ))}
                </div>
              </div>
              {value && (
                <button
                  type="button"
                  className="timeRailClear"
                  onClick={() => {
                    change("");
                    setOpen(false);
                  }}
                >
                  {russian ? "Очистить" : "Clear"}
                </button>
              )}
            </div>
          )}
        </Popover.Content>
      </Popover.Portal>
    </Popover.Root>
  );

  if (bare) return popover;
  return (
    <div className="prop">
      <span>
        {alarm ? <Bell /> : <CalendarDays />}
        {label}
      </span>
      {popover}
    </div>
  );
}
