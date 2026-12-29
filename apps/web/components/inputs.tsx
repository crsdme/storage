import { useState } from "react";
import * as Select from "@radix-ui/react-select";
import * as Popover from "@radix-ui/react-popover";
import { Check, ChevronDown, Folder, Search } from "lucide-react";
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
  if (folder) {
    const current = options.find(([k]) => k === value)?.[1] ?? "";
    const q = query.trim().toLowerCase();
    const filtered = q
      ? options.filter(([, text]) => text.toLowerCase().includes(q))
      : options;
    return (
      <Popover.Root
        open={open}
        onOpenChange={(next) => {
          setOpen(next);
          if (!next) setQuery("");
        }}
      >
        <Popover.Trigger
          type="button"
          role="combobox"
          aria-expanded={open}
          className="choice folder"
          aria-label={label}
        >
          <span className="folderPickerLabel">
            <Folder />
            {current}
          </span>
          <ChevronDown />
        </Popover.Trigger>
        <Popover.Portal>
          <Popover.Content
            className="folderPickerMenu"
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
                    <Folder />
                    <span>{q ? text : leaf}</span>
                    {key === value && <Check className="folderPickerCheck" />}
                  </button>
                );
              })}
              {!filtered.length && (
                <small className="folderPickerEmpty">—</small>
              )}
            </div>
          </Popover.Content>
        </Popover.Portal>
      </Popover.Root>
    );
  }
  return (
    <Select.Root
      value={"v:" + value}
      onValueChange={(v) => change(v.slice(2))}
    >
      <Select.Trigger className="choice" aria-label={label}>
        <Select.Value />
        <ChevronDown />
      </Select.Trigger>
      <Select.Portal>
        <Select.Content
          className="choiceMenu"
          position="popper"
          align={align}
          sideOffset={5}
          collisionPadding={12}
        >
          <Select.Viewport>
            {options.map(([key, text]) => (
              <Select.Item
                key={key}
                value={"v:" + key}
                className="choiceItem"
              >
                <Select.ItemText>{text}</Select.ItemText>
                <Select.ItemIndicator>
                  <Check />
                </Select.ItemIndicator>
              </Select.Item>
            ))}
          </Select.Viewport>
        </Select.Content>
      </Select.Portal>
    </Select.Root>
  );
}
