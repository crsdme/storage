import { msg } from "../locales";
import { useState } from "react";
import { Popover, PopoverContent, PopoverTrigger, PROP_ROW_CLS } from "./ui";
import { DayPicker } from "react-day-picker";
import { enUS, ru } from "date-fns/locale";
import {
  Bell,
  CalendarDays,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Clock3,
  X,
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
    <Popover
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
      <PopoverTrigger
        className="dateTrigger min-w-0 max-w-[65%] min-h-[34px] py-1.5 px-[9px] border border-edge-strong bg-subtle text-fg gap-[7px] [&_svg]:w-[13px] [&_svg]:text-muted data-[value='']:text-muted"
        data-value={value}
        type="button"
        aria-label={label}
      >
        {value
          ? formatted(base) + (alarm ? " · " + value.slice(11, 16) : "")
          : msg(russian).chooseDate}
        <ChevronDown />
      </PopoverTrigger>
      <PopoverContent
          className={
            "dateMenu rounded-[11px] bg-popover text-fg text-[13px] font-sans shadow-[var(--ui-shadow)] border border-edge-strong z-[90] w-fit p-3 max-h-[calc(100vh-64px)] overflow-y-auto overflow-x-hidden outline-none [&_.presets]:mb-2.5 [&_.rdp-month_caption]:hidden [&_.rdp-root]:[--rdp-accent-color:var(--blue)] [&_.rdp-root]:[--rdp-day-width:38px] [&_.rdp-root]:[--rdp-day-height:34px] [&_.rdp-root]:[--rdp-day_button-width:34px] [&_.rdp-root]:[--rdp-day_button-height:32px] [&_.rdp-root]:[--rdp-day_button-border-radius:9px] [&_.rdp-root]:[--rdp-nav-height:38px] [&_.rdp-root]:mt-1.5 [&_.rdp-root]:mx-auto [&_.rdp-selected_button]:text-primary-fg [&_.rdp-selected_button]:bg-primary [&_.rdp-selected_button]:border-0 [&_.rdp-selected_button]:text-sm [&_.rdp-day_button]:p-0 [&_.rdp-day_button]:m-auto" +
            (alarm ? " w-fit min-w-0 flex items-stretch gap-3" : "")
          }
          align="start"
          sideOffset={6}
          collisionPadding={12}
          aria-label={label}
        >
          <div className="w-[266px] flex-none">
            <div className="presets flex items-center gap-[7px] [&>button:not(.datePresetClear)]:bg-hover [&>button:not(.datePresetClear)]:text-xs [&>button:not(.datePresetClear)]:py-1 [&>button:not(.datePresetClear)]:px-2 [&>button:not(.datePresetClear)]:whitespace-nowrap [&>button:not(.datePresetClear)]:flex-1 [&>button:not(.datePresetClear)]:justify-center [&>button:not(.datePresetClear):hover]:bg-active">
              {[0, 1, 7].map((n, i) => (
                <button type="button" key={n} onClick={() => chooseDate(day(n))}>
                  {[msg(russian).today, msg(russian).tomorrow, msg(russian).plus7Days][i]}
                </button>
              ))}
              <button
                type="button"
                className="datePresetClear flex-none w-7 h-7 min-w-7 min-h-7 p-0 justify-center rounded-[7px] text-muted hover:not-disabled:bg-hover hover:not-disabled:text-fg [&_svg]:w-[13px] [&_svg]:h-[13px]"
                disabled={!value}
                title={msg(russian).clear}
                aria-label={msg(russian).clear}
                onClick={() => {
                  change("");
                  setOpen(false);
                }}
              >
                <X />
              </button>
            </div>
            <div className="flex items-center justify-between gap-1 mb-2">
              <button
                type="button"
                className="w-7 h-7 p-0 justify-center flex-none text-fg-soft rounded-[7px] hover:bg-hover hover:text-fg"
                aria-label={msg(russian).previous}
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
                className="flex-1 min-h-7 justify-center text-[13.5px] font-semibold text-fg capitalize rounded-[7px] hover:bg-hover"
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
                className="w-7 h-7 p-0 justify-center flex-none text-fg-soft rounded-[7px] hover:bg-hover hover:text-fg"
                aria-label={msg(russian).next}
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
            <div className="h-[256px] flex flex-col justify-center">
              {pickMode === "years" ? (
                <div className="grid grid-cols-3 gap-2 py-1 px-0.5">
                  {Array.from({ length: 12 }, (_, i) => yearBase + i).map((y) => (
                    <button
                      key={y}
                      type="button"
                      className={
                        "h-11 justify-center rounded-lg text-[13px] capitalize " +
                        (y === month.getFullYear()
                          ? "bg-primary text-primary-fg font-semibold"
                          : "text-fg-soft hover:bg-hover hover:text-fg")
                      }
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
                <div className="grid grid-cols-3 gap-2 py-1 px-0.5">
                  {Array.from({ length: 12 }, (_, i) => i).map((m) => (
                    <button
                      key={m}
                      type="button"
                      className={
                        "h-11 justify-center rounded-lg text-[13px] capitalize " +
                        (m === month.getMonth()
                          ? "bg-primary text-primary-fg font-semibold"
                          : "text-fg-soft hover:bg-hover hover:text-fg")
                      }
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
            <div className="w-[118px] flex-none flex flex-col border-l border-edge pl-3">
              <div className="flex items-center gap-[5px] h-7 mb-1.5 text-xs font-semibold text-fg-soft [&_svg]:w-[13px] [&_svg]:h-[13px]">
                <Clock3 />
                <span>{msg(russian).time}</span>
              </div>
              <div className="grid grid-cols-2 gap-1 flex-1 min-h-0">
                <div
                  className="max-h-[276px] overflow-y-auto overflow-x-hidden flex flex-col gap-0.5 pr-0.5 [&::-webkit-scrollbar]:w-1 [&::-webkit-scrollbar-button]:hidden [&::-webkit-scrollbar-track]:bg-transparent [&::-webkit-scrollbar-thumb]:bg-[var(--scroll-thumb)] [&::-webkit-scrollbar-thumb]:rounded-full [&::-webkit-scrollbar-thumb]:border-0"
                  role="listbox"
                  aria-label={msg(russian).hours}
                >
                  {HOURS.map((h) => (
                    <button
                      key={h}
                      type="button"
                      role="option"
                      aria-selected={curHour === h}
                      className={
                        "min-h-[26px] h-[26px] px-1 justify-center rounded-md text-xs tabular-nums " +
                        (curHour === h ? "bg-primary text-primary-fg font-semibold" : "text-fg hover:bg-hover")
                      }
                      onClick={() => chooseTime(`${h}:${curMin}`)}
                    >
                      {h}
                    </button>
                  ))}
                </div>
                <div
                  className="max-h-[276px] overflow-y-auto overflow-x-hidden flex flex-col gap-0.5 pr-0.5 [&::-webkit-scrollbar]:w-1 [&::-webkit-scrollbar-button]:hidden [&::-webkit-scrollbar-track]:bg-transparent [&::-webkit-scrollbar-thumb]:bg-[var(--scroll-thumb)] [&::-webkit-scrollbar-thumb]:rounded-full [&::-webkit-scrollbar-thumb]:border-0"
                  role="listbox"
                  aria-label={msg(russian).minutes}
                >
                  {MINUTES.map((m) => (
                    <button
                      key={m}
                      type="button"
                      role="option"
                      aria-selected={curMin === m}
                      className={
                        "min-h-[26px] h-[26px] px-1 justify-center rounded-md text-xs tabular-nums " +
                        (curMin === m ? "bg-primary text-primary-fg font-semibold" : "text-fg hover:bg-hover")
                      }
                      onClick={() => chooseTime(`${curHour}:${m}`)}
                    >
                      {m}
                    </button>
                  ))}
                </div>
              </div>
            </div>
          )}
      </PopoverContent>
    </Popover>
  );

  if (bare) return popover;
  return (
    <div className={PROP_ROW_CLS}>
      <span>
        {alarm ? <Bell /> : <CalendarDays />}
        {label}
      </span>
      {popover}
    </div>
  );
}
