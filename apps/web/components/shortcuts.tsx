import { msg } from "../locales";

export const SHORTCUT_KEY_BTN_CLS =
  "p-0 min-h-0 rounded-md bg-transparent hover:bg-transparent focus-visible:outline-none [&_kbd]:inline-flex [&_kbd]:items-center [&_kbd]:px-2 [&_kbd]:py-1 [&_kbd]:text-fg-soft [&_kbd]:border [&_kbd]:border-edge-strong [&_kbd]:bg-subtle [&_kbd]:rounded-md [&_kbd]:text-[11.5px] [&_kbd]:font-normal [&_kbd]:leading-[1.2] [&_kbd]:transition-colors hover:[&_kbd]:text-fg hover:[&_kbd]:border-accent hover:[&_kbd]:bg-hover aria-pressed:[&_kbd]:border-accent aria-pressed:[&_kbd]:text-fg aria-pressed:[&_kbd]:bg-accent-soft";
import { useState } from "react";
import { RotateCcw } from "lucide-react";
import type { Language } from "../../../packages/contracts";
import { getMessages } from "../lib/data";

import {
  defaults,
  commands,
  allowed,
  conflicts,
  parseShortcuts,
  type Command,
  type Shortcuts,
} from "../../../packages/contracts/shortcuts";

const storageKey = "storageShortcuts";
export function loadShortcuts(): Shortcuts {
  try {
    return (
      parseShortcuts(JSON.parse(localStorage.getItem(storageKey) ?? "{}")) ??
      defaults
    );
  } catch {
    return defaults;
  }
}

export function saveShortcuts(shortcuts: Shortcuts) {
  localStorage.setItem(storageKey, JSON.stringify(shortcuts));
}

function fromEvent(event: KeyboardEvent) {
  if (!event.ctrlKey || event.altKey || event.metaKey || event.isComposing)
    return "";
  return (event.shiftKey ? "Shift+" : "") + event.code;
}

export function matchesShortcut(event: KeyboardEvent, binding: string) {
  return !event.repeat && fromEvent(event) === binding;
}

export function shortcutLabel(binding: string) {
  return "Ctrl+" + binding.replace("Key", "").replace("Comma", ",");
}

export function ShortcutSettings({
  lang,
  paletteLabel,
  shortcuts,
  update,
}: {
  lang: Language;
  paletteLabel: string;
  shortcuts: Shortcuts;
  update: (next: Shortcuts) => void;
}) {
  const [recording, record] = useState<Command | null>(null);
  const [error, setError] = useState("");
  const ru = lang === "ru";
  const m = getMessages(lang);
  const labels: Record<Command, string> = {
    commands: paletteLabel,
    search: m.searchAllFolders,
    newCard: m.newItem,
    sidebar: m.toggleSidebar,
    settings: m.settings,
    expandQuick: msg(ru).viewsExpandQuickEntry,
    saveEditor: msg(ru).viewsSaveCardOrFolder,
  };
  return (
    <div className="shortcuts [&>div]:flex [&>div]:justify-between [&>div]:items-center [&>div]:gap-2.5 [&>div]:py-2.5 [&>div]:text-[13px] [&>div]:border-b [&>div]:border-edge [&_kbd]:py-[3px] [&_kbd]:px-[7px] [&_kbd]:text-fg-soft [&_kbd]:border [&_kbd]:border-edge-strong [&_kbd]:bg-subtle [&_kbd]:rounded-md [&_button[aria-pressed='true']]:outline [&_button[aria-pressed='true']]:outline-1 [&_button[aria-pressed='true']]:outline-[#719bf4] [&>button]:py-[5px] [&>button]:px-[9px] [&>button]:border [&>button]:border-edge [&>button]:rounded-md">
      {commands.map((command) => (
        <div key={command}>
          <span>{labels[command]}</span>
          <button
            type="button"
            className={SHORTCUT_KEY_BTN_CLS}
            aria-label={
              labels[command] + " · " + shortcutLabel(shortcuts[command])
            }
            aria-pressed={recording === command}
            onClick={() => {
              record(command);
              setError("");
            }}
            onBlur={() => record(null)}
            onKeyDown={(event) => {
              if (recording !== command || event.key === "Tab") return;
              event.preventDefault();
              if (event.key === "Escape") {
                record(null);
                setError("");
                return;
              }
              if (["Control", "Shift", "Alt", "Meta"].includes(event.key))
                return;
              const binding = fromEvent(event.nativeEvent);
              if (!allowed(binding)) {
                setError(
                  msg(ru).viewsUseCtrlOrCtrl,
                );
              } else if (conflicts(shortcuts, command, binding)) {
                setError(
                  msg(ru).viewsThisShortcutIsAlready,
                );
              } else {
                update({ ...shortcuts, [command]: binding });
                record(null);
                setError("");
              }
            }}
          >
            <kbd>
              {recording === command
                ? msg(ru).viewsPressAShortcut
                : shortcutLabel(shortcuts[command])}
            </kbd>
          </button>
        </div>
      ))}
      <div>
        <span>{msg(ru).viewsSaveQuickEntry}</span>
        <kbd>Enter</kbd>
      </div>
      <div>
        <span>{m.close}</span>
        <kbd>Esc</kbd>
      </div>
      <h4 className="!mt-6 !mb-1 text-[13px] font-medium text-muted">
        {msg(ru).shortcutsQuickSection}
      </h4>
      {(
        [
          [msg(ru).shortcutQuickNew, "C"],
          [msg(ru).shortcutQuickEdit, "E"],
          [msg(ru).shortcutQuickMove, "M"],
          [msg(ru).shortcutQuickDone, "X"],
          [msg(ru).shortcutQuickStar, "S"],
          [msg(ru).shortcutQuickTag, "L"],
          [msg(ru).shortcutQuickDue, "D"],
          [msg(ru).shortcutQuickUndo, "Ctrl+Z"],
        ] as const
      ).map(([label, key]) => (
        <div key={key}>
          <span>{label}</span>
          <kbd>{key}</kbd>
        </div>
      ))}
      {error && <p role="alert">{error}</p>}
      <div className="mt-5 pt-1.5 !border-b-0 !min-h-0 [&_button]:inline-flex [&_button]:items-center [&_button]:gap-[7px] [&_button]:px-3 [&_button]:py-[7px] [&_button]:border [&_button]:border-edge [&_button]:rounded-lg [&_button]:bg-subtle [&_button]:text-fg [&_button]:text-[13px] [&_button:hover]:bg-hover [&_button:hover]:border-edge-strong">
        <button
          type="button"
          onClick={() => {
            update(defaults);
            record(null);
            setError("");
          }}
        >
          <RotateCcw size={14} />
          {msg(ru).viewsRestoreDefaultShortcuts}
        </button>
      </div>
    </div>
  );
}
