import { useState } from "react";
import { Check, ChevronDown, Folder, Search } from "lucide-react";
import { useListMetaMap } from "../lib/list-appearance";
import { ListIconGlyph } from "./list-meta-picker";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "./ui";
export { DateField } from "./date-field";

export function Choice({
  label,
  value,
  options,
  change,
  folder = false,
  align = "center",
}: {
  label: string;
  value: string;
  options: [string, string][];
  change: (s: string) => void;
  folder?: boolean;
  align?: "start" | "center" | "end";
}) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const listMeta = useListMetaMap();
  if (folder) {
    const current = options.find(([k]) => k === value)?.[1] ?? "";
    const curMeta = value ? listMeta[value] : undefined;
    const q = query.trim().toLowerCase();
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
          className="choice folder"
          aria-label={label}
        >
          <span className="folderPickerLabel">
            {curMeta?.icon || curMeta?.color ? (
              <ListIconGlyph icon={curMeta.icon} color={curMeta.color} fallback={Folder} />
            ) : (
              <Folder />
            )}
            {current}
          </span>
          <ChevronDown />
        </PopoverTrigger>
        <PopoverContent
          className="folderPickerMenu p-0"
          align={align}
          sideOffset={5}
          collisionPadding={12}
        >
          <div className="folderPickerSearch">
            <Search />
            <input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search…"
              autoFocus
            />
          </div>
          <div className="folderPickerList" role="listbox">
            {filtered.map(([key, text]) => {
              const parts = text.split(" / ");
              const depth = parts.length - 1;
              const leaf = parts[parts.length - 1];
              const meta = key ? listMeta[key] : undefined;
              return (
                <button
                  key={key}
                  type="button"
                  role="option"
                  aria-selected={key === value}
                  aria-label={text}
                  className={
                    "folderPickerItem" + (key === value ? " active" : "")
                  }
                  style={{ paddingLeft: q ? 10 : 10 + depth * 14 }}
                  title={text}
                  onClick={() => {
                    change(key);
                    setOpen(false);
                    setQuery("");
                  }}
                >
                  {meta?.icon || meta?.color ? (
                    <ListIconGlyph icon={meta.icon} color={meta.color} fallback={Folder} />
                  ) : (
                    <Folder />
                  )}
                  <span>{q ? text : leaf}</span>
                  {key === value && <Check className="folderPickerCheck" />}
                </button>
              );
            })}
            {!filtered.length && (
              <small className="folderPickerEmpty">—</small>
            )}
          </div>
        </PopoverContent>
      </Popover>
    );
  }
  return (
    <Select value={"v:" + value} onValueChange={(v) => change(v.slice(2))}>
      <SelectTrigger className="choice" aria-label={label}>
        <SelectValue />
      </SelectTrigger>
      <SelectContent
        className="choiceMenu"
        position="popper"
        align={align}
        sideOffset={5}
        collisionPadding={12}
      >
        {options.map(([key, text]) => (
          <SelectItem key={key} value={"v:" + key} className="choiceItem">
            {text}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}
