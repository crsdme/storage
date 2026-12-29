import { useState } from "react";
import { Check, ChevronDown, Search } from "lucide-react";
import { cn } from "../../lib/cn";
import { Popover, PopoverContent, PopoverTrigger } from "./popover";

export type ComboboxOption = {
  value: string;
  label: string;
  depth?: number;
};

export function Combobox({
  value,
  options,
  onChange,
  ariaLabel,
  placeholder = "Select…",
  searchPlaceholder = "Search…",
  emptyLabel = "—",
  icon,
  align = "start",
  className,
  disabled,
}: {
  value: string;
  options: ComboboxOption[];
  onChange: (value: string) => void;
  ariaLabel?: string;
  placeholder?: string;
  searchPlaceholder?: string;
  emptyLabel?: string;
  icon?: React.ReactNode;
  align?: "start" | "center" | "end";
  className?: string;
  disabled?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const current = options.find((o) => o.value === value)?.label ?? placeholder;
  const q = query.trim().toLowerCase();
  const filtered = q
    ? options.filter((o) => o.label.toLowerCase().includes(q))
    : options;

  return (
    <Popover
      open={open}
      onOpenChange={(next) => {
        setOpen(next);
        if (!next) setQuery("");
      }}
    >
      <PopoverTrigger asChild>
        <button
          type="button"
          role="combobox"
          disabled={disabled}
          aria-expanded={open}
          aria-label={ariaLabel}
          className={cn("ui-select-trigger", className)}
        >
          <span className="flex items-center gap-2 min-w-0 truncate">
            {icon}
            <span className="truncate">{current}</span>
          </span>
          <ChevronDown className="w-3.5 h-3.5 opacity-70 shrink-0" />
        </button>
      </PopoverTrigger>
      <PopoverContent align={align} className="p-1.5 w-[var(--radix-popover-trigger-width)] min-w-[220px]">
        <div className="flex items-center gap-1.5 px-2 pb-1.5 mb-1 border-b border-[var(--ui-border)]">
          <Search className="w-3.5 h-3.5 opacity-60 shrink-0" />
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={searchPlaceholder}
            autoFocus
            className="w-full bg-transparent border-0 outline-none text-[13px] text-[var(--ui-fg)]"
          />
        </div>
        <div className="max-h-[240px] overflow-y-auto flex flex-col gap-0.5" role="listbox">
          {filtered.map((opt) => (
            <button
              key={opt.value}
              type="button"
              role="option"
              aria-selected={opt.value === value}
              className="ui-menu-item justify-between"
              style={opt.depth ? { paddingLeft: 8 + opt.depth * 14 } : undefined}
              onClick={() => {
                onChange(opt.value);
                setOpen(false);
                setQuery("");
              }}
            >
              <span className="truncate">{opt.label}</span>
              {opt.value === value && <Check className="w-3.5 h-3.5 text-[var(--ui-accent)]" />}
            </button>
          ))}
          {filtered.length === 0 && (
            <span className="px-2 py-2 text-xs text-[var(--ui-muted)] text-center">
              {emptyLabel}
            </span>
          )}
        </div>
      </PopoverContent>
    </Popover>
  );
}
