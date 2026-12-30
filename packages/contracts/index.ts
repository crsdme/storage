import type { Shortcuts } from "./shortcuts";
import type { SearchFilters } from "./search";
import type { LibrarySchema, PropertyValue } from "./schema";
import type { ListViewsMap } from "./views";
import type { SidebarConfig } from "./sidebar";
export * from "./schema";
export * from "./views";
export * from "./sidebar";
export * from "./ipc";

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
  entityType?: string;
  props?: Record<string, PropertyValue>;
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
  batchFileMove?: boolean;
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
export type FocusCardRef = { id: string; name: string };
export type FocusSession = {
  id: string;
  date: string;
  startedAt: number;
  minutes: number;
  plannedMinutes: number;
  completed: boolean;
  completedTasks?: FocusCardRef[];
  createdItems?: FocusCardRef[];
};
export type FocusData = {
  dailyGoalMinutes: number;
  defaultMinutes: number;
  skipBreaks: boolean;
  resetHour?: number;
  includeWeekends?: boolean;
  sessions: FocusSession[];
};
export const sidebarViews = [
  "inbox",
  "today",
  "stars",
  "tasks",
  "board",
  "calendar",
  "focus",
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
  "folderTaskBadges",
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
export type FileTrashEntry = {
  seq: number;
  fileIndex: number;
  cardId: Card["id"];
  cardName: string;
  name: string;
  size?: number;
  hash?: string;
  container?: string;
  time: number;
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
export const agentAccessLevels = ["write", "review", "read", "none"] as const;
export type AgentAccess = (typeof agentAccessLevels)[number];
export type AgentAccessMap = Record<string, AgentAccess>;
export type AgentProposal = {
  id: string;
  op: "add" | "import" | "attach" | "updateProps";
  actor: string;
  model?: string;
  folder: string;
  cardId?: string;
  cardName?: string;
  name: string;
  kind?: "note" | "task";
  entityType?: string;
  props?: Record<string, PropertyValue>;
  body?: string;
  tags?: string[];
  steps?: string[];
  due?: string;
  files?: Attachment[];
  reason?: string;
  created: number;
};
export type AgentDecision = {
  id: string;
  op: "add" | "import" | "attach" | "updateProps";
  actor: string;
  model?: string;
  folder: string;
  cardId?: string;
  name: string;
  reason?: string;
  status: "approved" | "rejected";
  decisionNote?: string;
  created: number;
  decidedAt: number;
};
export type AppThemeConfig = {
  preset?: "black" | "graphite" | "midnight" | "forest" | "espresso" | "light";
  custom?: {
    bg?: string;
    sidebar?: string;
    surface?: string;
    accent?: string;
  };
};
export type Snapshot = {
  fileLayout?: FileLayout;
  boardLayout?: BoardLayout;
  schema?: LibrarySchema;
  listViews?: ListViewsMap;
  sidebarConfig?: SidebarConfig;
  appTheme?: AppThemeConfig;
  focus?: FocusData;
  agentAccess?: AgentAccessMap;
  pendingProposals?: number;
  folderOrder?: string[];
  cardOrder?: Record<string, string[]>;
  rev?: number;
  indexRev?: number;
  items: Card[];
  folders: Folder[];
  folderNotes?: Record<string, string>;
  favoriteFolders?: string[];
  events: Activity[];
  trash?: { card: Card; time: number }[];
  fileTrash?: {
    cardId: Card["id"];
    cardName: string;
    file: Attachment;
    time: number;
  }[];
  undo: { id: Card["id"]; old?: Card; restored?: boolean } | null;
  language?: Language;
  preferences?: Partial<Preferences>;
  searches?: Search[];
  shortcuts?: Shortcuts;
  inbox?: { path: string; custom?: boolean; error: string | null };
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
  proposals?: { payload?: { files?: Attachment[] } | null; status?: string }[];
};
export type PanelWidths = { left?: number; right?: number };
export type UpdateStatus = {
  current: string;
  available?: string;
  source?: "local" | "remote";
  offline?: boolean;
  failed?: boolean;
};
export type BackupReport = {
  dest: string;
  cards: number;
  objects: number;
  folders: number;
  unreferenced: number;
  verified: true;
};
export type AutoBackupConfig = {
  enabled: boolean;
  dir: string | null;
  intervalHours: number;
  keep: number;
  lastRunAt?: string | null;
  lastError?: string | null;
  lastReport?: BackupReport | null;
};
export type FileExportReport = {
  dest: string;
  folders: number;
  files: number;
  written: number;
  unchanged: number;
};
export type IntegrityReport = {
  referenced: number;
  missing: string[];
  corrupt: string[];
  unreferenced: string[];
};
export type DigestItem = {
  id: string;
  name: string;
  folder: string;
  due?: string;
  updated?: string;
};
export type DigestReport = {
  date: string;
  days: number;
  staleDays: number;
  scope?: string;
  overdue: DigestItem[];
  overdueTotal: number;
  upcoming: DigestItem[];
  upcomingTotal: number;
  stale: DigestItem[];
  staleTotal: number;
  completed: DigestItem[];
  completedTotal: number;
  inbox: DigestItem[];
  inboxTotal: number;
  duplicateGroups: number;
  pendingProposals: number;
  byEntityType?: Record<string, number>;
  markdown: string;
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
    fileExportDir: string | null;
    autoBackup?: AutoBackupConfig;
    canSelectLibrary: boolean;
    quickCapture?: {
      enabled: boolean;
      accelerator: string;
      registered: boolean;
    };
  }>;
  chooseLibrary: (transfer?: boolean) => Promise<void>;
  chooseWorkspace: (reset: boolean) => Promise<string | null>;
  chooseFileExportDir: (reset: boolean) => Promise<string | null>;
  chooseInboxDir: () => Promise<string | null>;
  runFileExport: () => Promise<FileExportReport>;
  createBackup: () => Promise<BackupReport | null>;
  chooseAutoBackupDir: (reset: boolean) => Promise<AutoBackupConfig>;
  setAutoBackup: (patch: {
    enabled?: boolean;
    intervalHours?: number;
    keep?: number;
  }) => Promise<AutoBackupConfig>;
  runAutoBackupNow: () => Promise<AutoBackupConfig>;
  checkLibrary: () => Promise<IntegrityReport>;
  resize: (side: keyof PanelWidths, width: number | null) => void;
  setLogin: (enabled: boolean) => Promise<boolean>;
  setQuickCapture: (
    patch: boolean | { enabled?: boolean; accelerator?: string },
  ) => Promise<{
    enabled: boolean;
    accelerator: string;
    registered: boolean;
  }>;
  setDirty: (dirty: boolean) => void;
  setLocale: (lang: Language) => void;
  onOpenSettings: (open: () => void) => () => void;
  onQuickCapture: (
    open: (draft?: {
      text?: string;
      kind?: "note" | "task";
      files?: Attachment[];
    }) => void,
  ) => () => void;
  onUpdateProgress: (cb: (percent: number | null) => void) => () => void;
  openExternal: (href: string) => Promise<void>;
  openPath?: (target: string) => Promise<void>;
  chooseLocalPath?: (kind?: "folder" | "file") => Promise<string | null>;
  copyImage: (png: Uint8Array) => Promise<void>;
  copyText?: (text: string) => void;
  notify?: (title: string, body?: string) => void;
  version: string;
};
declare global {
  interface Window {
    storageDesktop?: DesktopBridge;
  }
}
