import { useState } from "react";
import { Check, ChevronDown, Folder, Search } from "lucide-react";
import { useListMetaMap } from "../lib/list-appearance";
import { ListIconGlyph } from "./list-meta-picker";
import {
  CHOICE_TRIGGER_CLS,
  PICKER_CHECK_CLS,
  PICKER_EMPTY_CLS,
  PICKER_ITEM_CLS,
  PICKER_LABEL_CLS,
  PICKER_LIST_CLS,
  PICKER_MENU_CLS,
  PICKER_SEARCH_CLS,
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "./ui";
export { DateField } from "./date-field";

export function Choice({
  label,
  value,
  options,
  change,
  folder = false,
  searchable,
  align = "end",
}: {
  label: string;
  value: string;
  options: [string, string][];
  change: (s: string) => void;
  folder?: boolean;
  searchable?: boolean;
  align?: "start" | "center" | "end";
}) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const listMeta = useListMetaMap();
  const current = options.find(([k]) => k === value)?.[1] ?? "";
  const curMeta = folder && value ? listMeta[value] : undefined;
  const showSearch = searchable ?? (folder || options.length > 6);
  const q = showSearch ? query.trim().toLowerCase() : "";
  const filtered = q
    ? options.filter(([, text]) => text.toLowerCase().includes(q))
    : options;

  return (
    <Popover
      open={open}
      onOpenChange={(next) => {
        setOpen(next);
        if (!next) setQuery("");
      }}
    >
      <PopoverTrigger
        type="button"
        role="combobox"
        aria-expanded={open}
        className={CHOICE_TRIGGER_CLS + (folder ? " folder" : "")}
        aria-label={label}
      >
        <span className={PICKER_LABEL_CLS}>
          {folder &&
            (curMeta?.icon || curMeta?.color ? (
              <ListIconGlyph icon={curMeta.icon} color={curMeta.color} fallback={Folder} />
            ) : (
              <Folder />
            ))}
          {current}
        </span>
        <ChevronDown />
      </PopoverTrigger>
      <PopoverContent
        className={PICKER_MENU_CLS}
        align={align}
        sideOffset={5}
        collisionPadding={12}
      >
        {showSearch && (
          <div className={PICKER_SEARCH_CLS}>
            <Search />
            <input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search…"
              autoFocus
            />
          </div>
        )}
        <div className={PICKER_LIST_CLS} role="listbox">
          {filtered.map(([key, text]) => {
            const parts = folder ? text.split(" / ") : [text];
            const depth = parts.length - 1;
            const leaf = parts[parts.length - 1];
            const meta = folder && key ? listMeta[key] : undefined;
            return (
              <button
                key={key}
                type="button"
                role="option"
                aria-selected={key === value}
                aria-label={text}
                className={PICKER_ITEM_CLS + (key === value ? " active" : "")}
                style={folder ? { paddingLeft: q ? 10 : 10 + depth * 14 } : undefined}
                title={text}
                onClick={() => {
                  change(key);
                  setOpen(false);
                  setQuery("");
                }}
              >
                {folder &&
                  (meta?.icon || meta?.color ? (
                    <ListIconGlyph icon={meta.icon} color={meta.color} fallback={Folder} />
                  ) : (
                    <Folder />
                  ))}
                <span>{q ? text : leaf}</span>
                {key === value && <Check className={PICKER_CHECK_CLS} />}
              </button>
            );
          })}
          {!filtered.length && <small className={PICKER_EMPTY_CLS}>—</small>}
        </div>
      </PopoverContent>
    </Popover>
  );
}
