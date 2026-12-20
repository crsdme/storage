import type { Shortcuts } from "./shortcuts";
import type { SearchFilters } from "./search";

export type Session = { origin: string; key: string; agentKey: string };
export type Language = "en" | "ru";
export const labelColors = [
  "red",
  "yellow",
  "green",
  "blue",
  "purple",
] as const;
export type LabelColor = (typeof labelColors)[number];
export type Step = { name: string; done: boolean };
export type Attachment = {
  container?: string;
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
  linkedIds?: (string | number)[];
  tags?: string[];
  color?: LabelColor | null;
  author: string;
  model?: string;
  time?: number;
  folder: string;
  files: Attachment[];
  pin?: boolean;
  star?: boolean;
  done?: boolean;
  inProgress?: boolean;
  boardColumn?: string;
  doneAt?: number | null;
  steps?: Step[];
  due: string;
  repeat?: "daily" | "weekly" | "monthly" | null;
  monthDay?: number;
  remind?: string;
};
export type Folder = [string, string, string?];
export type Activity = Pick<Card, "id" | "name" | "author" | "time"> & {
  action: number;
  restored?: boolean;
  model?: string;
  seq?: number;
  folder?: string;
  folderEvent?: boolean;
  batchMove?: boolean;
  batchRemove?: boolean;
  operationId?: string;
  recoverable?: boolean;
};
export type OperationReview = {
  events: (Activity & { seq: number; stale: boolean })[];
  canUndo: boolean;
};
export type Versions = { before: Card | null; after: Card | null };
export type Search = {
  query: string;
  grid: boolean;
  filter: number;
  filters?: SearchFilters;
};
export const sidebarViews = [
  "inbox",
  "today",
  "stars",
  "tasks",
  "board",
  "calendar",
  "files",
  "duplicates",
  "activity",
] as const;
export const sidebarSections = [...sidebarViews, "trash"] as const;
export type SidebarSection = (typeof sidebarSections)[number];
export const taskFields = [
  "description",
  "thumbnail",
  "folder",
  "author",
  "progress",
  "attachments",
  "due",
  "reminder",
  "modified",
] as const;
export type TaskField = (typeof taskFields)[number];
type VisibilityKey = `hide:${SidebarSection}` | `hideTask:${TaskField}`;
export const preferenceKeys = [
  "compact",
  "counts",
  "notifications",
  "privateAlerts",
  "wide",
  "graphite",
  "motionless",
  ...sidebarSections.map((key) => `hide:${key}` as const),
  ...taskFields.map((key) => `hideTask:${key}` as const),
] as const;
export type Preferences = Record<
  Exclude<(typeof preferenceKeys)[number], VisibilityKey>,
  boolean
> &
  Partial<Record<VisibilityKey, boolean>>;
export type TrashEntry = Pick<Card, "id" | "name" | "folder"> & {
  seq: number;
  time: number;
  attachments: number;
};
export type BoardLayout = {
  version: number;
  columns: { id: string; name: string }[];
  hidden?: string[];
};
export type FileLayout = {
  version: number;
  folders: { id: string; name: string; parent?: string }[];
};
export type Snapshot = {
  fileLayout?: FileLayout;
  boardLayout?: BoardLayout;
  rev?: number;
  indexRev?: number;
  items: Card[];
  folders: Folder[];
  folderNotes?: Record<string, string>;
  favoriteFolders?: string[];
  events: Activity[];
  trash?: { card: Card; time: number }[];
  undo: { id: Card["id"]; old?: Card; restored?: boolean } | null;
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
export type UpdateStatus = {
  current: string;
  available?: string;
  failed?: boolean;
};
export type DesktopBridge = {
  checkUpdate: () => Promise<UpdateStatus>;
  installUpdate: (version: string) => Promise<void>;
  openUpdates: () => Promise<void>;
  readSettings: () => Promise<{
    widths: PanelWidths;
    login: boolean;
    packaged: boolean;
    mcpConfig: string;
    libraryPath: string;
    workspace: string | null;
    canSelectLibrary: boolean;
  }>;
  chooseLibrary: (transfer?: boolean) => Promise<void>;
  chooseWorkspace: (reset: boolean) => Promise<string | null>;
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
