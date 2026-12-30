import { msg } from "../../locales";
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
  allFilePropIds,
  ru,
  onUpdateCard,
  onPick,
}: {
  card: Card;
  prop: PropertyDefinition;
  allFilePropIds: string[];
  ru: boolean;
  onUpdateCard: (next: Card) => void;
  onPick?: (single: boolean, propId: string) => void;
}) {
  const single = prop.multiple === false;
  const isCustomField = prop.id !== "files";
  const allFiles = card.files ?? [];

  const assignedToCustom = new Set<string>();
  for (const pid of allFilePropIds) {
    if (pid === "files") continue;
    const list = card.props?.[pid];
    if (Array.isArray(list)) {
      for (const name of list) if (typeof name === "string") assignedToCustom.add(name);
    }
  }

  const visibleFiles = isCustomField
    ? (() => {
        const names = Array.isArray(card.props?.[prop.id])
          ? (card.props![prop.id] as string[])
          : [];
        return names
          .map((n) => allFiles.find((f) => f.name === n) ?? { name: n })
          .filter(Boolean);
      })()
    : allFiles.filter((f) => !assignedToCustom.has(f.name));

  function removeFile(name: string, idx: number) {
    if (!isCustomField) {
      let seen = -1;
      const nextFiles = allFiles.filter((f) => {
        if (assignedToCustom.has(f.name)) return true;
        seen += 1;
        return seen !== idx;
      });
      onUpdateCard({ ...card, files: nextFiles });
      return;
    }
    const prevNames = Array.isArray(card.props?.[prop.id])
      ? (card.props![prop.id] as string[])
      : [];
    const nextNames = prevNames.filter((_, i) => i !== idx);
    const nextProps = { ...(card.props ?? {}) };
    if (nextNames.length) nextProps[prop.id] = nextNames;
    else delete nextProps[prop.id];

    const usedElsewhere = allFilePropIds.some((pid) => {
      if (pid === prop.id || pid === "files") return false;
      const arr = nextProps[pid];
      return Array.isArray(arr) && arr.includes(name);
    });
    const nextFiles = usedElsewhere
      ? allFiles
      : allFiles.filter((f) => f.name !== name);
    onUpdateCard({
      ...card,
      files: nextFiles,
      props: Object.keys(nextProps).length ? nextProps : undefined,
    });
  }

  return (
    <div className="propMulti">
      {onPick && (!single || visibleFiles.length === 0) && (
        <button
          type="button"
          className="propAttachBtn"
          onClick={() => onPick(single, prop.id)}
        >
          <Paperclip />
          {single ? msg(ru).cardsAddFile : msg(ru).addFiles}
        </button>
      )}
      {visibleFiles.length > 0 && (
        <div className="propChips">
          {visibleFiles.map((f, idx) => (
            <span className="schemaOptionChip" key={`${f.name}-${idx}`}>
              <span>{f.name}</span>
              <button
                type="button"
                aria-label={msg(ru).cardsRemoveFile}
                onClick={() => removeFile(f.name, idx)}
              >
                <X />
              </button>
            </span>
          ))}
        </div>
      )}
    </div>
  );
}

export { RelationPicker } from "./relation-picker";
export { OptionPicker } from "./option-picker";
