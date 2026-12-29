import {
  CheckSquare,
  Code,
  FileText,
  Hash,
  Heading2,
  MessageSquareQuote,
  Minus,
  Table,
  type LucideIcon,
} from "lucide-react";
import React, { useMemo, useRef, useState } from "react";
import type { Card } from "../../../packages/contracts";

type Trigger =
  | { kind: "link"; start: number; query: string }
  | { kind: "tag"; start: number; query: string }
  | { kind: "slash"; start: number; query: string };

type Suggestion = {
  id: string;
  label: string;
  hint?: string;
  icon: LucideIcon;
  insert: string;
  cursorOffset?: number;
};

function detectTrigger(text: string, caret: number): Trigger | null {
  const before = text.slice(0, caret);
  const linkMatch = /\[\[([^[\]\n]{0,60})$/.exec(before);
  if (linkMatch) {
    return {
      kind: "link",
      start: caret - linkMatch[0].length,
      query: linkMatch[1],
    };
  }
  const slashMatch = /(?:^|[\s\n])\/([\p{L}\p{N}_-]{0,24})$/u.exec(before);
  if (slashMatch) {
    return {
      kind: "slash",
      start: caret - slashMatch[1].length - 1,
      query: slashMatch[1],
    };
  }
  const tagMatch = /(?:^|[\s\n])#([\p{L}\p{N}_-]{0,30})$/u.exec(before);
  if (tagMatch) {
    return {
      kind: "tag",
      start: caret - tagMatch[1].length - 1,
      query: tagMatch[1],
    };
  }
  return null;
}

function slashCommands(ru: boolean): Suggestion[] {
  return [
    {
      id: "todo",
      label: ru ? "Чеклист" : "Checklist",
      hint: "/todo",
      icon: CheckSquare,
      insert: "- [ ] ",
    },
    {
      id: "h2",
      label: ru ? "Заголовок" : "Heading",
      hint: "/h2",
      icon: Heading2,
      insert: "## ",
    },
    {
      id: "code",
      label: ru ? "Блок кода" : "Code block",
      hint: "/code",
      icon: Code,
      insert: "```\n\n```",
      cursorOffset: -4,
    },
    {
      id: "table",
      label: ru ? "Таблица" : "Table",
      hint: "/table",
      icon: Table,
      insert: ru
        ? "| Колонка 1 | Колонка 2 |\n| --- | --- |\n|  |  |"
        : "| Column 1 | Column 2 |\n| --- | --- |\n|  |  |",
    },
    {
      id: "callout",
      label: ru ? "Выноска" : "Callout",
      hint: "/callout",
      icon: MessageSquareQuote,
      insert: "> [!NOTE]\n> ",
    },
    {
      id: "divider",
      label: ru ? "Разделитель" : "Divider",
      hint: "/hr",
      icon: Minus,
      insert: "\n---\n",
    },
  ];
}

export function SmartTextarea({
  value,
  onChange,
  cards,
  currentCardId,
  ru,
  onInsertMarkdown,
  onKeyDown,
  onBlur,
  ...rest
}: Omit<React.TextareaHTMLAttributes<HTMLTextAreaElement>, "value" | "onChange"> & {
  value: string;
  onChange: (next: string) => void;
  cards?: Card[];
  currentCardId?: Card["id"];
  ru: boolean;
  onInsertMarkdown?: () => void;
}) {
  const ref = useRef<HTMLTextAreaElement>(null);
  const [trigger, setTrigger] = useState<Trigger | null>(null);
  const [index, setIndex] = useState(0);

  const allTags = useMemo(() => {
    const set = new Set<string>();
    for (const c of cards ?? []) {
      for (const tag of c.tags ?? []) set.add(tag);
    }
    return [...set].sort((a, b) => a.localeCompare(b));
  }, [cards]);

  const suggestions = useMemo<Suggestion[]>(() => {
    if (!trigger) return [];
    const q = trigger.query.toLowerCase();
    if (trigger.kind === "link") {
      return (cards ?? [])
        .filter(
          (c) =>
            c.id !== currentCardId &&
            (!q || c.name.toLowerCase().includes(q)),
        )
        .slice(0, 8)
        .map((c) => ({
          id: String(c.id),
          label: c.name,
          icon: FileText,
          insert: `[[${c.name}]]`,
        }));
    }
    if (trigger.kind === "tag") {
      return allTags
        .filter((tag) => !q || tag.toLowerCase().includes(q))
        .slice(0, 8)
        .map((tag) => ({
          id: tag,
          label: `#${tag}`,
          icon: Hash,
          insert: `#${tag} `,
        }));
    }
    return slashCommands(ru).filter(
      (cmd) =>
        !q ||
        cmd.id.includes(q) ||
        cmd.label.toLowerCase().includes(q) ||
        (cmd.hint?.toLowerCase().includes(q) ?? false),
    );
  }, [trigger, cards, currentCardId, allTags, ru]);

  const activeIndex = Math.max(0, Math.min(index, suggestions.length - 1));

  function syncTrigger(nextVal: string, caret: number | null) {
    if (caret === null) {
      setTrigger(null);
      return;
    }
    const found = detectTrigger(nextVal, caret);
    setTrigger(found);
    setIndex(0);
  }

  function applySuggestion(item: Suggestion) {
    const el = ref.current;
    if (!el || !trigger) return;
    const end = el.selectionStart ?? value.length;
    const next = value.slice(0, trigger.start) + item.insert + value.slice(end);
    const nextCaret =
      trigger.start + item.insert.length + (item.cursorOffset ?? 0);
    onChange(next);
    if (trigger.kind === "slash") onInsertMarkdown?.();
    setTrigger(null);
    requestAnimationFrame(() => {
      el.focus();
      el.setSelectionRange(nextCaret, nextCaret);
    });
  }

  return (
    <div className="smartTextareaWrap">
      <textarea
        ref={ref}
        value={value}
        onChange={(e) => {
          onChange(e.target.value);
          syncTrigger(e.target.value, e.target.selectionStart);
        }}
        onClick={(e) => syncTrigger(value, e.currentTarget.selectionStart)}
        onKeyUp={(e) => {
          if (["ArrowUp", "ArrowDown", "Enter", "Escape", "Tab"].includes(e.key))
            return;
          syncTrigger(value, e.currentTarget.selectionStart);
        }}
        onKeyDown={(e) => {
          if (trigger && suggestions.length > 0) {
            if (e.key === "ArrowDown") {
              e.preventDefault();
              setIndex((activeIndex + 1) % suggestions.length);
              return;
            }
            if (e.key === "ArrowUp") {
              e.preventDefault();
              setIndex((activeIndex - 1 + suggestions.length) % suggestions.length);
              return;
            }
            if ((e.key === "Enter" || e.key === "Tab") && !e.nativeEvent.isComposing) {
              e.preventDefault();
              applySuggestion(suggestions[activeIndex]);
              return;
            }
            if (e.key === "Escape") {
              e.preventDefault();
              e.stopPropagation();
              setTrigger(null);
              return;
            }
          }
          onKeyDown?.(e);
        }}
        onBlur={(e) => {
          setTrigger(null);
          onBlur?.(e);
        }}
        {...rest}
      />
      {trigger && suggestions.length > 0 && (
        <div className="smartSuggest" role="listbox">
          {suggestions.map((item, i) => {
            const Icon = item.icon;
            return (
              <button
                key={item.id}
                type="button"
                role="option"
                aria-selected={i === activeIndex}
                className={i === activeIndex ? "active" : ""}
                onMouseDown={(e) => {
                  e.preventDefault();
                  applySuggestion(item);
                }}
              >
                <Icon />
                <span>{item.label}</span>
                {item.hint && <small>{item.hint}</small>}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}
