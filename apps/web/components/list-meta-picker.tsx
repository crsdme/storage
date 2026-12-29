import React, { useState } from "react";
import type { LucideIcon } from "lucide-react";
import {
  extractEmoji,
  LIST_COLORS,
  LIST_EMOJIS,
  LIST_ICONS,
  resolveListIcon,
} from "../lib/list-appearance";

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
  const currentEmoji = extractEmoji(icon);
  const [tab, setTab] = useState<"icons" | "emoji">(
    currentEmoji ? "emoji" : "icons",
  );
  const isCustomColor =
    !!color && !(LIST_COLORS as readonly string[]).includes(color);

  return (
    <div className="listMetaPicker">
      <div className="listMetaTabs" role="tablist">
        <button
          type="button"
          role="tab"
          aria-selected={tab === "icons"}
          className={tab === "icons" ? "active" : ""}
          onClick={() => setTab("icons")}
        >
          {ru ? "Иконки" : "Icons"}
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={tab === "emoji"}
          className={tab === "emoji" ? "active" : ""}
          onClick={() => setTab("emoji")}
        >
          {ru ? "Эмодзи" : "Emoji"}
        </button>
      </div>
      {tab === "icons" ? (
        <div
          className="listMetaGrid"
          role="group"
          aria-label={ru ? "Иконка" : "Icon"}
        >
          {LIST_ICONS.map(({ id, icon: Icon, label }) => (
            <button
              key={id}
              type="button"
              title={label}
              aria-pressed={icon === id}
              className={"listMetaIconBtn" + (icon === id ? " active" : "")}
              onClick={() => onIcon(id)}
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
            aria-label={ru ? "Эмодзи" : "Emoji"}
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
                  onClick={() => onIcon(val)}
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
            placeholder={ru ? "Свой эмодзи…" : "Custom emoji…"}
            onChange={(e) => {
              const v = e.target.value.trim();
              onIcon(v ? `emoji:${v}` : "list");
            }}
          />
        </div>
      )}
      <div
        className="listMetaRow"
        role="group"
        aria-label={ru ? "Цвет" : "Color"}
      >
        {LIST_COLORS.map((hex) => (
          <button
            key={hex || "default"}
            type="button"
            aria-label={hex || (ru ? "По умолчанию" : "Default")}
            aria-pressed={color === hex}
            className={
              "listMetaColorBtn" +
              (color === hex ? " active" : "") +
              (!hex ? " clear" : "")
            }
            style={hex ? { background: hex } : undefined}
            onClick={() => onColor(hex)}
          />
        ))}
        <label
          className={
            "listMetaColorBtn listMetaColorCustom" +
            (isCustomColor ? " active" : "")
          }
          title={ru ? "Свой цвет" : "Custom color"}
          style={isCustomColor ? { background: color } : undefined}
        >
          <input
            type="color"
            value={color || "#60a5fa"}
            onChange={(e) => onColor(e.target.value)}
          />
          {!isCustomColor && "+"}
        </label>
      </div>
    </div>
  );
}
