import React, { useState } from "react";
import { Check, ChevronDown, Plus, Search, type LucideIcon } from "lucide-react";
import {
  CHOICE_TRIGGER_CLS,
  PICKER_CHECK_CLS,
  PICKER_EMPTY_CLS,
  PICKER_ITEM_CLS,
  PICKER_LIST_CLS,
  PICKER_MENU_CLS,
  PICKER_SEARCH_CLS,
  PICKER_SWATCH_CLS,
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "./ui";
import { ListIconGlyph } from "./list-meta-picker";
import { msg } from "../locales";

export type FilterPickerOption = {
  value: string;
  label: string;
  swatch?: string;
  icon?: LucideIcon;
  iconName?: string;
  iconColor?: string;
};

export function FilterPicker({
  label,
  value,
  options,
  onChange,
  russian = false,
  searchable = true,
  allowCustom = false,
  customPlaceholder,
  formatCustom,
  align = "end",
  className = "",
}: {
  label: string;
  value: string;
  options: FilterPickerOption[];
  onChange: (value: string) => void;
  russian?: boolean;
  searchable?: boolean;
  allowCustom?: boolean;
  customPlaceholder?: string;
  formatCustom?: (raw: string) => { value: string; label: string } | null;
  align?: "start" | "center" | "end";
  className?: string;
}) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const current = options.find((o) => o.value === value) ?? options[0];
  const showSearch = allowCustom || (searchable && options.length > 4);
  const q = query.trim().toLowerCase();
  const filtered = q
    ? options.filter(
        (o) =>
          o.label.toLowerCase().includes(q) ||
          o.value.toLowerCase().includes(q),
      )
    : options;

  const customEntry =
    allowCustom && q
      ? formatCustom
        ? formatCustom(query)
        : { value: q, label: query.trim() }
      : null;
  const showCustomAdd =
    !!customEntry &&
    !options.some((o) => o.value.toLowerCase() === customEntry.value.toLowerCase());

  function pick(nextVal: string) {
    onChange(nextVal);
    setOpen(false);
    setQuery("");
  }

  function renderLead(opt?: FilterPickerOption) {
    if (!opt) return null;
    if (opt.swatch) {
      return (
        <span
          className={PICKER_SWATCH_CLS}
          style={{ backgroundColor: opt.swatch }}
          aria-hidden="true"
        />
      );
    }
    if (opt.icon) {
      return React.createElement(opt.icon, {
        className: "w-3.5 h-3.5 shrink-0",
        style: opt.iconColor ? { color: opt.iconColor } : undefined,
        "aria-hidden": true,
      });
    }
    if (opt.iconName) {
      return <ListIconGlyph icon={opt.iconName} color={opt.iconColor} />;
    }
    return null;
  }

  return (
    <Popover
      open={open}
      onOpenChange={(next) => {
        setOpen(next);
        if (!next) setQuery("");
      }}
    >
      <PopoverTrigger
        type="button"
        role="combobox"
        aria-expanded={open}
        aria-label={label}
        className={`${CHOICE_TRIGGER_CLS} ${className}`}
      >
        <span className="inline-flex items-center gap-1.5 min-w-0 flex-1 overflow-hidden">
          {renderLead(current)}
          <span className="truncate">{current?.label ?? ""}</span>
        </span>
        <ChevronDown className="w-3.5 h-3.5 shrink-0 opacity-70" aria-hidden="true" />
      </PopoverTrigger>
      <PopoverContent
        className={PICKER_MENU_CLS}
        align={align}
        sideOffset={5}
        collisionPadding={12}
      >
        {showSearch && (
          <div className={PICKER_SEARCH_CLS}>
            <Search aria-hidden="true" />
            <input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder={customPlaceholder ?? msg(russian).search + "…"}
              autoFocus
              onKeyDown={(e) => {
                if (e.key === "Enter") {
                  e.preventDefault();
                  if (showCustomAdd && customEntry) {
                    pick(customEntry.value);
                  } else if (filtered.length > 0) {
                    pick(filtered[0].value);
                  }
                }
              }}
            />
          </div>
        )}
        <div className={PICKER_LIST_CLS} role="listbox">
          {filtered.map((opt) => {
            const active = opt.value === value;
            return (
              <button
                key={opt.value || "__empty__"}
                type="button"
                role="option"
                aria-selected={active}
                className={PICKER_ITEM_CLS + (active ? " active" : "")}
                onClick={() => pick(opt.value)}
              >
                {renderLead(opt)}
                <span>{opt.label}</span>
                {active && <Check className={PICKER_CHECK_CLS} />}
              </button>
            );
          })}
          {showCustomAdd && customEntry && (
            <button
              type="button"
              role="option"
              aria-selected={false}
              className={PICKER_ITEM_CLS}
              onClick={() => pick(customEntry.value)}
            >
              <Plus aria-hidden="true" />
              <span>{customEntry.label}</span>
            </button>
          )}
          {!filtered.length && !showCustomAdd && (
            <small className={PICKER_EMPTY_CLS}>—</small>
          )}
        </div>
      </PopoverContent>
    </Popover>
  );
}
