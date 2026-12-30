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
        className={"emojiGlyph" + (className ? ` ${className}` : "")}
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
    <div className="listMetaMenus">
      <Popover open={iconOpen} onOpenChange={setIconOpen}>
        <PopoverTrigger asChild>
          <button
            type="button"
            className="ui-color-trigger"
            aria-label={m.sidebarIcon}
            aria-expanded={iconOpen}
          >
            <span className="ui-color-trigger-val">
              <ListIconGlyph icon={icon} color={color || undefined} />
              <span>{iconLabel}</span>
            </span>
            <ChevronDown className="ui-color-chevron" aria-hidden="true" />
          </button>
        </PopoverTrigger>
        <PopoverContent
          className="listMetaIconPopover"
          align="start"
          sideOffset={6}
          collisionPadding={12}
        >
          <div className="listMetaTabs" role="tablist">
            <button
              type="button"
              role="tab"
              aria-selected={tab === "icons"}
              className={tab === "icons" ? "active" : ""}
              onClick={() => setTab("icons")}
            >
              {m.sidebarIcons}
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={tab === "emoji"}
              className={tab === "emoji" ? "active" : ""}
              onClick={() => setTab("emoji")}
            >
              {m.sidebarEmoji}
            </button>
          </div>
          {tab === "icons" ? (
            <div
              className="listMetaGrid"
              role="group"
              aria-label={m.sidebarIcon}
            >
              {LIST_ICONS.map(({ id, icon: Icon, label }) => (
                <button
                  key={id}
                  type="button"
                  title={label}
                  aria-pressed={icon === id}
                  className={"listMetaIconBtn" + (icon === id ? " active" : "")}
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
            <div className="listMetaEmojiWrap">
              <div
                className="listMetaGrid"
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
                        "listMetaIconBtn listMetaEmojiBtn" +
                        (icon === val ? " active" : "")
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
                className="listMetaEmojiInput"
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
