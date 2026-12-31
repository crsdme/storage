import type { SavedThemePreset } from "../../../packages/contracts";
import type { CustomThemeColors, ThemePresetId } from "./theme";

const UI_STATE_KEY = "storage:ui-state:v1";
const MAX_RECENT_CARDS = 12;

export type PersistedUiState = {
  view?: string;
  fileFolder?: string | null;
  gridByView?: Record<string, boolean>;
  filterByView?: Record<string, number>;
  collapsed?: string[];
  viewOrder?: string[];
  defaultFileFolder?: string;
  recentIds?: string[];
  scrollByView?: Record<string, number>;
  listMeta?: Record<string, { icon?: string; color?: string }>;
  smartListMeta?: Record<string, { name?: string; icon?: string; color?: string }>;
  hideSmartLists?: boolean;
  hideTodaySummary?: boolean;
  activeListViewByFolder?: Record<string, string>;
  theme?: ThemePresetId;
  activeCustomThemeId?: string;
  customTheme?: CustomThemeColors;
  savedThemes?: SavedThemePreset[];
};

const VALID_THEMES = new Set<string>([
  "black",
  "mono",
  "graphite",
  "midnight",
  "forest",
  "espresso",
  "light",
]);

export function getAppTheme(graphitePref?: boolean): ThemePresetId {
  const saved = loadUiState().theme;
  if (saved && VALID_THEMES.has(saved)) return saved;
  return graphitePref ? "graphite" : "black";
}

export function setAppTheme(theme: ThemePresetId) {
  saveUiState({ theme });
  window.dispatchEvent(new CustomEvent("storage:theme"));
}

export function getSavedThemes(): SavedThemePreset[] {
  const list = loadUiState().savedThemes;
  return Array.isArray(list) ? list : [];
}

export function setSavedThemes(savedThemes: SavedThemePreset[], activeCustomThemeId?: string) {
  saveUiState({ savedThemes, activeCustomThemeId });
}

export function getActiveCustomThemeId(): string | undefined {
  return loadUiState().activeCustomThemeId;
}

export function getCustomTheme(): CustomThemeColors {
  return loadUiState().customTheme ?? {};
}

export function setCustomTheme(customTheme: CustomThemeColors) {
  const clean: CustomThemeColors = {};
  if (customTheme.bg) clean.bg = customTheme.bg;
  if (customTheme.sidebar) clean.sidebar = customTheme.sidebar;
  if (customTheme.surface) clean.surface = customTheme.surface;
  if (customTheme.accent) clean.accent = customTheme.accent;
  saveUiState({ customTheme: Object.keys(clean).length ? clean : undefined });
  window.dispatchEvent(new CustomEvent("storage:theme"));
}

export function loadUiState(): PersistedUiState {
  try {
    const raw = localStorage.getItem(UI_STATE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== "object") return {};
    return parsed as PersistedUiState;
  } catch {
    return {};
  }
}

export function saveUiState(state: PersistedUiState) {
  try {
    const prev = loadUiState();
    localStorage.setItem(UI_STATE_KEY, JSON.stringify({ ...prev, ...state }));
  } catch {}
}

export function getDefaultFileFolder(): string {
  return loadUiState().defaultFileFolder ?? "";
}

export function setDefaultFileFolder(id: string) {
  saveUiState({ defaultFileFolder: id });
}

export function getRecentCardIds(): string[] {
  const list = loadUiState().recentIds;
  return Array.isArray(list) ? list.filter((x) => typeof x === "string") : [];
}

export function recordRecentCardId(id: string) {
  const prev = getRecentCardIds().filter((x) => x !== id);
  saveUiState({ recentIds: [id, ...prev].slice(0, MAX_RECENT_CARDS) });
}

export function getViewScroll(view: string): number {
  const top = loadUiState().scrollByView?.[view];
  return typeof top === "number" && Number.isFinite(top) && top > 0 ? top : 0;
}

export function saveViewScroll(view: string, top: number) {
  const prev = loadUiState().scrollByView ?? {};
  const rounded = Math.max(0, Math.round(top));
  if (prev[view] === rounded) return;
  saveUiState({ scrollByView: { ...prev, [view]: rounded } });
}

export type ListMeta = { icon?: string; color?: string };

export function getListMetaMap(): Record<string, ListMeta> {
  return loadUiState().listMeta ?? {};
}

export function getListMeta(key: string): ListMeta {
  return getListMetaMap()[key] ?? {};
}

export function setListMeta(key: string, meta: ListMeta) {
  const prev = getListMetaMap();
  const next = { ...prev };
  if (!meta.icon && !meta.color) delete next[key];
  else next[key] = meta;
  saveUiState({ listMeta: next });
  window.dispatchEvent(new CustomEvent("storage:list-meta"));
}

export type SmartListMeta = { name?: string; icon?: string; color?: string };

export function getSmartListMetaMap(): Record<string, SmartListMeta> {
  return loadUiState().smartListMeta ?? {};
}

export function setSmartListMeta(key: string, meta: SmartListMeta) {
  const prev = getSmartListMetaMap();
  const next = { ...prev };
  if (!meta.name?.trim() && !meta.icon && !meta.color) delete next[key];
  else next[key] = { ...meta, name: meta.name?.trim() || undefined };
  saveUiState({ smartListMeta: next });
  window.dispatchEvent(new CustomEvent("storage:list-meta"));
}

export function getHideSmartLists(): boolean {
  return Boolean(loadUiState().hideSmartLists);
}

export function setHideSmartLists(hidden: boolean) {
  saveUiState({ hideSmartLists: hidden });
  window.dispatchEvent(new CustomEvent("storage:list-meta"));
}

export function getHideTodaySummary(): boolean {
  return Boolean(loadUiState().hideTodaySummary);
}

export function setHideTodaySummary(hidden: boolean) {
  saveUiState({ hideTodaySummary: hidden });
  window.dispatchEvent(new CustomEvent("storage:list-meta"));
}

export function getActiveListView(folder: string): string | undefined {
  return loadUiState().activeListViewByFolder?.[folder];
}

export function setActiveListView(folder: string, viewId: string) {
  const prev = loadUiState().activeListViewByFolder ?? {};
  if (prev[folder] === viewId) return;
  saveUiState({ activeListViewByFolder: { ...prev, [folder]: viewId } });
}
