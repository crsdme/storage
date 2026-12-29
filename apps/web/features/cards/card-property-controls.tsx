import {
  AlignLeft, ArrowUpRight, Bell, CalendarDays, CheckSquare, CircleChevronDown,
  Folder, Hash, Link2, List, Palette, Paperclip, X, type LucideIcon,
} from "lucide-react";
import { useState } from "react";
import type {
  Card,
  PropertyDefinition,
  PropertyType,
} from "../../../../packages/contracts";
import { Choice } from "../../components/inputs";

export const PROP_ICONS: Record<PropertyType, LucideIcon> = {
  text: AlignLeft, number: Hash, checkbox: CheckSquare, select: CircleChevronDown,
  multi_select: List, date: CalendarDays, url: Link2, relation: ArrowUpRight,
  list: Folder, files: Paperclip, color: Palette, reminder: Bell,
};

export function TextPropInput({
  value,
  type,
  placeholder,
  immediate,
  onSave,
}: {
  value: string;
  type: "text" | "number" | "url";
  placeholder: string;
  immediate?: boolean;
  onSave: (v: string) => void;
}) {
  const [draft, setDraft] = useState(value);
  const [synced, setSynced] = useState(value);
  if (value !== synced) {
    setSynced(value);
    setDraft(value);
  }
  const commit = () => {
    if (draft !== value) onSave(draft);
  };
  return (
    <input
      type={type === "number" ? "number" : "text"}
      className="propInput"
      placeholder={placeholder}
      value={draft}
      onChange={(e) => {
        setDraft(e.target.value);
        if (immediate) onSave(e.target.value);
      }}
      onBlur={commit}
      onKeyDown={(e) => {
        if (e.key === "Enter") {
          e.preventDefault();
          commit();
          e.currentTarget.blur();
        }
      }}
    />
  );
}

export function FilesPropControl({
  card,
  prop,
  ru,
  onUpdateCard,
  onPick,
}: {
  card: Card;
  prop: PropertyDefinition;
  ru: boolean;
  onUpdateCard: (next: Card) => void;
  onPick?: (single: boolean) => void;
}) {
  const single = prop.multiple === false;
  const files = card.files ?? [];
  return (
    <div className="propMulti">
      {files.map((f, idx) => (
        <span className="schemaOptionChip" key={`${f.name}-${idx}`}>
          <span>{f.name}</span>
          <button
            type="button"
            aria-label={ru ? "Убрать файл" : "Remove file"}
            onClick={() =>
              onUpdateCard({ ...card, files: files.filter((_, i) => i !== idx) })
            }
          >
            <X />
          </button>
        </span>
      ))}
      {onPick && (!single || files.length === 0) && (
        <button
          type="button"
          className="propAttachBtn"
          onClick={() => onPick(single)}
        >
          <Paperclip />
          {single
            ? ru
              ? "Выбрать файл"
              : "Add file"
            : ru
              ? "Добавить файлы"
              : "Add files"}
        </button>
      )}
    </div>
  );
}

export function MultiSelectPropControl({
  prop,
  selected,
  isTags,
  ru,
  onChange,
  onTagClick,
}: {
  prop: PropertyDefinition;
  selected: string[];
  isTags: boolean;
  ru: boolean;
  onChange: (next: string[]) => void;
  onTagClick?: (tag: string) => void;
}) {
  const [draft, setDraft] = useState("");
  const optMap = new Map((prop.options ?? []).map((o) => [o.id, o.label]));
  const keyOf = (o: { id: string; label: string }) => (isTags ? o.label : o.id);
  const available = (prop.options ?? []).filter((o) => !selected.includes(keyOf(o)));
  return (
    <div className="propMulti">
      {selected.map((id) => {
        const display = optMap.get(id) ?? id;
        return (
          <span className="schemaOptionChip" key={id}>
            {isTags && onTagClick ? (
              <button
                type="button"
                className="propRelLink"
                onClick={() => onTagClick(display)}
              >
                #{display}
              </button>
            ) : (
              <span>{isTags ? `#${display}` : display}</span>
            )}
            <button
              type="button"
              aria-label={ru ? "Убрать" : "Remove"}
              onClick={() => onChange(selected.filter((x) => x !== id))}
            >
              <X />
            </button>
          </span>
        );
      })}
      {available.length > 0 ? (
        <Choice
          label={prop.name}
          value=""
          options={[
            ["", ru ? "+ Выбрать" : "+ Select"],
            ...available.map((o): [string, string] => [keyOf(o), o.label]),
          ]}
          change={(v) => v && onChange([...selected, v])}
        />
      ) : (
        <input
          className="schemaOptionInput"
          placeholder={ru ? "+ Значение (Enter)" : "+ Add (Enter)"}
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter") {
              e.preventDefault();
              const v = draft.trim().replace(/^#/, "");
              if (v && !selected.includes(v)) {
                onChange([...selected, v]);
                setDraft("");
              }
            }
          }}
        />
      )}
    </div>
  );
}

export function RelationPropControl({
  cardId,
  prop,
  ids,
  cards,
  ru,
  onChange,
  onOpenCard,
}: {
  cardId: Card["id"];
  prop: PropertyDefinition;
  ids: string[];
  cards?: Card[];
  ru: boolean;
  onChange: (next: string[]) => void;
  onOpenCard?: (card: Card) => void;
}) {
  const byId = new Map((cards ?? []).map((c) => [String(c.id), c]));
  const choices: [string, string][] = [
    ["", ru ? "+ Связать" : "+ Link card"],
    ...(cards ?? [])
      .filter((c) => String(c.id) !== String(cardId) && !ids.includes(String(c.id)))
      .slice(0, 60)
      .map((c): [string, string] => [String(c.id), c.name]),
  ];
  return (
    <div className="propMulti">
      {ids.map((id) => {
        const target = byId.get(id);
        return (
          <span className="schemaOptionChip" key={id}>
            <button
              type="button"
              className="propRelLink"
              onClick={() => target && onOpenCard?.(target)}
            >
              {target?.name ?? id.slice(0, 8)}
            </button>
            <button
              type="button"
              aria-label={ru ? "Убрать" : "Remove"}
              onClick={() => onChange(ids.filter((x) => x !== id))}
            >
              <X />
            </button>
          </span>
        );
      })}
      {choices.length > 1 && (
        <Choice
          label={prop.name}
          value=""
          options={choices}
          change={(v) => v && onChange([...ids, v])}
        />
      )}
    </div>
  );
}
