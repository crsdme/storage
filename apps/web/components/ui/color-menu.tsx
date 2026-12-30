import { Check, ChevronDown } from "lucide-react";
import { useState } from "react";
import { cn } from "../../lib/cn";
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
            "ui-color-trigger",
            variant === "ghost" && "ui-color-trigger-ghost",
          )}
        >
          <span className="ui-color-trigger-val">
            <span
              className={cn("ui-color-swatch", !activeHex && "is-empty")}
              style={activeHex ? { backgroundColor: activeHex } : undefined}
              aria-hidden="true"
            />
            <span className={cn(!value && "ui-color-placeholder")}>
              {activeLabel}
            </span>
          </span>
          <ChevronDown className="ui-color-chevron" aria-hidden="true" />
        </button>
      </PopoverTrigger>
      <PopoverContent
        className="ui-color-menu"
        align={align}
        sideOffset={6}
        collisionPadding={12}
      >
        <div role="listbox" aria-label={ariaLabel} className="ui-color-list">
          <button
            type="button"
            role="option"
            aria-selected={!value}
            className={cn("ui-color-item", !value && "is-selected")}
            onClick={() => pick("")}
          >
            <span className="ui-color-swatch is-empty" aria-hidden="true" />
            <span className="ui-color-item-label">{clearLabel}</span>
            {!value && <Check className="ui-color-check" aria-hidden="true" />}
          </button>
          <div className="ui-color-sep" role="separator" />
          {options.map((opt) => {
            const selected = value === opt.value;
            return (
              <button
                key={opt.value}
                type="button"
                role="option"
                aria-selected={selected}
                className={cn("ui-color-item", selected && "is-selected")}
                onClick={() => pick(opt.value)}
              >
                <span
                  className="ui-color-swatch"
                  style={{ backgroundColor: opt.color }}
                  aria-hidden="true"
                />
                <span className="ui-color-item-label">{opt.label}</span>
                {selected && (
                  <Check className="ui-color-check" aria-hidden="true" />
                )}
              </button>
            );
          })}
        </div>
        {allowCustom && (
          <div className="ui-color-custom">
            <label className="ui-color-custom-swatch" title={customLabel}>
              <span
                className={cn("ui-color-swatch", !activeHex && "is-empty")}
                style={
                  activeHex ? { backgroundColor: activeHex } : undefined
                }
              />
              <input
                type="color"
                aria-label={customLabel}
                value={HEX_RE.test(activeHex) ? activeHex : "#60a5fa"}
                onChange={(e) => {
                  setHexDraft(e.target.value);
                  onChange(e.target.value);
                }}
              />
            </label>
            <input
              type="text"
              className="ui-color-hex-input"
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
