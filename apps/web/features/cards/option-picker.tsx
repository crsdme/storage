import { useMemo, useState } from "react";
import { Check, ChevronDown, Search, X } from "lucide-react";
import type { LabelColor } from "../../../../packages/contracts";
import { colorPalette } from "../../lib/labels";
import {
  PICKER_CHECK_CLS,
  PICKER_EMPTY_CLS,
  PICKER_ITEM_CLS,
  PICKER_LIST_CLS,
  PICKER_MENU_CLS,
  PICKER_SEARCH_CLS,
  PICKER_SWATCH_CLS,
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "../../components/ui";
import { PROP_MULTI_CLS, PROP_REL_LINK_CLS, PROP_REL_TRIGGER_CLS } from "./card-property-controls";

export type OptionChoice = {
  value: string;
  label: string;
  color?: LabelColor;
};

export function OptionPicker({
  label,
  multiple,
  allowCreate = false,
  isTags = false,
  options,
  value,
  placeholder,
  searchPlaceholder,
  emptyLabel,
  addPlaceholder,
  clearLabel,
  removeLabel,
  onChange,
  onTagClick,
}: {
  label: string;
  multiple: boolean;
  allowCreate?: boolean;
  isTags?: boolean;
  options: readonly OptionChoice[];
  value: string[];
  placeholder: string;
  searchPlaceholder: string;
  emptyLabel: string;
  addPlaceholder?: string;
  clearLabel: string;
  removeLabel: string;
  onChange: (next: string[]) => void;
  onTagClick?: (tag: string) => void;
}) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [draft, setDraft] = useState("");

  const optMap = useMemo(
    () => new Map(options.map((o) => [o.value, o])),
    [options],
  );

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return options;
    return options.filter((o) => o.label.toLowerCase().includes(q));
  }, [options, query]);

  const chips = multiple && value.length > 0 && (
    <div className="flex flex-wrap items-center gap-[5px] w-full py-0.5">
      {value.map((id) => {
        const meta = optMap.get(id);
        const display = meta?.label ?? id;
        return (
          <span className="schemaOptionChip" key={id}>
            {meta?.color && (
              <span
                className="w-2 h-2 rounded-full flex-none"
                style={{ backgroundColor: colorPalette[meta.color][0] }}
                aria-hidden="true"
              />
            )}
            {isTags && onTagClick ? (
              <button
                type="button"
                className={PROP_REL_LINK_CLS}
                onClick={() => onTagClick(display)}
              >
                #{display}
              </button>
            ) : (
              <span>{isTags ? `#${display}` : display}</span>
            )}
            <button
              type="button"
              aria-label={removeLabel}
              onClick={() => onChange(value.filter((x) => x !== id))}
            >
              <X />
            </button>
          </span>
        );
      })}
    </div>
  );

  if (multiple && allowCreate && options.length === 0) {
    return (
      <div className={PROP_MULTI_CLS}>
        <input
          className="schemaOptionInput propTopInput flex-[1_0_100%] min-w-0 w-full h-7 px-1.5 border border-transparent bg-transparent rounded-md text-[13px] text-fg placeholder:text-muted focus:bg-hover focus:border-edge-strong focus:outline-none"
          placeholder={addPlaceholder ?? placeholder}
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter") {
              e.preventDefault();
              const v = draft.trim().replace(/^#/, "");
              if (v && !value.includes(v)) {
                onChange([...value, v]);
                setDraft("");
              }
            }
          }}
        />
        {chips}
      </div>
    );
  }

  const singleSelected = !multiple && value[0] ? optMap.get(value[0]) : null;
  const triggerText = multiple
    ? placeholder
    : (singleSelected?.label ?? (value[0] || placeholder));

  const trimmedQuery = query.trim().replace(/^#/, "");
  const canQuickCreate =
    multiple &&
    allowCreate &&
    Boolean(trimmedQuery) &&
    !options.some((o) => o.label.toLowerCase() === trimmedQuery.toLowerCase()) &&
    !value.includes(trimmedQuery);

  function toggleValue(v: string) {
    if (!multiple) {
      onChange(v ? [v] : []);
      setOpen(false);
      setQuery("");
      return;
    }
    if (value.includes(v)) onChange(value.filter((x) => x !== v));
    else onChange([...value, v]);
  }

  return (
    <div className={PROP_MULTI_CLS}>
      <Popover
        open={open}
        onOpenChange={(next) => {
          setOpen(next);
          if (!next) setQuery("");
        }}
      >
        <PopoverTrigger asChild>
          <button
            type="button"
            role="combobox"
            className={PROP_REL_TRIGGER_CLS}
            aria-label={label}
            aria-expanded={open}
          >
            <span className="inline-flex items-center gap-[7px] min-w-0 overflow-hidden [&>span:last-child]:truncate">
              {singleSelected?.color && (
                <span
                  className="w-2 h-2 rounded-full flex-none"
                  style={{ backgroundColor: colorPalette[singleSelected.color][0] }}
                  aria-hidden="true"
                />
              )}
              <span className={!singleSelected && (multiple || !value[0]) ? "text-muted" : ""}>
                {triggerText}
              </span>
            </span>
            <ChevronDown aria-hidden="true" />
          </button>
        </PopoverTrigger>
        <PopoverContent
          className={PICKER_MENU_CLS}
          align="start"
          sideOffset={6}
          collisionPadding={12}
        >
          <div className={PICKER_SEARCH_CLS}>
            <Search aria-hidden="true" />
            <input
              type="text"
              autoFocus
              placeholder={searchPlaceholder}
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter" && canQuickCreate) {
                  e.preventDefault();
                  onChange([...value, trimmedQuery]);
                  setQuery("");
                }
              }}
            />
            {query && (
              <button
                type="button"
                className="w-5 h-5 min-w-5 min-h-5 p-0 justify-center rounded-[5px] text-muted [&_svg]:w-3 [&_svg]:h-3"
                aria-label={clearLabel}
                onClick={() => setQuery("")}
              >
                <X />
              </button>
            )}
          </div>
          <div className={PICKER_LIST_CLS} role="listbox" aria-label={label}>
            {!multiple && value.length > 0 && !query.trim() && (
              <button
                type="button"
                role="option"
                aria-selected={false}
                className={PICKER_ITEM_CLS}
                onClick={() => toggleValue("")}
              >
                <span>{clearLabel}</span>
              </button>
            )}
            {filtered.map((opt) => {
              const selected = value.includes(opt.value);
              return (
                <button
                  key={opt.value}
                  type="button"
                  role="option"
                  aria-selected={selected}
                  className={PICKER_ITEM_CLS + (selected ? " active" : "")}
                  onClick={() => toggleValue(opt.value)}
                >
                  {opt.color && (
                    <span
                      className={PICKER_SWATCH_CLS}
                      style={{ backgroundColor: colorPalette[opt.color][0] }}
                      aria-hidden="true"
                    />
                  )}
                  <span>{opt.label}</span>
                  {selected && <Check className={PICKER_CHECK_CLS} aria-hidden="true" />}
                </button>
              );
            })}
            {canQuickCreate && (
              <button
                type="button"
                role="option"
                aria-selected={false}
                className={PICKER_ITEM_CLS}
                onClick={() => {
                  onChange([...value, trimmedQuery]);
                  setQuery("");
                }}
              >
                <span>
                  + {isTags ? `#${trimmedQuery}` : trimmedQuery}
                </span>
              </button>
            )}
            {filtered.length === 0 && !canQuickCreate && (
              <small className={PICKER_EMPTY_CLS}>{emptyLabel}</small>
            )}
          </div>
        </PopoverContent>
      </Popover>
      {chips}
    </div>
  );
}
