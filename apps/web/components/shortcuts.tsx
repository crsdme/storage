import { msg } from "../locales";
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
    <div className="shortcuts">
      {commands.map((command) => (
        <div key={command}>
          <span>{labels[command]}</span>
          <button
            type="button"
            className="shortcutKeyBtn"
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
      {error && <p role="alert">{error}</p>}
      <div className="shortcutsFooter">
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
