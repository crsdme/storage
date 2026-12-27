import { useEffect, useState } from "react";
import { Plus, X } from "lucide-react";
import type { Card } from "../../../../packages/contracts";
import { normalizeTags, validTags } from "../../../../packages/contracts/tags";
import { ColorDot } from "../../components/color-label";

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
      <h2 className="inlineTitleEditing">
        <ColorDot color={card.color} ru={ru} />
        <input
          className="inlineTitleInput"
          aria-label={ru ? "Заголовок карточки" : "Card title"}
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
      className="inlineTitle"
      tabIndex={0}
      title={ru ? "Нажмите, чтобы изменить заголовок" : "Click to edit title"}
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
    <div className="tagList inlineTags">
      {tags.map((tag) => (
        <span className="inlineTagChip" key={tag}>
          <button type="button" onClick={() => onTag(tag)}>
            #{tag}
          </button>
          <button
            type="button"
            className="inlineTagRemove"
            aria-label={
              ru ? `Удалить тег ${tag}` : `Remove tag ${tag}`
            }
            onClick={() => onChange(tags.filter((t) => t !== tag))}
          >
            <X />
          </button>
        </span>
      ))}
      {adding ? (
        <input
          className="inlineTagInput"
          aria-label={ru ? "Новый тег" : "New tag"}
          autoFocus
          maxLength={64}
          placeholder={ru ? "тег…" : "tag…"}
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
          className="inlineTagAdd"
          title={ru ? "Добавить тег" : "Add tag"}
          aria-label={ru ? "Добавить тег" : "Add tag"}
          onClick={() => setAdding(true)}
        >
          <Plus />#
        </button>
      )}
    </div>
  );
}
