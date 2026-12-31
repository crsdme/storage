import { msg, t } from "../../locales";
import { useEffect, useState } from "react";
import { Plus, X } from "lucide-react";
import type { Card } from "../../../../packages/contracts";
import { normalizeTags, validTags } from "../../../../packages/contracts/tags";
import { ColorDot } from "../../components/color-label";
import { SmartTextarea } from "../../components/smart-textarea";

export function InlineTitle({
  card,
  ru,
  onSave,
}: {
  card: Card;
  ru: boolean;
  onSave: (name: string) => void;
}) {
  const [editing, setEditing] = useState(false);
  const [value, setValue] = useState(card.name);

  useEffect(() => {
    setValue(card.name);
    setEditing(false);
  }, [card.id, card.name]);

  function commit() {
    const trimmed = value.trim();
    setEditing(false);
    if (trimmed && trimmed !== card.name) onSave(trimmed);
    else setValue(card.name);
  }

  if (editing) {
    return (
      <h2 className="flex items-center gap-1.5 py-[3px] px-1.5 -mt-[3px] -mx-1.5 mb-0 border border-edge-strong rounded-[7px] leading-[1.35] bg-input">
        <ColorDot color={card.color} ru={ru} />
        <input
          className="inlineTitleInput w-full font-inherit leading-inherit text-fg bg-transparent border-0 p-0 m-0 outline-none"
          aria-label={msg(ru).cardsCardTitle}
          autoFocus
          maxLength={512}
          value={value}
          onChange={(e) => setValue(e.target.value)}
          onBlur={commit}
          onKeyDown={(e) => {
            if (e.key === "Enter") {
              e.preventDefault();
              commit();
            } else if (e.key === "Escape") {
              e.preventDefault();
              e.stopPropagation();
              setValue(card.name);
              setEditing(false);
            }
          }}
        />
      </h2>
    );
  }

  return (
    <h2
      className="inlineTitle flex items-center gap-1.5 py-[3px] px-1.5 -mt-[3px] -mx-1.5 mb-0 border border-transparent rounded-[7px] leading-[1.35] cursor-text transition-colors hover:bg-hover focus-visible:bg-hover focus-visible:outline-none"
      tabIndex={0}
      title={msg(ru).cardsClickToEditTitle}
      onClick={() => setEditing(true)}
      onKeyDown={(e) => {
        if (e.key === "Enter" || e.key === "F2") {
          e.preventDefault();
          setEditing(true);
        }
      }}
    >
      <ColorDot color={card.color} ru={ru} />
      {card.name}
    </h2>
  );
}

export function InlineTags({
  tags,
  ru,
  onTag,
  onChange,
}: {
  tags: string[];
  ru: boolean;
  onTag: (tag: string) => void;
  onChange: (next: string[]) => void;
}) {
  const [adding, setAdding] = useState(false);
  const [draft, setDraft] = useState("");

  function submit() {
    const raw = draft
      .split(/[,\s]+/)
      .map((s) => s.replace(/^#+/, "").trim())
      .filter(Boolean);
    setAdding(false);
    setDraft("");
    if (!raw.length) return;
    const next = normalizeTags([...tags, ...raw]);
    if (validTags(next) && next.length !== tags.length) onChange(next);
  }

  return (
    <div className="tagList flex flex-wrap items-center gap-1.5 mt-3 mb-3.5 min-h-[26px] [&_button]:text-accent [&_button]:text-xs [&_button]:max-w-full [&_button]:whitespace-normal [&_button]:[overflow-wrap:anywhere]">
      {tags.map((tag) => (
        <span
          className="inlineTagChip inline-flex items-center h-[26px] gap-px rounded-full border border-edge bg-chip pl-2 pr-1"
          key={tag}
        >
          <button
            type="button"
            className="min-h-0 h-6 bg-transparent px-0.5 text-[12px] text-fg-soft hover:text-fg"
            onClick={() => onTag(tag)}
          >
            #{tag}
          </button>
          <button
            type="button"
            className="inlineTagRemove min-h-0 w-[18px] h-[18px] p-0 justify-center rounded-full opacity-50 inline-flex items-center text-muted hover:opacity-100 hover:text-fg hover:bg-hover focus-visible:opacity-100 [&_svg]:w-[11px] [&_svg]:h-[11px]"
            aria-label={t(ru, "removeTagName", { tag })}
            onClick={() => onChange(tags.filter((t) => t !== tag))}
          >
            <X />
          </button>
        </span>
      ))}
      {adding ? (
        <input
          className="inlineTagInput w-[108px] h-[26px] min-h-0 px-[9px] text-[12px] leading-6 rounded-full border border-edge-strong bg-input text-fg outline-none"
          aria-label={msg(ru).cardsNewTag}
          autoFocus
          maxLength={64}
          placeholder={msg(ru).cardsTag}
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          onBlur={submit}
          onKeyDown={(e) => {
            if (e.key === "Enter") {
              e.preventDefault();
              submit();
            } else if (e.key === "Escape") {
              e.preventDefault();
              e.stopPropagation();
              setDraft("");
              setAdding(false);
            }
          }}
        />
      ) : (
        <button
          type="button"
          className="inlineTagAdd inline-flex items-center justify-center min-h-0 h-[26px] gap-0.5 px-[9px] text-[11.5px] rounded-full border border-dashed border-edge-strong text-muted bg-transparent hover:text-fg hover:border-accent hover:bg-hover [&_svg]:w-[11px] [&_svg]:h-[11px]"
          title={msg(ru).cardsAddTag}
          aria-label={msg(ru).cardsAddTag}
          onClick={() => setAdding(true)}
        >
          <Plus />#
        </button>
      )}
    </div>
  );
}

export function InlineDescription({
  body,
  placeholder,
  markdown,
  ru,
  cards,
  currentCardId,
  onOpenCard,
  onSave,
  renderView,
}: {
  body: string;
  placeholder: string;
  markdown?: boolean;
  ru: boolean;
  cards?: Card[];
  currentCardId?: Card["id"];
  onOpenCard?: (card: Card) => void;
  onSave: (body: string) => void;
  renderView: React.ReactNode;
}) {
  const [editing, setEditing] = useState(false);
  const [value, setValue] = useState(body);

  useEffect(() => {
    setValue(body);
    setEditing(false);
  }, [currentCardId, body]);

  function commit() {
    setEditing(false);
    if (value !== body) onSave(value);
  }

  void markdown;
  void cards;
  void onOpenCard;

  if (editing) {
    return (
      <div className="mt-1 -mx-[9px] mb-2.5 flex flex-col gap-1">
        <SmartTextarea
          className="w-full font-inherit text-[14px] leading-[1.65] text-fg bg-input border border-edge-strong rounded-[7px] py-[7px] px-[9px] resize-y outline-none"
          aria-label={msg(ru).cardsCardDescription}
          autoFocus
          rows={Math.min(12, Math.max(3, value.split("\n").length + 1))}
          maxLength={500000}
          placeholder={placeholder}
          value={value}
          cards={cards}
          currentCardId={currentCardId}
          ru={ru}
          onChange={setValue}
          onBlur={commit}
          onKeyDown={(e) => {
            if (e.key === "Escape") {
              e.preventDefault();
              e.stopPropagation();
              setValue(body);
              setEditing(false);
            } else if ((e.ctrlKey || e.metaKey) && e.key === "Enter") {
              e.preventDefault();
              commit();
            }
          }}
        />
        <small className="text-[11px] text-muted pl-0.5">
          {msg(ru).cardsCtrlEnterToSave}
        </small>
      </div>
    );
  }

  return (
    <div
      className="cursor-text rounded-[7px] py-[7px] px-[9px] mt-1 -mx-[9px] mb-2.5 min-h-[38px] border border-transparent transition-colors hover:bg-hover [&_p]:m-0"
      title={msg(ru).cardsClickToEditDescription}
      onClick={(e) => {
        if ((e.target as Element)?.closest("a, button, input")) return;
        setEditing(true);
      }}
    >
      {renderView}
    </div>
  );
}
