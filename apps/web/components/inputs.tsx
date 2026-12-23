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
  Clock3,
  Folder,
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
  change: (key: string) => void;
  folder?: boolean;
  align?: "start" | "center" | "end";
}) {
  return (
    <Select.Root
      value={"v:" + value}
      onValueChange={(key) => change(key.slice(2))}
    >
      <Select.Trigger type="button" aria-label={label} className="choice">
        {folder && <Folder />}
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
  const base = value.slice(0, 10);
  const formatted = (d: string) =>
    new Date(d + "T12:00").toLocaleDateString(russian ? "ru" : "en", {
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
            setDate(d);
            setMonth(new Date(d + "T12:00"));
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
            <DayPicker
              locale={russian ? ru : enUS}
              weekStartsOn={1}
              mode="single"
              required
              showOutsideDays
              month={month}
              onMonthChange={setMonth}
              selected={new Date(date + "T12:00")}
              onSelect={(d) => choose(localTime(d).slice(0, 10))}
            />
            {alarm && (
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
            )}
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
              {alarm && (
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
              )}
            </div>
          </Popover.Content>
        </Popover.Portal>
      </Popover.Root>
    </div>
  );
}
