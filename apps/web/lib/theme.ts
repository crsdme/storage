export type ThemePresetId =
  | "black"
  | "mono"
  | "graphite"
  | "midnight"
  | "forest"
  | "espresso"
  | "light";

export type CustomThemeColors = {
  bg?: string;
  sidebar?: string;
  surface?: string;
  accent?: string;
};

export type ThemePreset = {
  id: ThemePresetId;
  light?: boolean;
  bg: string;
  sidebar: string;
  surface: string;
  accent: string;
};

export const THEME_PRESETS: readonly ThemePreset[] = [
  {
    id: "black",
    bg: "#000000",
    sidebar: "#060607",
    surface: "#0e0e11",
    accent: "#4d7cff",
  },
  {
    id: "mono",
    bg: "#09090b",
    sidebar: "#0e0e11",
    surface: "#131317",
    accent: "#ffffff",
  },
  {
    id: "graphite",
    bg: "#151518",
    sidebar: "#101013",
    surface: "#1d1d22",
    accent: "#7c9cff",
  },
  {
    id: "midnight",
    bg: "#0b101d",
    sidebar: "#070b14",
    surface: "#11182a",
    accent: "#60a5fa",
  },
  {
    id: "forest",
    bg: "#0c1411",
    sidebar: "#080e0c",
    surface: "#121e19",
    accent: "#34d399",
  },
  {
    id: "espresso",
    bg: "#161210",
    sidebar: "#100d0b",
    surface: "#201a16",
    accent: "#f59e0b",
  },
  {
    id: "light",
    light: true,
    bg: "#f7f7f9",
    sidebar: "#efeff3",
    surface: "#ffffff",
    accent: "#2563eb",
  },
];

const HEX_RE = /^#[0-9a-f]{6}$/i;

export function getThemePreset(id: ThemePresetId): ThemePreset {
  return THEME_PRESETS.find((p) => p.id === id) ?? THEME_PRESETS[0];
}

export function isLightHex(hex: string): boolean {
  if (!HEX_RE.test(hex)) return false;
  const r = parseInt(hex.slice(1, 3), 16);
  const g = parseInt(hex.slice(3, 5), 16);
  const b = parseInt(hex.slice(5, 7), 16);
  return (r * 299 + g * 587 + b * 114) / 1000 > 155;
}

const CUSTOM_VARS = [
  "--bg",
  "--sidebar-bg",
  "--surface",
  "--surface-2",
  "--popover-bg",
  "--input-bg",
  "--blue",
  "--checkbox-bg",
  "--checkbox-check",
  "--primary-bg",
  "--primary-fg",
  "--primary-hover",
  "--ui-accent",
  "--ui-accent-soft",
] as const;

export function applyThemeToDocument(
  themeId: ThemePresetId,
  custom?: CustomThemeColors,
) {
  const root = document.documentElement;
  root.dataset.theme = themeId;
  for (const key of CUSTOM_VARS) root.style.removeProperty(key);

  if (!custom) return;
  const preset = getThemePreset(themeId);
  const light = Boolean(preset.light);

  if (custom.bg && HEX_RE.test(custom.bg)) {
    root.style.setProperty("--bg", custom.bg);
  }
  if (custom.sidebar && HEX_RE.test(custom.sidebar)) {
    root.style.setProperty("--sidebar-bg", custom.sidebar);
  }
  if (custom.surface && HEX_RE.test(custom.surface)) {
    root.style.setProperty("--surface", custom.surface);
    root.style.setProperty("--popover-bg", custom.surface);
    root.style.setProperty(
      "--surface-2",
      `color-mix(in srgb, ${custom.surface} 86%, ${light ? "#000" : "#fff"})`,
    );
  }
  if (custom.accent && HEX_RE.test(custom.accent)) {
    const acc = custom.accent;
    const isLight = isLightHex(acc);
    const fg = isLight ? "#09090b" : "#ffffff";
    root.style.setProperty("--blue", acc);
    root.style.setProperty("--checkbox-bg", acc);
    root.style.setProperty("--checkbox-check", fg);
    root.style.setProperty("--ui-accent", acc);
    root.style.setProperty(
      "--ui-accent-soft",
      `color-mix(in srgb, ${acc} ${isLight ? "11%" : "18%"}, transparent)`,
    );
    root.style.setProperty("--primary-bg", acc);
    root.style.setProperty("--primary-fg", fg);
    root.style.setProperty(
      "--primary-hover",
      `color-mix(in srgb, ${acc} 88%, ${isLight ? "#000" : "#fff"})`,
    );
  }
}
