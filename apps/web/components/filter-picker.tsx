import React, { useState } from "react";
import { Check, ChevronDown, Search, type LucideIcon } from "lucide-react";
import { Popover, PopoverContent, PopoverTrigger } from "./ui";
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
  align = "end",
  className = "",
}: {
  label: string;
  value: string;
  options: FilterPickerOption[];
  onChange: (value: string) => void;
  russian?: boolean;
  searchable?: boolean;
  align?: "start" | "center" | "end";
  className?: string;
}) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const current = options.find((o) => o.value === value) ?? options[0];
  const showSearch = searchable && options.length > 4;
  const q = query.trim().toLowerCase();
  const filtered = q
    ? options.filter((o) => o.label.toLowerCase().includes(q))
    : options;

  function renderLead(opt?: FilterPickerOption) {
    if (!opt) return null;
    if (opt.swatch) {
      return (
        <span
          className="inline-block w-2.5 h-2.5 rounded-full shrink-0"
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
        className={"choice " + className}
      >
        <span className="inline-flex items-center gap-1.5 min-w-0 flex-1 overflow-hidden">
          {renderLead(current)}
          <span className="truncate">{current?.label ?? ""}</span>
        </span>
        <ChevronDown className="w-3.5 h-3.5 shrink-0 opacity-70" aria-hidden="true" />
      </PopoverTrigger>
      <PopoverContent
        className="folderPickerMenu p-0"
        align={align}
        sideOffset={5}
        collisionPadding={12}
      >
        {showSearch && (
          <div className="folderPickerSearch">
            <Search aria-hidden="true" />
            <input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder={msg(russian).search + "…"}
              autoFocus
            />
          </div>
        )}
        <div className="folderPickerList" role="listbox">
          {filtered.map((opt) => {
            const active = opt.value === value;
            return (
              <button
                key={opt.value || "__empty__"}
                type="button"
                role="option"
                aria-selected={active}
                className={"folderPickerItem" + (active ? " active" : "")}
                onClick={() => {
                  onChange(opt.value);
                  setOpen(false);
                  setQuery("");
                }}
              >
                {renderLead(opt)}
                <span>{opt.label}</span>
                {active && <Check className="folderPickerCheck" />}
              </button>
            );
          })}
          {!filtered.length && <small className="folderPickerEmpty">—</small>}
        </div>
      </PopoverContent>
    </Popover>
  );
}
