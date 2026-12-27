import { useState } from "react";
import { RotateCcw } from "lucide-react";
import type { Language } from "../../../packages/contracts";
import { words } from "../lib/data";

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
  const t = words[lang];
  const labels: Record<Command, string> = {
    commands: paletteLabel,
    search: t[30],
    newCard: t[35],
    sidebar: t[61],
    settings: t[7],
    expandQuick: ru ? "Открыть быстрый ввод в редакторе" : "Expand quick entry",
    saveEditor: ru ? "Сохранить карточку или папку" : "Save card or folder",
  };
  return (
    <div className="shortcuts">
      {commands.map((command) => (
        <div key={command}>
          <span>{labels[command]}</span>
          <button
            type="button"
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
                  ru
                    ? "Выберите Ctrl или Ctrl+Shift с буквой, Enter или запятой. Сочетания для правки текста зарезервированы."
                    : "Use Ctrl or Ctrl+Shift with a letter, Enter or comma. Text editing shortcuts are reserved.",
                );
              } else if (conflicts(shortcuts, command, binding)) {
                setError(
                  ru
                    ? "Это сочетание уже используется."
                    : "This shortcut is already in use.",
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
                ? ru
                  ? "Нажмите сочетание…"
                  : "Press a shortcut…"
                : shortcutLabel(shortcuts[command])}
            </kbd>
          </button>
        </div>
      ))}
      <div>
        <span>{ru ? "Сохранить быстрый ввод" : "Save quick entry"}</span>
        <kbd>Enter</kbd>
      </div>
      <div>
        <span>{t[44]}</span>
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
          {ru
            ? "Восстановить сочетания по умолчанию"
            : "Restore default shortcuts"}
        </button>
      </div>
    </div>
  );
}
