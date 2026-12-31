import { Check, ChevronDown } from "lucide-react";
import { useState } from "react";
import { cn } from "../../lib/cn";
import { HexColorPicker } from "./hex-color-picker";
import { Popover, PopoverContent, PopoverTrigger } from "./popover";

export interface ColorMenuOption {
  value: string;
  label: string;
  color: string;
}

export interface ColorMenuProps {
  value: string;
  options: readonly ColorMenuOption[];
  clearLabel: string;
  ariaLabel: string;
  variant?: "default" | "ghost";
  allowCustom?: boolean;
  customLabel?: string;
  align?: "start" | "center" | "end";
  onChange: (value: string) => void;
}

export const COLOR_TRIGGER_CLS =
  "ui-color-trigger w-full min-w-0 h-[34px] min-h-[34px] px-2.5 inline-flex items-center justify-between gap-2 rounded-[var(--ui-radius)] border border-[var(--ui-border)] bg-surface-2 text-fg text-[13px] transition-[background,border-color] duration-120 hover:bg-[var(--ui-surface-hover)] hover:border-[var(--ui-border-strong)]";

export const COLOR_TRIGGER_GHOST_CLS =
  "h-7 min-h-7 px-1.5 border-transparent bg-transparent";

export const COLOR_TRIGGER_VAL_CLS =
  "inline-flex items-center gap-2 min-w-0 overflow-hidden [&>span:last-child]:truncate";

export const COLOR_CHEVRON_CLS = "ui-color-chevron w-[13px] h-[13px] text-muted flex-none";

export const COLOR_SWATCH_CLS =
  "w-3 h-3 rounded-full flex-none shadow-[inset_0_0_0_1px_rgba(255,255,255,0.18)]";

export const COLOR_SWATCH_EMPTY_CLS =
  "w-3 h-3 rounded-full flex-none bg-transparent border-[1.5px] border-dashed border-muted";

export const COLOR_HEX_INPUT_CLS =
  "flex-1 min-w-0 h-7 px-2 rounded-md border border-edge bg-bg text-fg text-xs font-mono focus:outline-none focus:border-accent";

const COLOR_ITEM_CLS =
  "w-full min-h-[30px] h-[30px] px-2 flex items-center gap-2 rounded-md text-[13px] text-fg hover:bg-hover";

const HEX_RE = /^#[0-9a-f]{6}$/i;

export function ColorMenu({
  value,
  options,
  clearLabel,
  ariaLabel,
  variant = "default",
  allowCustom = false,
  customLabel = "Custom",
  align = "start",
  onChange,
}: ColorMenuProps) {
  const [open, setOpen] = useState(false);
  const current = options.find((o) => o.value === value);
  const isCustom = Boolean(value) && !current;
  const activeHex = current?.color ?? (isCustom ? value : "");
  const activeLabel = current?.label ?? (isCustom ? value.toUpperCase() : clearLabel);
  const [hexDraft, setHexDraft] = useState(isCustom ? value : "");

  const pick = (next: string) => {
    onChange(next);
    setOpen(false);
  };

  return (
    <Popover
      open={open}
      onOpenChange={(nextOpen) => {
        setOpen(nextOpen);
        if (nextOpen) setHexDraft(isCustom ? value : "");
      }}
    >
      <PopoverTrigger asChild>
        <button
          type="button"
          role="combobox"
          aria-expanded={open}
          aria-label={ariaLabel}
          className={cn(
            COLOR_TRIGGER_CLS,
            variant === "ghost" && COLOR_TRIGGER_GHOST_CLS,
          )}
        >
          <span className={COLOR_TRIGGER_VAL_CLS}>
            <span
              className={activeHex ? COLOR_SWATCH_CLS : COLOR_SWATCH_EMPTY_CLS}
              style={activeHex ? { backgroundColor: activeHex } : undefined}
              aria-hidden="true"
            />
            <span className={cn(!value && "text-muted")}>
              {activeLabel}
            </span>
          </span>
          <ChevronDown className={COLOR_CHEVRON_CLS} aria-hidden="true" />
        </button>
      </PopoverTrigger>
      <PopoverContent
        className="w-[max(var(--radix-popover-trigger-width),200px)] max-w-[min(360px,calc(100vw-24px))] p-1"
        align={align}
        sideOffset={6}
        collisionPadding={12}
      >
        <div role="listbox" aria-label={ariaLabel} className="flex flex-col gap-px max-h-[260px] overflow-y-auto">
          <button
            type="button"
            role="option"
            aria-selected={!value}
            className={cn(COLOR_ITEM_CLS, !value && "bg-active")}
            onClick={() => pick("")}
          >
            <span className={COLOR_SWATCH_EMPTY_CLS} aria-hidden="true" />
            <span className="flex-1 min-w-0 truncate">{clearLabel}</span>
            {!value && <Check className="w-3.5 h-3.5 text-fg flex-none" aria-hidden="true" />}
          </button>
          <div className="h-px my-1 mx-0.5 bg-edge" role="separator" />
          {options.map((opt) => {
            const selected = value === opt.value;
            return (
              <button
                key={opt.value}
                type="button"
                role="option"
                aria-selected={selected}
                className={cn(COLOR_ITEM_CLS, selected && "bg-active")}
                onClick={() => pick(opt.value)}
              >
                <span
                  className={COLOR_SWATCH_CLS}
                  style={{ backgroundColor: opt.color }}
                  aria-hidden="true"
                />
                <span className="flex-1 min-w-0 truncate">{opt.label}</span>
                {selected && (
                  <Check className="w-3.5 h-3.5 text-fg flex-none" aria-hidden="true" />
                )}
              </button>
            );
          })}
        </div>
        {allowCustom && (
          <div className="flex items-center gap-1.5 mt-1 pt-1.5 border-t border-edge">
            <HexColorPicker
              ariaLabel={customLabel}
              value={HEX_RE.test(activeHex) ? activeHex : ""}
              onChange={(hex) => {
                setHexDraft(hex);
                onChange(hex);
              }}
            />
            <input
              type="text"
              className={COLOR_HEX_INPUT_CLS}
              placeholder="#60a5fa"
              maxLength={7}
              value={hexDraft}
              onChange={(e) => {
                const raw = e.target.value.trim();
                setHexDraft(raw);
                if (HEX_RE.test(raw)) onChange(raw.toLowerCase());
              }}
              onKeyDown={(e) => {
                if (e.key === "Enter" && HEX_RE.test(hexDraft.trim())) {
                  e.preventDefault();
                  pick(hexDraft.trim().toLowerCase());
                }
              }}
            />
          </div>
        )}
      </PopoverContent>
    </Popover>
  );
}
