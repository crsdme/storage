import { msg, type MessageKey } from "../locales";
import React, { useState } from "react";
import { ChevronDown, type LucideIcon } from "lucide-react";
import {
  extractEmoji,
  LIST_COLORS,
  LIST_EMOJIS,
  LIST_ICONS,
  resolveListIcon,
} from "../lib/list-appearance";
import { ColorMenu, Popover, PopoverContent, PopoverTrigger } from "./ui";
import { COLOR_CHEVRON_CLS, COLOR_TRIGGER_CLS, COLOR_TRIGGER_VAL_CLS } from "./ui/color-menu";

const LIST_COLOR_NAMES: Record<string, MessageKey> = {
  "#60a5fa": "colorBlue",
  "#34d399": "colorGreen",
  "#fbbf24": "colorYellow",
  "#f87171": "colorRed",
  "#a78bfa": "colorPurple",
  "#f472b6": "colorPink",
  "#38bdf8": "colorSky",
  "#fb923c": "colorOrange",
  "#a3e635": "colorLime",
};

export function ListIconGlyph({
  icon,
  color,
  fallback,
  className,
}: {
  icon?: string;
  color?: string;
  fallback?: LucideIcon;
  className?: string;
}) {
  const emoji = extractEmoji(icon);
  if (emoji) {
    return (
      <span
        className={"inline-flex items-center justify-center w-[15px] h-[15px] text-[13px] leading-none shrink-0" + (className ? ` ${className}` : "")}
        aria-hidden="true"
      >
        {emoji}
      </span>
    );
  }
  const Icon = icon ? resolveListIcon(icon) : (fallback ?? resolveListIcon());
  return React.createElement(Icon, {
    className,
    style: color ? { color } : undefined,
  });
}

export function ListMetaPicker({
  ru,
  icon,
  color,
  onIcon,
  onColor,
}: {
  ru: boolean;
  icon: string;
  color: string;
  onIcon: (next: string) => void;
  onColor: (next: string) => void;
}) {
  const m = msg(ru);
  const currentEmoji = extractEmoji(icon);
  const [iconOpen, setIconOpen] = useState(false);
  const [tab, setTab] = useState<"icons" | "emoji">(
    currentEmoji ? "emoji" : "icons",
  );
  const currentIconMeta = LIST_ICONS.find((item) => item.id === icon);
  const iconLabel = currentEmoji ?? currentIconMeta?.label ?? m.sidebarIcon;
  const colorOptions = LIST_COLORS.filter(Boolean).map((hex) => ({
    value: hex,
    label: LIST_COLOR_NAMES[hex] ? m[LIST_COLOR_NAMES[hex]] : hex.toUpperCase(),
    color: hex,
  }));

  return (
    <div className="grid grid-cols-2 gap-2 w-full">
      <Popover open={iconOpen} onOpenChange={setIconOpen}>
        <PopoverTrigger asChild>
          <button
            type="button"
            className={COLOR_TRIGGER_CLS}
            aria-label={m.sidebarIcon}
            aria-expanded={iconOpen}
          >
            <span className={COLOR_TRIGGER_VAL_CLS}>
              <ListIconGlyph icon={icon} color={color || undefined} />
              <span>{iconLabel}</span>
            </span>
            <ChevronDown className={COLOR_CHEVRON_CLS} aria-hidden="true" />
          </button>
        </PopoverTrigger>
        <PopoverContent
          className="w-[236px] p-2 flex flex-col gap-2"
          align="start"
          sideOffset={6}
          collisionPadding={12}
        >
          <div className="inline-flex self-start gap-0.5 p-[3px] rounded-lg bg-subtle border border-edge" role="tablist">
            <button
              type="button"
              role="tab"
              aria-selected={tab === "icons"}
              className={"border-0 text-[11.5px] font-medium px-2.5 py-1 rounded-md cursor-pointer " + (tab === "icons" ? "bg-active text-fg" : "bg-transparent text-muted hover:text-fg")}
              onClick={() => setTab("icons")}
            >
              {m.sidebarIcons}
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={tab === "emoji"}
              className={"border-0 text-[11.5px] font-medium px-2.5 py-1 rounded-md cursor-pointer " + (tab === "emoji" ? "bg-active text-fg" : "bg-transparent text-muted hover:text-fg")}
              onClick={() => setTab("emoji")}
            >
              {m.sidebarEmoji}
            </button>
          </div>
          {tab === "icons" ? (
            <div
              className="grid grid-cols-5 gap-[5px] w-full"
              role="group"
              aria-label={m.sidebarIcon}
            >
              {LIST_ICONS.map(({ id, icon: Icon, label }) => (
                <button
                  key={id}
                  type="button"
                  title={label}
                  aria-pressed={icon === id}
                  className={
                    "w-full aspect-square min-w-8 min-h-8 p-0 inline-flex items-center justify-center rounded-[7px] border [&_svg]:w-[15px] [&_svg]:h-[15px] [&_svg]:flex-none " +
                    (icon === id
                      ? "border-accent bg-accent-soft text-fg"
                      : "border-edge bg-transparent text-fg-soft hover:bg-hover hover:text-fg")
                  }
                  onClick={() => {
                    onIcon(id);
                    setIconOpen(false);
                  }}
                >
                  <Icon style={color && icon === id ? { color } : undefined} />
                </button>
              ))}
            </div>
          ) : (
            <div className="flex flex-col gap-1.5">
              <div
                className="grid grid-cols-5 gap-[5px] w-full"
                role="group"
                aria-label={m.sidebarEmoji}
              >
                {LIST_EMOJIS.map((em) => {
                  const val = `emoji:${em}`;
                  return (
                    <button
                      key={em}
                      type="button"
                      aria-pressed={icon === val}
                      className={
                        "w-full aspect-square min-w-8 min-h-8 p-0 inline-flex items-center justify-center rounded-[7px] border text-[14px] leading-none " +
                        (icon === val
                          ? "border-accent bg-accent-soft text-fg"
                          : "border-edge bg-transparent text-fg-soft hover:bg-hover hover:text-fg")
                      }
                      onClick={() => {
                        onIcon(val);
                        setIconOpen(false);
                      }}
                    >
                      {em}
                    </button>
                  );
                })}
              </div>
              <input
                type="text"
                className="w-full px-2.5 py-1.5 rounded-[7px] border border-edge bg-input text-fg text-[12.5px]"
                maxLength={12}
                value={currentEmoji ?? ""}
                placeholder={m.sidebarCustomEmoji}
                onChange={(e) => {
                  const v = e.target.value.trim();
                  onIcon(v ? `emoji:${v}` : "list");
                }}
              />
            </div>
          )}
        </PopoverContent>
      </Popover>

      <ColorMenu
        ariaLabel={m.sidebarColor}
        clearLabel={m.sidebarDefault}
        customLabel={m.sidebarCustomColor}
        value={color}
        options={colorOptions}
        allowCustom
        align="start"
        onChange={onColor}
      />
    </div>
  );
}
