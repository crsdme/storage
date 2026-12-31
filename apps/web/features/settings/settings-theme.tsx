import { useEffect, useState } from "react";
import { CheckCircle2, RotateCcw } from "lucide-react";
import { SettingCard } from "./settings-ui";
import { HexColorPicker } from "../../components/ui";
import { COLOR_HEX_INPUT_CLS } from "../../components/ui/color-menu";
import { useLibrary } from "../../contexts/library-context";
import { live } from "../../lib/api";
import {
  getThemePreset,
  THEME_PRESETS,
  type CustomThemeColors,
  type ThemePresetId,
} from "../../lib/theme";
import {
  getAppTheme,
  getCustomTheme,
  setAppTheme,
  setCustomTheme,
} from "../../lib/ui-state";
import { msg, type MessageKey } from "../../locales";

const PRESET_LABELS: Record<ThemePresetId, MessageKey> = {
  black: "settingsBlack",
  graphite: "settingsGraphite",
  midnight: "settingsThemeMidnight",
  forest: "settingsThemeForest",
  espresso: "settingsThemeEspresso",
  light: "settingsThemeLight",
};

const HEX_RE = /^#[0-9a-f]{6}$/i;

export function SettingsTheme({
  ru,
  graphitePref,
  onToggleGraphite,
}: {
  ru: boolean;
  graphitePref: boolean;
  onToggleGraphite: () => void;
}) {
  const m = msg(ru);
  const { db, change } = useLibrary();
  const [theme, setTheme] = useState<ThemePresetId>(() =>
    db.appTheme?.preset ?? getAppTheme(graphitePref),
  );
  const [custom, setCustom] = useState<CustomThemeColors>(
    () => db.appTheme?.custom ?? getCustomTheme(),
  );
  useEffect(() => {
    if (db.appTheme?.preset) setTheme(db.appTheme.preset);
    if (db.appTheme?.custom !== undefined) setCustom(db.appTheme.custom ?? {});
  }, [db.appTheme]);
  const preset = getThemePreset(theme);
  const hasCustom = Boolean(
    custom.bg || custom.sidebar || custom.surface || custom.accent,
  );

  function persistTheme(nextPreset: ThemePresetId, nextCustom: CustomThemeColors) {
    const clean: CustomThemeColors = {};
    if (nextCustom.bg && HEX_RE.test(nextCustom.bg)) clean.bg = nextCustom.bg;
    if (nextCustom.sidebar && HEX_RE.test(nextCustom.sidebar)) clean.sidebar = nextCustom.sidebar;
    if (nextCustom.surface && HEX_RE.test(nextCustom.surface)) clean.surface = nextCustom.surface;
    if (nextCustom.accent && HEX_RE.test(nextCustom.accent)) clean.accent = nextCustom.accent;
    if (live) {
      void change("saveTheme", {
        theme: {
          preset: nextPreset,
          custom: Object.keys(clean).length ? clean : undefined,
        },
      });
    }
  }

  function pickPreset(id: ThemePresetId) {
    setTheme(id);
    setAppTheme(id);
    persistTheme(id, custom);
    const wantGraphite = id === "graphite";
    if (Boolean(graphitePref) !== wantGraphite) onToggleGraphite();
  }

  function updateColor(key: keyof CustomThemeColors, val: string) {
    const next = { ...custom, [key]: val };
    setCustom(next);
    if (!val || HEX_RE.test(val)) {
      setCustomTheme(next);
      persistTheme(theme, next);
    }
  }

  function resetCustom() {
    setCustom({});
    setCustomTheme({});
    persistTheme(theme, {});
  }

  const colorFields: {
    key: keyof CustomThemeColors;
    label: string;
    fallback: string;
  }[] = [
    { key: "bg", label: m.settingsColorBg, fallback: preset.bg },
    { key: "sidebar", label: m.settingsColorSidebar, fallback: preset.sidebar },
    { key: "surface", label: m.settingsColorSurface, fallback: preset.surface },
    { key: "accent", label: m.settingsColorAccent, fallback: preset.accent },
  ];

  return (
    <>
      <div className="grid grid-cols-3 gap-2.5 pb-3">
        {THEME_PRESETS.map((p) => (
          <button
            key={p.id}
            type="button"
            aria-pressed={theme === p.id}
            className={
              "flex flex-wrap items-center border bg-surface py-2.5 px-[11px] text-[13px] rounded-[11px] gap-1.5 [&_svg]:ml-auto [&_svg]:text-accent " +
              (theme === p.id ? "border-accent" : "border-edge")
            }
            onClick={() => pickPreset(p.id)}
          >
            <span
              className="flex-[0_0_100%] rounded-[7px] h-[76px] flex flex-col gap-2 justify-center border border-edge [&_i]:h-[5px] [&_i]:rounded [&_i]:ml-[34%]"
              style={{
                background: `linear-gradient(90deg, ${p.sidebar} 28%, ${p.surface} 28% 29%, ${p.bg} 29%)`,
              }}
            >
              <i
                className="w-[24%]"
                style={{
                  background: p.light ? "#18181b" : "#d4d4dc",
                }}
              />
              <i
                className="w-[48%]"
                style={{
                  background: p.light ? "#a1a1aa" : "#52525b",
                }}
              />
              <i className="w-[16%]" style={{ background: p.accent }} />
            </span>
            <span>{m[PRESET_LABELS[p.id]]}</span>
            {theme === p.id && <CheckCircle2 />}
          </button>
        ))}
      </div>

      <SettingCard className="themeCustomCard">
        <div className="themeCustomHead">
          <h4>{m.settingsCustomizeColors}</h4>
          <button
            type="button"
            className="themeCustomReset"
            disabled={!hasCustom}
            onClick={resetCustom}
          >
            <RotateCcw size={12} />
            {m.settingsResetColors}
          </button>
        </div>
        <div className="themeCustomGrid">
          {colorFields.map(({ key, label, fallback }) => {
            const raw = custom[key] ?? "";
            const effective = HEX_RE.test(raw) ? raw : fallback;
            return (
              <div className="themeColorField" key={key}>
                <span>{label}</span>
                <div className="themeColorInputRow">
                  <HexColorPicker
                    ariaLabel={label}
                    value={effective}
                    onChange={(hex) => updateColor(key, hex)}
                  />
                  <input
                    type="text"
                    className={COLOR_HEX_INPUT_CLS}
                    maxLength={7}
                    placeholder={fallback}
                    value={raw || fallback}
                    onChange={(e) =>
                      updateColor(key, e.target.value.trim().toLowerCase())
                    }
                  />
                </div>
              </div>
            );
          })}
        </div>
      </SettingCard>
    </>
  );
}
