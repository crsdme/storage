import { SHORTCUT_KEY_BTN_CLS } from "../../components/shortcuts";
import { PROP_ROW_CLS } from "../../components/ui";
import { msg } from "../../locales";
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
    <div className={PROP_ROW_CLS}>
      <div>
        <span>
          {msg(ru).settingsGlobalQuickCaptureSnap}
        </span>
        {config.enabled && !config.registered && (
          <small
            role="alert"
            style={{ display: "block", color: "#f87171", marginTop: 2 }}
          >
            {msg(ru).settingsShortcutIsInUse}
          </small>
        )}
      </div>
      <div className="flex items-center gap-2.5">
        <input
          type="checkbox"
          role="switch"
          aria-label={
            msg(ru).settingsGlobalQuickCaptureSnap
          }
          checked={config.enabled}
          onChange={(e) => {
            void onChange(e.target.checked);
          }}
        />
        <button
          type="button"
          className={SHORTCUT_KEY_BTN_CLS}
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
              ? msg(ru).settingsPressKeys
              : config.accelerator.replace("CommandOrControl", "Ctrl")}
          </kbd>
        </button>
      </div>
    </div>
  );
}
