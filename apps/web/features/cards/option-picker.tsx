import { useMemo, useState } from "react";
import { Check, ChevronDown, Search, X } from "lucide-react";
import type { LabelColor } from "../../../../packages/contracts";
import { colorPalette } from "../../lib/labels";
import { Popover, PopoverContent, PopoverTrigger } from "../../components/ui";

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
    <div className="propChips">
      {value.map((id) => {
        const meta = optMap.get(id);
        const display = meta?.label ?? id;
        return (
          <span className="schemaOptionChip" key={id}>
            {meta?.color && (
              <span
                className="optChipDot"
                style={{ backgroundColor: colorPalette[meta.color][0] }}
                aria-hidden="true"
              />
            )}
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
      <div className="propMulti">
        <input
          className="schemaOptionInput propTopInput"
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
    <div className="propMulti">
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
            className="propRelTrigger"
            aria-label={label}
            aria-expanded={open}
          >
            <span className="optTriggerVal">
              {singleSelected?.color && (
                <span
                  className="optChipDot"
                  style={{ backgroundColor: colorPalette[singleSelected.color][0] }}
                  aria-hidden="true"
                />
              )}
              <span className={!singleSelected && (multiple || !value[0]) ? "ui-color-placeholder" : ""}>
                {triggerText}
              </span>
            </span>
            <ChevronDown aria-hidden="true" />
          </button>
        </PopoverTrigger>
        <PopoverContent
          className="optPickerMenu"
          align="start"
          sideOffset={6}
          collisionPadding={12}
        >
          <div className="relPickerSearch">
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
                className="relPickerClear"
                aria-label={clearLabel}
                onClick={() => setQuery("")}
              >
                <X />
              </button>
            )}
          </div>
          <div className="relPickerList" role="listbox" aria-label={label}>
            {!multiple && value.length > 0 && !query.trim() && (
              <button
                type="button"
                role="option"
                aria-selected={false}
                className="ui-color-item optClearItem"
                onClick={() => toggleValue("")}
              >
                <span className="ui-color-item-label">{clearLabel}</span>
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
                  className={"ui-color-item" + (selected ? " is-selected" : "")}
                  onClick={() => toggleValue(opt.value)}
                >
                  {opt.color && (
                    <span
                      className="ui-color-swatch"
                      style={{ backgroundColor: colorPalette[opt.color][0] }}
                      aria-hidden="true"
                    />
                  )}
                  <span className="ui-color-item-label">{opt.label}</span>
                  {selected && <Check className="ui-color-check" aria-hidden="true" />}
                </button>
              );
            })}
            {canQuickCreate && (
              <button
                type="button"
                role="option"
                aria-selected={false}
                className="ui-color-item"
                onClick={() => {
                  onChange([...value, trimmedQuery]);
                  setQuery("");
                }}
              >
                <span className="ui-color-item-label">
                  + {isTags ? `#${trimmedQuery}` : trimmedQuery}
                </span>
              </button>
            )}
            {filtered.length === 0 && !canQuickCreate && (
              <div className="relPickerEmpty">{emptyLabel}</div>
            )}
          </div>
        </PopoverContent>
      </Popover>
      {chips}
    </div>
  );
}
