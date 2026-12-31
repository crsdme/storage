import { useEffect, useState } from "react";
import { BookmarkPlus, CheckCircle2, Plus, RotateCcw, X } from "lucide-react";
import type { SavedThemePreset } from "../../../../packages/contracts";
import { SettingCard } from "./settings-ui";
import { HexColorPicker } from "../../components/ui";
import { COLOR_HEX_INPUT_CLS } from "../../components/ui/color-menu";
import { useLibrary } from "../../contexts/library-context";
import { live, uid } from "../../lib/api";
import {
  getThemePreset,
  isLightHex,
  THEME_PRESETS,
  type CustomThemeColors,
  type ThemePresetId,
} from "../../lib/theme";
import {
  getActiveCustomThemeId,
  getAppTheme,
  getCustomTheme,
  getSavedThemes,
  setAppTheme,
  setCustomTheme,
  setSavedThemes,
} from "../../lib/ui-state";
import { msg, type MessageKey } from "../../locales";

const PRESET_LABELS: Record<ThemePresetId, MessageKey> = {
  black: "settingsBlack",
  mono: "settingsThemeMono",
  graphite: "settingsGraphite",
  midnight: "settingsThemeMidnight",
  forest: "settingsThemeForest",
  espresso: "settingsThemeEspresso",
  light: "settingsThemeLight",
};

const VISIBLE_PRESETS = THEME_PRESETS.filter(
  (p) => p.id !== "graphite" && p.id !== "light",
);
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
  const [theme, setTheme] = useState<ThemePresetId>(
    () => db.appTheme?.preset ?? getAppTheme(graphitePref),
  );
  const [custom, setCustom] = useState<CustomThemeColors>(
    () => db.appTheme?.custom ?? getCustomTheme(),
  );
  const [saved, setSaved] = useState<SavedThemePreset[]>(
    () => db.appTheme?.savedThemes ?? getSavedThemes(),
  );
  const [activeCustomId, setActiveCustomId] = useState<string | undefined>(
    () => db.appTheme?.activeCustomId ?? getActiveCustomThemeId(),
  );
  const [savingStyle, setSavingStyle] = useState(false);
  const [styleName, setStyleName] = useState("");

  useEffect(() => {
    if (db.appTheme?.preset) setTheme(db.appTheme.preset);
    if (db.appTheme?.custom !== undefined) setCustom(db.appTheme.custom ?? {});
    if (db.appTheme?.savedThemes !== undefined) setSaved(db.appTheme.savedThemes);
    if (db.appTheme?.activeCustomId !== undefined)
      setActiveCustomId(db.appTheme.activeCustomId);
  }, [db.appTheme]);

  const preset = getThemePreset(theme);
  const hasCustom = Boolean(
    custom.bg || custom.sidebar || custom.surface || custom.accent,
  );

  function persistTheme(
    nextPreset: ThemePresetId,
    nextCustom: CustomThemeColors,
    nextSaved = saved,
    nextActiveId = activeCustomId,
  ) {
    const clean: CustomThemeColors = {};
    if (nextCustom.bg && HEX_RE.test(nextCustom.bg)) clean.bg = nextCustom.bg;
    if (nextCustom.sidebar && HEX_RE.test(nextCustom.sidebar))
      clean.sidebar = nextCustom.sidebar;
    if (nextCustom.surface && HEX_RE.test(nextCustom.surface))
      clean.surface = nextCustom.surface;
    if (nextCustom.accent && HEX_RE.test(nextCustom.accent))
      clean.accent = nextCustom.accent;
    setSavedThemes(nextSaved, nextActiveId);
    if (live) {
      void change("saveTheme", {
        theme: {
          preset: nextPreset,
          ...(nextActiveId ? { activeCustomId: nextActiveId } : {}),
          custom: Object.keys(clean).length ? clean : undefined,
          ...(nextSaved.length ? { savedThemes: nextSaved } : {}),
        },
      });
    }
  }

  function pickPreset(id: ThemePresetId) {
    setTheme(id);
    setActiveCustomId(undefined);
    setCustom({});
    setAppTheme(id);
    setCustomTheme({});
    persistTheme(id, {}, saved, undefined);
    if (graphitePref) onToggleGraphite();
  }

  function pickSavedStyle(style: SavedThemePreset) {
    const nextCustom: CustomThemeColors = {
      bg: style.bg,
      sidebar: style.sidebar,
      surface: style.surface,
      accent: style.accent,
    };
    setTheme("mono");
    setActiveCustomId(style.id);
    setCustom(nextCustom);
    setAppTheme("mono");
    setCustomTheme(nextCustom);
    persistTheme("mono", nextCustom, saved, style.id);
  }

  function updateColor(key: keyof CustomThemeColors, val: string) {
    const next = { ...custom, [key]: val };
    setCustom(next);
    setActiveCustomId(undefined);
    if (!val || HEX_RE.test(val)) {
      setCustomTheme(next);
      persistTheme(theme, next, saved, undefined);
    }
  }

  function resetCustom() {
    setCustom({});
    setActiveCustomId(undefined);
    setCustomTheme({});
    persistTheme(theme, {}, saved, undefined);
  }

  function saveCurrentStyle() {
    const name = styleName.trim();
    if (!name) return;
    const entry: SavedThemePreset = {
      id: uid(),
      name: name.slice(0, 40),
      bg: custom.bg && HEX_RE.test(custom.bg) ? custom.bg : preset.bg,
      sidebar:
        custom.sidebar && HEX_RE.test(custom.sidebar)
          ? custom.sidebar
          : preset.sidebar,
      surface:
        custom.surface && HEX_RE.test(custom.surface)
          ? custom.surface
          : preset.surface,
      accent:
        custom.accent && HEX_RE.test(custom.accent)
          ? custom.accent
          : preset.accent,
    };
    const nextSaved = [...saved, entry];
    const nextCustom: CustomThemeColors = {
      bg: entry.bg,
      sidebar: entry.sidebar,
      surface: entry.surface,
      accent: entry.accent,
    };
    setSaved(nextSaved);
    setTheme("mono");
    setActiveCustomId(entry.id);
    setCustom(nextCustom);
    setAppTheme("mono");
    setCustomTheme(nextCustom);
    setSavingStyle(false);
    setStyleName("");
    persistTheme("mono", nextCustom, nextSaved, entry.id);
  }

  function deleteSavedStyle(id: string) {
    const nextSaved = saved.filter((x) => x.id !== id);
    const nextActive = activeCustomId === id ? undefined : activeCustomId;
    setSaved(nextSaved);
    setActiveCustomId(nextActive);
    persistTheme(theme, custom, nextSaved, nextActive);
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

  const cardPreview = (bg: string, sidebar: string, surface: string, accent: string) => {
    const light = isLightHex(bg);
    return (
      <span
        className="flex-[0_0_100%] rounded-[7px] h-[76px] flex flex-col gap-2 justify-center border border-edge [&_i]:h-[5px] [&_i]:rounded [&_i]:ml-[34%]"
        style={{
          background: `linear-gradient(90deg, ${sidebar} 28%, ${surface} 28% 29%, ${bg} 29%)`,
        }}
      >
        <i className="w-[24%]" style={{ background: light ? "#18181b" : "#d4d4dc" }} />
        <i className="w-[48%]" style={{ background: light ? "#a1a1aa" : "#52525b" }} />
        <i className="w-[16%]" style={{ background: accent }} />
      </span>
    );
  };

  return (
    <>
      <div className="grid grid-cols-3 gap-2.5 pb-3">
        {VISIBLE_PRESETS.map((p) => {
          const active = !activeCustomId && theme === p.id;
          return (
            <button
              key={p.id}
              type="button"
              aria-pressed={active}
              className={
                "flex flex-wrap items-center border bg-surface py-2.5 px-[11px] text-[13px] rounded-[11px] gap-1.5 [&_svg]:ml-auto [&_svg]:text-accent " +
                (active ? "border-accent" : "border-edge")
              }
              onClick={() => pickPreset(p.id)}
            >
              {cardPreview(p.bg, p.sidebar, p.surface, p.accent)}
              <span>{m[PRESET_LABELS[p.id]]}</span>
              {active && <CheckCircle2 />}
            </button>
          );
        })}

        {saved.map((s) => {
          const active = activeCustomId === s.id;
          return (
            <div
              key={s.id}
              className={
                "group relative flex flex-wrap items-center border bg-surface py-2.5 px-[11px] text-[13px] rounded-[11px] gap-1.5 cursor-pointer " +
                (active ? "border-accent" : "border-edge")
              }
              role="button"
              tabIndex={0}
              aria-pressed={active}
              onClick={() => pickSavedStyle(s)}
              onKeyDown={(e) => {
                if (e.key === "Enter" || e.key === " ") {
                  e.preventDefault();
                  pickSavedStyle(s);
                }
              }}
            >
              {cardPreview(s.bg, s.sidebar, s.surface, s.accent)}
              <span className="truncate flex-1">{s.name}</span>
              {active && <CheckCircle2 className="w-4 h-4 text-accent shrink-0" />}
              <button
                type="button"
                title={m.settingsDeleteThemeStyle}
                aria-label={m.settingsDeleteThemeStyle}
                className="absolute top-2 right-2 grid place-items-center w-5 h-5 min-w-5 min-h-5 p-0 rounded-md bg-popover/90 border border-edge text-muted opacity-0 group-hover:opacity-100 hover:text-danger hover:border-danger/40"
                onClick={(e) => {
                  e.stopPropagation();
                  deleteSavedStyle(s.id);
                }}
              >
                <X className="w-3 h-3" />
              </button>
            </div>
          );
        })}

        {saved.length === 0 && (
          <button
            type="button"
            className="flex flex-col items-center justify-center border border-dashed border-edge-strong bg-subtle/40 hover:bg-hover py-2.5 px-[11px] text-[13px] text-muted hover:text-fg rounded-[11px] gap-1.5 min-h-[114px]"
            onClick={() => setSavingStyle(true)}
          >
            <Plus className="w-5 h-5" />
            <span>{m.settingsNewThemeStyle}</span>
          </button>
        )}
      </div>

      <SettingCard className="themeCustomCard">
        <div className="flex items-center justify-between gap-2">
          <h4>{m.settingsCustomizeColors}</h4>
          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              className="themeCustomReset"
              onClick={() => setSavingStyle((v) => !v)}
            >
              <BookmarkPlus size={12} />
              {m.settingsSaveThemeStyle}
            </button>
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
        </div>

        {savingStyle && (
          <div className="flex items-center gap-2 pt-0.5">
            <input
              type="text"
              autoFocus
              maxLength={40}
              className="ui-input h-8 text-[13px] flex-1"
              placeholder={m.settingsThemeStyleName}
              value={styleName}
              onChange={(e) => setStyleName(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter") {
                  e.preventDefault();
                  saveCurrentStyle();
                } else if (e.key === "Escape") {
                  setSavingStyle(false);
                  setStyleName("");
                }
              }}
            />
            <button
              type="button"
              className="ui-btn ui-btn-primary ui-btn-sm"
              disabled={!styleName.trim()}
              onClick={saveCurrentStyle}
            >
              {m.save}
            </button>
            <button
              type="button"
              className="ui-btn ui-btn-ghost ui-btn-sm"
              onClick={() => {
                setSavingStyle(false);
                setStyleName("");
              }}
            >
              {m.cancel}
            </button>
          </div>
        )}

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
                    aria-label={label}
                    onChange={(e) => updateColor(key, e.target.value.trim())}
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
