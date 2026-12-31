export type ThemePresetName =
  | "black"
  | "mono"
  | "graphite"
  | "midnight"
  | "forest"
  | "espresso"
  | "light";

export type SavedThemePreset = {
  id: string;
  name: string;
  bg: string;
  sidebar: string;
  surface: string;
  accent: string;
};

export type AppThemeConfig = {
  preset?: ThemePresetName;
  activeCustomId?: string;
  custom?: {
    bg?: string;
    sidebar?: string;
    surface?: string;
    accent?: string;
  };
  savedThemes?: SavedThemePreset[];
};
