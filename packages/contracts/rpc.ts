import type {
  AgentAccess,
  AgentAccessMap,
  AgentDecision,
  AgentProposal,
  AppThemeConfig,
  Archive,
  Attachment,
  BoardLayout,
  Card,
  DigestReport,
  FileLayout,
  FileTrashEntry,
  FocusData,
  FocusSession,
  Folder,
  Language,
  LibrarySchema,
  ListViewDefinition,
  ListViewsMap,
  OperationReview,
  Preferences,
  Search,
  SidebarConfig,
  Snapshot,
  TrashEntry,
  Versions,
} from "./index";
import type { SearchFilters } from "./search";
import type { Shortcuts } from "./shortcuts";

export type RemoteSnapshot = Snapshot & {
  changedIds?: string[];
  base?: number;
};

export type SyncArg = {
  rev?: number;
  boardVersion?: number;
  fileVersion?: number;
  delta?: boolean;
};

export type BatchCardRef = { id: Card["id"]; rev?: number };
export type BatchFileRef = { cardId: Card["id"]; index: number; rev?: number };

export interface ApiOps {
  ping: {
    arg: Record<string, never> | undefined;
    result: {
      home: string;
      inbox: Snapshot["inbox"];
      version: number;
      batchImport: boolean;
      notificationError?: string | null;
    };
  };
  sync: { arg: SyncArg; result: RemoteSnapshot };
  put: { arg: { item: Card; rev?: number; delta?: boolean }; result: RemoteSnapshot };
  remove: {
    arg: { item: { id: Card["id"] }; rev?: number; delta?: boolean };
    result: RemoteSnapshot;
  };
  moveCards: {
    arg: { folder: string; cards: BatchCardRef[]; rev?: number; delta?: boolean };
    result: RemoteSnapshot;
  };
  removeCards: {
    arg: { cards: BatchCardRef[]; rev?: number; delta?: boolean };
    result: RemoteSnapshot;
  };
  moveFiles: {
    arg: {
      container: string;
      fileLayoutVersion: number;
      files: BatchFileRef[];
      rev?: number;
      delta?: boolean;
    };
    result: RemoteSnapshot;
  };
  trashFiles: {
    arg: {
      files: BatchFileRef[];
      rev?: number;
      delta?: boolean;
    };
    result: RemoteSnapshot;
  };
  folder: {
    arg: {
      row: [string, string, string | null];
      notes?: string;
      before?: unknown;
      beforeNotes?: string;
      rev?: number;
      delta?: boolean;
    };
    result: RemoteSnapshot;
  };
  updateFolder: {
    arg: {
      row: [string, string, string | null];
      before?: unknown;
      beforeNotes?: string;
      notes?: string;
      favorite?: boolean;
      rev?: number;
      delta?: boolean;
    };
    result: RemoteSnapshot;
  };
  deleteFolder: {
    arg: { row: [string, string, string | null]; rev?: number; delta?: boolean };
    result: RemoteSnapshot;
  };
  undo: { arg: { rev?: number; delta?: boolean }; result: RemoteSnapshot };
  trash: { arg: { before?: number } | Record<string, never> | undefined; result: TrashEntry[] };
  fileTrash: { arg: { before?: number } | Record<string, never> | undefined; result: FileTrashEntry[] };
  restoreCard: {
    arg: { seq: number; rev?: number; delta?: boolean };
    result: RemoteSnapshot;
  };
  restoreFile: {
    arg: { seq: number; fileIndex: number; rev?: number; delta?: boolean };
    result: RemoteSnapshot;
  };
  previous: { arg: { seq: number }; result: Card };
  operation: { arg: { seq: number }; result: OperationReview };
  versions: { arg: { seq: number }; result: Versions };
  undoOperation: {
    arg: { seq: number; count: number; rev?: number; delta?: boolean };
    result: RemoteSnapshot;
  };
  language: {
    arg: { language: Language; rev?: number; delta?: boolean };
    result: RemoteSnapshot;
  };
  preference: {
    arg: { key: keyof Preferences; value: boolean; rev?: number; delta?: boolean };
    result: RemoteSnapshot;
  };
  searches: {
    arg: { searches: Search[]; rev?: number; delta?: boolean };
    result: RemoteSnapshot;
  };
  shortcuts: {
    arg: { shortcuts: Shortcuts; rev?: number; delta?: boolean };
    result: RemoteSnapshot;
  };
  boardLayout: { arg: BoardLayout; result: RemoteSnapshot };
  fileLayout: { arg: FileLayout; result: RemoteSnapshot };
  getSchema: { arg: Record<string, never>; result: { schema: LibrarySchema } };
  schema: {
    arg: Record<string, never> | undefined;
    result: { schema: LibrarySchema; listViews: ListViewsMap };
  };
  saveSchema: { arg: { schema: LibrarySchema }; result: { schema: LibrarySchema } };
  updateProps: {
    arg: Record<string, unknown>;
    result: Record<string, unknown>;
  };
  saveListViews: {
    arg: { folder: string; views: ListViewDefinition[] };
    result: { listViews: ListViewsMap };
  };
  saveSidebarConfig: {
    arg: { config: SidebarConfig };
    result: { sidebarConfig: SidebarConfig };
  };
  saveTheme: {
    arg: { theme: AppThemeConfig };
    result: { appTheme: AppThemeConfig };
  };
  focusConfig: {
    arg: Partial<
      Pick<
        FocusData,
        | "dailyGoalMinutes"
        | "defaultMinutes"
        | "skipBreaks"
        | "resetHour"
        | "includeWeekends"
      >
    >;
    result: { focus: FocusData };
  };
  focusSession: {
    arg: Omit<FocusSession, "id"> & { id?: string };
    result: { focus: FocusData };
  };
  agentAccess: {
    arg: { folder: string; access: AgentAccess | "inherit" };
    result: { agentAccess: AgentAccessMap };
  };
  proposals: {
    arg: Record<string, never> | undefined;
    result: AgentProposal[];
  };
  decisions: {
    arg: { limit?: number } | Record<string, never> | undefined;
    result: AgentDecision[];
  };
  approveProposal: {
    arg: { id: string; note?: string; rev?: number; delta?: boolean };
    result: RemoteSnapshot;
  };
  rejectProposal: {
    arg: { id: string; note?: string; rev?: number; delta?: boolean };
    result: { pendingProposals: number };
  };
  folderOrder: {
    arg: { order: string[] };
    result: { folderOrder: string[] };
  };
  cardOrder: {
    arg: { view: string; order: string[] };
    result: { cardOrder: Record<string, string[]> };
  };
  searchCards: {
    arg: {
      query: string;
      filters?: SearchFilters;
      kind?: number;
      limit?: number;
    };
    result: Pick<Card, "id">[];
  };
  download: { arg: Attachment; result: { url: string } };
  openInbox: { arg: Record<string, never> | undefined; result: Record<string, never> };
  setInboxDir: {
    arg: { path: string | null };
    result: { inbox: Snapshot["inbox"] };
  };
  backup: { arg: Record<string, never> | undefined; result: Archive };
  stop: { arg: Record<string, never> | undefined; result: Record<string, never> };
  transferLibrary: { arg: { dest: string }; result: Record<string, never> };
  // Agent / CLI / MCP operations
  add: { arg: Record<string, unknown>; result: Record<string, unknown> };
  import: { arg: Record<string, unknown>; result: Record<string, unknown> };
  attach: { arg: Record<string, unknown>; result: Record<string, unknown> };
  search: { arg: Record<string, unknown>; result: unknown[] };
  digest: {
    arg: {
      days?: number;
      staleDays?: number;
      limit?: number;
      folder?: string;
      view?: "inbox" | "today" | "stars" | "tasks";
      entityType?: string;
    };
    result: DigestReport;
  };
  folders: { arg: Record<string, never> | undefined; result: Folder[] };
  fileFolders: { arg: Record<string, never> | undefined; result: FileLayout };
  findFiles: { arg: Record<string, unknown>; result: unknown[] };
  read: { arg: Record<string, unknown>; result: Record<string, unknown> };
  exportFile: { arg: Record<string, unknown>; result: { url: string } };
}

export type ApiOp = keyof ApiOps;
export type ApiArg<K extends ApiOp> = ApiOps[K]["arg"];
export type ApiResult<K extends ApiOp> = ApiOps[K]["result"];
