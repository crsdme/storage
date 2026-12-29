import { useState } from "react";

const SPECIAL_CODES: Record<string, string> = {
  Space: "Space",
  ArrowUp: "Up",
  ArrowDown: "Down",
  ArrowLeft: "Left",
  ArrowRight: "Right",
  Home: "Home",
  End: "End",
  PageUp: "PageUp",
  PageDown: "PageDown",
  Insert: "Insert",
  Delete: "Delete",
  Enter: "Enter",
  Tab: "Tab",
  Backspace: "Backspace",
  Backquote: "`",
  Minus: "-",
  Equal: "=",
  Comma: ",",
  Period: ".",
  Slash: "/",
  BracketLeft: "[",
  BracketRight: "]",
};

function codeToAcceleratorKey(code: string): string | null {
  if (/^Key[A-Z]$/.test(code)) return code.slice(3);
  if (/^Digit[0-9]$/.test(code)) return code.slice(5);
  if (/^F([1-9]|1[0-2])$/.test(code)) return code;
  return SPECIAL_CODES[code] ?? null;
}

export function SettingsSnap({
  ru,
  config,
  onChange,
}: {
  ru: boolean;
  config: { enabled: boolean; accelerator: string; registered: boolean };
  onChange: (
    patch: boolean | { enabled?: boolean; accelerator?: string },
  ) => Promise<void>;
}) {
  const [recording, setRecording] = useState(false);

  return (
    <div className="prop">
      <div>
        <span>
          {ru
            ? "Глобальный быстрый захват (Snap)"
            : "Global Quick Capture (Snap)"}
        </span>
        {config.enabled && !config.registered && (
          <small
            role="alert"
            style={{ display: "block", color: "#f87171", marginTop: 2 }}
          >
            {ru
              ? "Сочетание занято другой программой — выберите другое"
              : "Shortcut is in use by another app — pick another"}
          </small>
        )}
      </div>
      <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
        <button
          type="button"
          className="snapKeyBtn"
          aria-pressed={recording}
          onClick={() => setRecording((v) => !v)}
          onBlur={() => setRecording(false)}
          onKeyDown={(e) => {
            if (!recording) return;
            e.preventDefault();
            e.stopPropagation();
            if (e.key === "Escape") {
              setRecording(false);
              return;
            }
            if (["Control", "Alt", "Shift", "Meta"].includes(e.key)) return;
            const mods: string[] = [];
            if (e.ctrlKey || e.metaKey) mods.push("CommandOrControl");
            if (e.altKey) mods.push("Alt");
            if (e.shiftKey) mods.push("Shift");
            if (!mods.length) return;
            const key = codeToAcceleratorKey(e.code);
            if (!key) return;
            setRecording(false);
            void onChange({ accelerator: [...mods, key].join("+") });
          }}
        >
          <kbd>
            {recording
              ? ru
                ? "Нажмите клавиши…"
                : "Press keys…"
              : config.accelerator.replace("CommandOrControl", "Ctrl")}
          </kbd>
        </button>
        <input
          type="checkbox"
          role="switch"
          aria-label={
            ru
              ? "Глобальный быстрый захват (Snap)"
              : "Global Quick Capture (Snap)"
          }
          checked={config.enabled}
          onChange={(e) => {
            void onChange(e.target.checked);
          }}
        />
      </div>
    </div>
  );
}
