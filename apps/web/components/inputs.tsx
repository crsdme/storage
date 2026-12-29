import React, { useState } from "react";
import * as Select from "@radix-ui/react-select";
import * as Popover from "@radix-ui/react-popover";
import { DayPicker } from "react-day-picker";
import "react-day-picker/style.css";
import { ru, enUS } from "date-fns/locale";
import {
  Bell,
  CalendarDays,
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Clock3,
  Folder,
  Search,
} from "lucide-react";
import { day } from "../lib/data";
import { localTime } from "../features/calendar/calendar";

export function Choice({
  label,
  value,
  options,
  change,
  folder = false,
  align = "center",
}: {
  label: string;
  value: string;
  options: [string, string][];
  change: (s: string) => void;
  folder?: boolean;
  align?: "start" | "center" | "end";
}) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  if (folder) {
    const current = options.find(([k]) => k === value)?.[1] ?? "";
    const q = query.trim().toLowerCase();
    const filtered = q
      ? options.filter(([, text]) => text.toLowerCase().includes(q))
      : options;
    return (
      <Popover.Root
        open={open}
        onOpenChange={(next) => {
          setOpen(next);
          if (!next) setQuery("");
        }}
      >
        <Popover.Trigger
          type="button"
          role="combobox"
          aria-expanded={open}
          className="choice folder"
          aria-label={label}
        >
          <span className="folderPickerLabel">
            <Folder />
            {current}
          </span>
          <ChevronDown />
        </Popover.Trigger>
        <Popover.Portal>
          <Popover.Content
            className="folderPickerMenu"
            align={align}
            sideOffset={5}
            collisionPadding={12}
          >
            <div className="folderPickerSearch">
              <Search />
              <input
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search…"
                autoFocus
              />
            </div>
            <div className="folderPickerList" role="listbox">
              {filtered.map(([key, text]) => {
                const parts = text.split(" / ");
                const depth = parts.length - 1;
                const leaf = parts[parts.length - 1];
                return (
                  <button
                    key={key}
                    type="button"
                    role="option"
                    aria-selected={key === value}
                    aria-label={text}
                    className={
                      "folderPickerItem" + (key === value ? " active" : "")
                    }
                    style={{ paddingLeft: q ? 10 : 10 + depth * 14 }}
                    title={text}
                    onClick={() => {
                      change(key);
                      setOpen(false);
                      setQuery("");
                    }}
                  >
                    <Folder />
                    <span>{q ? text : leaf}</span>
                    {key === value && <Check className="folderPickerCheck" />}
                  </button>
                );
              })}
              {!filtered.length && (
                <small className="folderPickerEmpty">—</small>
              )}
            </div>
          </Popover.Content>
        </Popover.Portal>
      </Popover.Root>
    );
  }
  return (
    <Select.Root
      value={"v:" + value}
      onValueChange={(v) => change(v.slice(2))}
    >
      <Select.Trigger className="choice" aria-label={label}>
        <Select.Value />
        <ChevronDown />
      </Select.Trigger>
      <Select.Portal>
        <Select.Content
          className="choiceMenu"
          position="popper"
          align={align}
          sideOffset={5}
          collisionPadding={12}
        >
          <Select.Viewport>
            {options.map(([key, text]) => (
              <Select.Item
                key={key}
                value={"v:" + key}
                className="choiceItem"
              >
                <Select.ItemText>{text}</Select.ItemText>
                <Select.ItemIndicator>
                  <Check />
                </Select.ItemIndicator>
              </Select.Item>
            ))}
          </Select.Viewport>
        </Select.Content>
      </Select.Portal>
    </Select.Root>
  );
}

export function DateField({
  label,
  value,
  change,
  russian,
  alarm = false,
}: {
  label: string;
  value: string;
  change: (s: string) => void;
  russian: boolean;
  alarm?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const [date, setDate] = useState(day());
  const [time, setTime] = useState("09:00");
  const [month, setMonth] = useState(() => new Date());
  const [pickMode, setPickMode] = useState<"days" | "years" | "months">("days");
  const [yearBase, setYearBase] = useState(() => Math.floor(new Date().getFullYear() / 12) * 12);
  const base = value.slice(0, 10);
  const locale = russian ? "ru" : "en";
  const formatted = (d: string) =>
    new Date(d + "T12:00").toLocaleDateString(locale, {
      weekday: "short",
      day: "numeric",
      month: "short",
      year: "numeric",
    });
  const stamp = date + "T" + time;
  const valid =
    /^([01]\d|2[0-3]):[0-5]\d$/.test(time) && localTime(stamp) === stamp;
  function choose(d: string) {
    setDate(d);
    setMonth(new Date(d + "T12:00"));
    if (!alarm) {
      change(d);
      setOpen(false);
    }
  }
  const heading =
    pickMode === "years"
      ? `${yearBase} – ${yearBase + 11}`
      : pickMode === "months"
        ? String(month.getFullYear())
        : month.toLocaleDateString(locale, { month: "long", year: "numeric" });

  return (
    <div className="prop">
      <span>
        {alarm ? <Bell /> : <CalendarDays />}
        {label}
      </span>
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
            className="dateMenu"
            align="end"
            sideOffset={6}
            collisionPadding={12}
            aria-label={label}
          >
            <div className="presets">
              {[0, 1, 7].map((n, i) => (
                <button type="button" key={n} onClick={() => choose(day(n))}>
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
                    {new Date(2026, m, 1).toLocaleDateString(locale, { month: "short" })}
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
                onSelect={(d) => choose(localTime(d).slice(0, 10))}
              />
            )}
            </div>
            {alarm && (
              <>
                <label className="clockPick">
                  <Clock3 />
                  {russian ? "Время" : "Time"}
                  <input
                    aria-label={russian ? "Время" : "Time"}
                    placeholder="09:00"
                    maxLength={5}
                    value={time}
                    onChange={(e) => setTime(e.target.value)}
                    aria-invalid={!valid}
                    onKeyDown={(e) => {
                      if (e.key === "Enter") {
                        e.preventDefault();
                        if (valid) {
                          change(stamp);
                          setOpen(false);
                        }
                      }
                    }}
                  />
                </label>
                <div className="dateFoot">
                  <button
                    type="button"
                    onClick={() => {
                      change("");
                      setOpen(false);
                    }}
                  >
                    {russian ? "Очистить" : "Clear"}
                  </button>
                  <button
                    disabled={!valid}
                    className="primary"
                    type="button"
                    onClick={() => {
                      change(stamp);
                      setOpen(false);
                    }}
                  >
                    {russian ? "Применить" : "Apply"}
                  </button>
                </div>
              </>
            )}
          </Popover.Content>
        </Popover.Portal>
      </Popover.Root>
    </div>
  );
}
