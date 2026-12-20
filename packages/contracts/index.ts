import type { Shortcuts } from "./shortcuts";
import type { SearchFilters } from "./search";

export type Session = { origin: string; key: string; agentKey: string };
export type Language = "en" | "ru";
export type Step = { name: string; done: boolean };
export type Attachment = {
  name: string;
  size?: number;
  hash?: string;
  local?: File;
  url?: string;
  art?: number;
};
export type Card = {
  id: string | number;
  type: number;
  name: string;
  body: string;
  bodyFormat?: "markdown";
  author: string;
  model?: string;
  time?: number;
  folder: string;
  files: Attachment[];
  pin?: boolean;
  star?: boolean;
  done?: boolean;
  doneAt?: number | null;
  steps?: Step[];
  due: string;
  remind?: string;
};
export type Folder = [string, string, string?];
export type Activity = Pick<Card, "id" | "name" | "author" | "time"> & {
  action: number;
  model?: string;
  seq?: number;
  folder?: string;
  folderEvent?: boolean;
  batchMove?: boolean;
  recoverable?: boolean;
};
export type Search = {
  query: string;
  grid: boolean;
  filter: number;
  filters?: SearchFilters;
};
export type Preferences = Record<
  | "compact"
  | "counts"
  | "notifications"
  | "privateAlerts"
  | "wide"
  | "graphite"
  | "motionless",
  boolean
>;
export type Snapshot = {
  rev?: number;
  indexRev?: number;
  items: Card[];
  folders: Folder[];
  events: Activity[];
  undo: { id: Card["id"]; old?: Card } | null;
  language?: Language;
  preferences?: Partial<Preferences>;
  searches?: Search[];
  shortcuts?: Shortcuts;
  inbox?: { path: string; error: string | null };
  notificationError?: string | null;
};
export type Reminder = {
  receipt: string;
  language: string;
  name: string;
  instant: string;
};
export type Archive = {
  version: number;
  cards: { data: Card }[];
  events: { previous: Card | null }[];
  preferences: unknown[];
  folders: unknown[];
};
export type PanelWidths = { left?: number; right?: number };
export type DesktopBridge = {
  readSettings: () => Promise<{
    widths: PanelWidths;
    login: boolean;
    packaged: boolean;
  }>;
  resize: (side: keyof PanelWidths, width: number | null) => void;
  setLogin: (enabled: boolean) => Promise<boolean>;
  setDirty: (dirty: boolean) => void;
  setLocale: (lang: Language) => void;
  onOpenSettings: (open: () => void) => () => void;
  openExternal: (href: string) => Promise<void>;
  version: string;
};
declare global {
  interface Window {
    storageDesktop?: DesktopBridge;
  }
}
