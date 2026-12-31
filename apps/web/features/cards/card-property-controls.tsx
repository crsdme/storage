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

export const PROP_INPUT_CLS =
  "w-full min-w-0 h-7 px-1.5 rounded-md border border-transparent bg-transparent text-fg text-[13px] placeholder:text-muted focus:bg-hover focus:border-edge-strong focus:outline-none";

export const PROP_MULTI_CLS = "w-full min-w-0 flex flex-wrap items-center gap-[5px]";

export const PROP_REL_TRIGGER_CLS =
  "flex-[1_0_100%] w-full max-w-full inline-flex items-center justify-between border-transparent bg-transparent hover:bg-transparent hover:border-transparent h-7 min-h-7 px-1.5 text-[13px] text-fg-soft [&_svg]:w-[13px] [&_svg]:h-[13px] [&_svg]:text-muted [&_svg]:opacity-0 [&_svg]:transition-opacity group-hover/prop:[&_svg]:opacity-65";

export const PROP_REL_LINK_CLS =
  "propRelLink block min-w-0 max-w-[260px] truncate h-auto min-h-0 leading-[1.3] w-auto p-0 text-xs text-accent hover:underline";

export const CARD_PROP_VAL_CLS = [
  "cardPropVal group/prop min-w-0 w-full flex items-center gap-1.5 min-h-8 py-0.5 px-1 rounded-md transition-colors hover:bg-hover/60",
  "[&_.prop]:contents [&_.prop>span]:hidden",
  "[&>.choice]:w-full [&>.choice]:max-w-full [&>.choice]:justify-between [&>.choice]:border-transparent [&>.choice]:bg-transparent [&>.choice]:h-7 [&>.choice]:min-h-7 [&>.choice]:px-1.5 [&>.choice]:text-[13px] [&>.choice]:whitespace-nowrap",
  "[&>.dateTrigger]:w-full [&>.dateTrigger]:max-w-full [&>.dateTrigger]:justify-between [&>.dateTrigger]:border-transparent [&>.dateTrigger]:bg-transparent [&>.dateTrigger]:h-7 [&>.dateTrigger]:min-h-7 [&>.dateTrigger]:px-1.5 [&>.dateTrigger]:text-[13px] [&>.dateTrigger]:whitespace-nowrap",
  "[&>.ui-color-trigger]:w-full [&>.ui-color-trigger]:max-w-full [&>.ui-color-trigger]:justify-between [&>.ui-color-trigger]:border-transparent [&>.ui-color-trigger]:bg-transparent [&>.ui-color-trigger]:h-7 [&>.ui-color-trigger]:min-h-7 [&>.ui-color-trigger]:px-1.5 [&>.ui-color-trigger]:text-[13px] [&>.ui-color-trigger]:whitespace-nowrap",
  "[&_.choice:hover]:bg-transparent [&_.choice:hover]:border-transparent [&_.dateTrigger:hover]:bg-transparent [&_.dateTrigger:hover]:border-transparent [&_.ui-color-trigger:hover]:bg-transparent [&_.ui-color-trigger:hover]:border-transparent",
  "[&_.choice>svg:last-child]:opacity-0 [&_.choice>svg:last-child]:transition-opacity hover:[&_.choice>svg:last-child]:opacity-65",
  "[&_.dateTrigger>svg:last-child]:opacity-0 [&_.dateTrigger>svg:last-child]:transition-opacity hover:[&_.dateTrigger>svg:last-child]:opacity-65",
  "[&_.ui-color-trigger_.ui-color-chevron]:opacity-0 [&_.ui-color-trigger_.ui-color-chevron]:transition-opacity hover:[&_.ui-color-trigger_.ui-color-chevron]:opacity-65",
  "[&_.schemaOptionChip]:max-w-full [&_.schemaOptionChip]:min-w-0 [&_.schemaOptionChip]:rounded-md [&_.schemaOptionChip]:py-[3px] [&_.schemaOptionChip]:px-[7px] [&_.schemaOptionChip]:leading-[1.3] [&_.schemaOptionChip]:overflow-hidden [&_.schemaOptionChip]:bg-chip",
  "[&_.schemaOptionChip>span]:block [&_.schemaOptionChip>span]:min-w-0 [&_.schemaOptionChip>span]:max-w-[240px] [&_.schemaOptionChip>span]:truncate [&_.schemaOptionChip>span]:leading-[1.3]",
].join(" ");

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
      className={PROP_INPUT_CLS}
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
    <div className={PROP_MULTI_CLS}>
      {onPick && (!single || visibleFiles.length === 0) && (
        <button
          type="button"
          className="flex-[1_0_100%] w-full inline-flex items-center justify-start gap-1.5 h-7 min-h-7 px-1.5 rounded-md border-0 bg-transparent text-[13px] text-fg-soft hover:bg-hover hover:text-fg [&_svg]:w-[13px] [&_svg]:h-[13px]"
          onClick={() => onPick(single, prop.id)}
        >
          <Paperclip />
          {single ? msg(ru).cardsAddFile : msg(ru).addFiles}
        </button>
      )}
      {visibleFiles.length > 0 && (
        <div className="flex flex-wrap items-center gap-[5px] w-full py-0.5">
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
